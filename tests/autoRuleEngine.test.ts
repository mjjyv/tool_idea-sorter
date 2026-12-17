import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { evaluateAutoRules, matchAutoRule } from '../src/core/autoRuleEngine';
import {
  findChatListContainer,
  scanChatsInContainer,
} from '../src/core/domScanner';
import { createMemoryStorageAdapter, createStore } from '../src/storage/store';

const DOM02_HTML = readFileSync(
  resolve(__dirname, '../references/DOM02.html'),
  'utf-8',
);

describe('AutoRuleEngine on real DOM02.html titles', () => {
  beforeEach(() => {
    document.body.innerHTML = DOM02_HTML;
  });

  it('matches longest prefix first (pkm-content- before pkm-, animation-3d- before animation-) and respects case sensitivity', async () => {
    const store = createStore(createMemoryStorageAdapter());
    const { folder: pkmFolder } = await store.createFolder('PKM', '#4285f4');
    const { folder: pkmContentFolder } = await store.createFolder(
      'PKM Content',
      '#00acc1',
    );
    const { folder: animFolder } = await store.createFolder(
      'Animation',
      '#a142f4',
    );
    const { folder: anim3dFolder } = await store.createFolder(
      'Animation 3D',
      '#e91e63',
    );
    const { folder: agentFolder } = await store.createFolder('Agent', '#34a853');

    await store.createAutoRule({ prefix: 'pkm-', folderId: pkmFolder.id });
    await store.createAutoRule({
      prefix: 'pkm-content-',
      folderId: pkmContentFolder.id,
    });
    await store.createAutoRule({ prefix: 'animation-', folderId: animFolder.id });
    await store.createAutoRule({
      prefix: 'animation-3d-',
      folderId: anim3dFolder.id,
    });
    await store.createAutoRule({
      prefix: 'agent-',
      folderId: agentFolder.id,
      color: '#fbbc04',
    });

    const state = await store.getState();
    const chats = scanChatsInContainer(findChatListContainer(document)!);
    const { assignments, matchedChatIds } = evaluateAutoRules(chats, state);

    // Real counts in DOM02.html:
    // pkm- (4): b7ddd99571c6d1d6, 4949fdcf963de489, fd3205aeb5436f97, 05461b8db1d74391, d0a04ecc60d8afe3 -> 5
    // pkm-content- (2): 74dbd09185c25685, 955e49694c9a7325
    // agent- (2): 1aab4cd8ca91ed4c, 15fd5c0d57158b32
    // animation-3d- (1): c5bfc1913a475bc6
    // animation- (10): 3b4290998364277f, 7256a77e1b0e5c7b, 5750fa166e162b17, 7d18f98d07588af2, 8444be6774ab1b54, 84df46506cf50bce, 8e85aae59a5f4cf7, c79ba00bb3d19993, ec5ccd108e35e68e, 41072a55ad3f2539, d8668ad13e857c88 -> 11
    expect(matchedChatIds.length).toBe(21);
    expect(assignments.length).toBe(21);

    const byChat = new Map(assignments.map((a) => [a.chatId, a]));

    // Longest-prefix checks
    expect(byChat.get('74dbd09185c25685')?.folderId).toBe(pkmContentFolder.id);
    expect(byChat.get('955e49694c9a7325')?.folderId).toBe(pkmContentFolder.id);
    expect(byChat.get('b7ddd99571c6d1d6')?.folderId).toBe(pkmFolder.id);

    expect(byChat.get('c5bfc1913a475bc6')?.folderId).toBe(anim3dFolder.id);
    expect(byChat.get('3b4290998364277f')?.folderId).toBe(animFolder.id);

    // Rule-specific override color check
    expect(byChat.get('1aab4cd8ca91ed4c')).toMatchObject({
      folderId: agentFolder.id,
      color: '#fbbc04',
    });

    // Apply batch assignments and verify re-evaluating produces 0 redundant writes
    const nextState = await store.applyAutoAssignments(assignments);
    const secondPass = evaluateAutoRules(chats, nextState);
    expect(secondPass.assignments).toHaveLength(0);
    expect(secondPass.matchedChatIds).toHaveLength(21);
  });

  it('respects manualOverride so user moves are never overwritten by AutoRules', async () => {
    const store = createStore(createMemoryStorageAdapter());
    const { folder: pkmFolder } = await store.createFolder('PKM', '#4285f4');
    const { folder: customFolder } = await store.createFolder(
      'Archive',
      '#9aa0a6',
    );
    await store.createAutoRule({ prefix: 'pkm-', folderId: pkmFolder.id });

    // User manually moves a pkm- chat into Archive
    await store.setChatFolder('b7ddd99571c6d1d6', customFolder.id, {
      manual: true,
    });
    // User manually moves another pkm- chat out to Uncategorized
    await store.setChatFolder('4949fdcf963de489', null, { manual: true });

    const state = await store.getState();
    const chats = scanChatsInContainer(findChatListContainer(document)!);
    const { assignments } = evaluateAutoRules(chats, state);

    const assignedIds = new Set(assignments.map((a) => a.chatId));
    expect(assignedIds.has('b7ddd99571c6d1d6')).toBe(false);
    expect(assignedIds.has('4949fdcf963de489')).toBe(false);
    expect(assignedIds.has('fd3205aeb5436f97')).toBe(true);
  });

  it('skips disabled rules and supports case-sensitive rules', () => {
    const valid = new Set(['f1', 'f2']);
    const rules = [
      {
        id: 'r1',
        prefix: 'PKM-',
        folderId: 'f1',
        caseSensitive: true,
        enabled: true,
        createdAt: 1,
      },
      {
        id: 'r2',
        prefix: 'pkm-',
        folderId: 'f2',
        caseSensitive: false,
        enabled: false,
        createdAt: 2,
      },
    ];

    expect(matchAutoRule('pkm-lowercase', rules, valid)).toBeNull();
    expect(matchAutoRule('PKM-Uppercase', rules, valid)?.id).toBe('r1');
  });
});
