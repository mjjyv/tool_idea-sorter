import { normalizeHexColor } from '../config/colors';
import type { AutoAssignment } from '../storage/store';
import type { AutoRule, ScannedChat, StorageState } from '../types/schema';

export interface AutoRuleEvaluationResult {
  assignments: AutoAssignment[];
  matchedChatIds: string[];
}

/**
 * Finds the best matching AutoRule for a conversation title using
 * longest-prefix-first precedence (e.g., "pkm-content-" beats "pkm-").
 */
export function matchAutoRule(
  title: string,
  rules: readonly AutoRule[],
  validFolderIds: ReadonlySet<string>,
): AutoRule | null {
  const trimmedTitle = title.trim();
  if (!trimmedTitle || rules.length === 0) return null;

  const activeRules = rules
    .filter(
      (rule) =>
        rule.enabled &&
        rule.prefix.trim().length > 0 &&
        validFolderIds.has(rule.folderId),
    )
    .sort((a, b) => {
      const lenDiff = b.prefix.trim().length - a.prefix.trim().length;
      if (lenDiff !== 0) return lenDiff;
      return a.createdAt - b.createdAt;
    });

  const lowerTitle = trimmedTitle.toLowerCase();

  for (const rule of activeRules) {
    const prefix = rule.prefix.trim();
    const matched = rule.caseSensitive
      ? trimmedTitle.startsWith(prefix)
      : lowerTitle.startsWith(prefix.toLowerCase());
    if (matched) return rule;
  }

  return null;
}

/**
 * Evaluates all enabled AutoRules against scanned conversations.
 * Respects manualOverride so user-initiated folder moves are never overwritten.
 */
export function evaluateAutoRules(
  chats: readonly ScannedChat[],
  state: StorageState,
): AutoRuleEvaluationResult {
  if (chats.length === 0 || state.autoRules.length === 0) {
    return { assignments: [], matchedChatIds: [] };
  }

  const validFolderIds = new Set(state.folders.map((f) => f.id));
  const assignments: AutoAssignment[] = [];
  const matchedChatIds: string[] = [];

  for (const chat of chats) {
    const existing = state.chats[chat.chatId];
    if (existing?.manualOverride) continue;

    const matchedRule = matchAutoRule(
      chat.title,
      state.autoRules,
      validFolderIds,
    );
    if (!matchedRule) continue;

    matchedChatIds.push(chat.chatId);

    const ruleColor = normalizeHexColor(matchedRule.color) ?? undefined;
    const sameFolder = existing?.folderId === matchedRule.folderId;
    const sameColor =
      ruleColor === undefined || existing?.color === ruleColor;

    if (sameFolder && sameColor) continue;

    assignments.push({
      chatId: chat.chatId,
      folderId: matchedRule.folderId,
      ...(ruleColor ? { color: ruleColor } : {}),
    });
  }

  return { assignments, matchedChatIds };
}
