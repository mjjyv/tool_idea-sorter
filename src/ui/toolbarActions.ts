import { COLOR_PRESETS, normalizeHexColor } from '../config/colors';
import { EXTENSION_ATTRS, GEMINI_SELECTORS } from '../config/selectors';
import type { ImportMode, ImportStats } from '../storage/store';
import type { AutoRule, Folder, StorageState } from '../types/schema';

export const TOOLBAR_CLASS = 'idea-sorter-toolbar';
export const MODAL_BACKDROP_CLASS = 'idea-sorter-modal-backdrop';

export type SettingsTab = 'rules' | 'backup';

export interface ToolbarCallbacks {
  getState: () => StorageState;
  onCreateFolder: (name: string, color: string) => Promise<Folder>;
  onUpdateFolder: (
    folderId: string,
    patch: { name: string; color: string },
  ) => Promise<void>;
  onDeleteFolder: (folderId: string) => Promise<void>;
  onCreateAutoRule: (input: {
    prefix: string;
    folderId: string;
    color?: string | null;
    caseSensitive: boolean;
  }) => Promise<void>;
  onToggleAutoRule: (ruleId: string, enabled: boolean) => Promise<void>;
  onDeleteAutoRule: (ruleId: string) => Promise<void>;
  onReapplyAutoRules: () => Promise<number>;
  onExportJson?: () => Promise<string>;
  onImportJson?: (
    rawJson: string,
    mode: ImportMode,
  ) => Promise<ImportStats>;
}

function createSvg(pathD: string, size = 16): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', pathD);
  svg.appendChild(path);
  return svg;
}

/**
 * Manages the 2 minimalist toolbar buttons injected next to Gemini's filter icon
 * in the "Tất cả" header row ("+ Folder" and "Quy tắc & Cài đặt"), along with
 * minimalist Dark/Light-adaptive dialogs.
 */
export class ToolbarActionsController {
  private readonly callbacks: ToolbarCallbacks;
  private activeModalBackdrop: HTMLDivElement | null = null;
  private cleanupModalKey: (() => void) | null = null;

  constructor(callbacks: ToolbarCallbacks) {
    this.callbacks = callbacks;
  }

  /**
   * Ensures the 2 compact icon buttons exist right before Gemini's filter button
   * inside `.chats-header-actions`. Safe to call repeatedly on DOM rescans.
   */
  public ensureMounted(root: ParentNode = document): HTMLElement | null {
    const actionsHost = root.querySelector(
      GEMINI_SELECTORS.chatsHeaderActions,
    ) as HTMLElement | null;
    if (!actionsHost) return null;

    let toolbar = Array.from(actionsHost.children).find(
      (child): child is HTMLDivElement =>
        child instanceof HTMLDivElement &&
        child.classList.contains(TOOLBAR_CLASS) &&
        child.getAttribute(EXTENSION_ATTRS.ownedNode) === 'true',
    );

    if (!toolbar) {
      toolbar = document.createElement('div');
      toolbar.className = TOOLBAR_CLASS;
      toolbar.setAttribute(EXTENSION_ATTRS.ownedNode, 'true');

      const addFolderBtn = document.createElement('button');
      addFolderBtn.type = 'button';
      addFolderBtn.className = 'idea-sorter-icon-btn';
      addFolderBtn.setAttribute('data-action', 'add-folder');
      addFolderBtn.setAttribute('aria-label', 'Tạo thư mục mới');
      addFolderBtn.title = 'Tạo thư mục mới (+ Folder)';
      addFolderBtn.appendChild(
        createSvg(
          'M12 11v6M9 14h6M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z',
        ),
      );
      addFolderBtn.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        this.openFolderModal();
      });

      const settingsBtn = document.createElement('button');
      settingsBtn.type = 'button';
      settingsBtn.className = 'idea-sorter-icon-btn';
      settingsBtn.setAttribute('data-action', 'open-rules');
      settingsBtn.setAttribute('aria-label', 'Quy tắc tự động & Sao lưu JSON');
      settingsBtn.title = 'Quy tắc tự động & Export/Import JSON';
      settingsBtn.appendChild(
        createSvg(
          'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M2 14h4M10 8h4M18 16h4',
        ),
      );
      settingsBtn.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        this.openSettingsModal('rules');
      });

      toolbar.appendChild(addFolderBtn);
      toolbar.appendChild(settingsBtn);

      // Insert to the left of the native filter_alt button
      const filterBtn = actionsHost.querySelector(GEMINI_SELECTORS.filterButton);
      if (filterBtn && filterBtn.parentElement === actionsHost) {
        actionsHost.insertBefore(toolbar, filterBtn);
      } else {
        actionsHost.prepend(toolbar);
      }
    }

    return toolbar;
  }

  public openFolderModal(
    editingFolder?: Folder,
    onCreated?: (folder: Folder) => void | Promise<void>,
  ): void {
    const isEdit = Boolean(editingFolder);
    const state = this.callbacks.getState();
    let selectedColor =
      editingFolder?.color ??
      COLOR_PRESETS[state.folders.length % COLOR_PRESETS.length].hex;

    const { modal, close } = this.createModal(
      isEdit ? 'Chỉnh sửa thư mục' : 'Tạo thư mục mới',
    );

    const form = document.createElement('form');
    form.className = 'idea-sorter-form';

    const nameField = document.createElement('label');
    nameField.className = 'idea-sorter-field';
    const nameLabel = document.createElement('span');
    nameLabel.textContent = 'Tên thư mục';
    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.className = 'idea-sorter-input';
    nameInput.placeholder = 'Ví dụ: PKM, Agent, Animation...';
    nameInput.value = editingFolder?.name ?? '';
    nameInput.required = true;
    nameInput.maxLength = 60;
    nameField.appendChild(nameLabel);
    nameField.appendChild(nameInput);
    form.appendChild(nameField);

    const colorField = document.createElement('div');
    colorField.className = 'idea-sorter-field';
    const colorLabel = document.createElement('span');
    colorLabel.textContent = 'Màu mặc định';
    colorField.appendChild(colorLabel);

    const swatchRow = document.createElement('div');
    swatchRow.className = 'idea-sorter-swatch-grid idea-sorter-swatch-grid--modal';

    const swatchButtons: HTMLButtonElement[] = [];
    const customPicker = document.createElement('input');
    customPicker.type = 'color';
    customPicker.className = 'idea-sorter-color-input';
    customPicker.value = selectedColor;
    customPicker.setAttribute('aria-label', 'Màu tùy chỉnh');

    const syncSwatchSelection = (hex: string) => {
      selectedColor = normalizeHexColor(hex) ?? selectedColor;
      customPicker.value = selectedColor;
      for (const btn of swatchButtons) {
        btn.setAttribute(
          'aria-checked',
          btn.dataset.hex === selectedColor ? 'true' : 'false',
        );
      }
    };

    for (const preset of COLOR_PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'idea-sorter-swatch';
      btn.dataset.hex = preset.hex;
      btn.title = preset.name;
      btn.setAttribute('aria-label', preset.name);
      btn.setAttribute(
        'aria-checked',
        preset.hex === selectedColor ? 'true' : 'false',
      );
      btn.style.backgroundColor = preset.hex;
      btn.addEventListener('click', () => syncSwatchSelection(preset.hex));
      swatchButtons.push(btn);
      swatchRow.appendChild(btn);
    }

    colorField.appendChild(swatchRow);

    const customRow = document.createElement('label');
    customRow.className = 'idea-sorter-inline-row';
    const customText = document.createElement('span');
    customText.textContent = 'Màu tùy chỉnh';
    customPicker.addEventListener('input', () =>
      syncSwatchSelection(customPicker.value),
    );
    customRow.appendChild(customText);
    customRow.appendChild(customPicker);
    colorField.appendChild(customRow);

    form.appendChild(colorField);

    const footer = document.createElement('div');
    footer.className = 'idea-sorter-modal-footer';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'idea-sorter-btn';
    cancelBtn.textContent = 'Hủy';
    cancelBtn.addEventListener('click', close);

    const submitBtn = document.createElement('button');
    submitBtn.type = 'submit';
    submitBtn.className = 'idea-sorter-btn idea-sorter-btn--primary';
    submitBtn.textContent = isEdit ? 'Lưu thay đổi' : 'Tạo thư mục';

    footer.appendChild(cancelBtn);
    footer.appendChild(submitBtn);
    form.appendChild(footer);

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const trimmed = nameInput.value.trim();
      if (!trimmed) return;

      submitBtn.disabled = true;
      try {
        if (editingFolder) {
          await this.callbacks.onUpdateFolder(editingFolder.id, {
            name: trimmed,
            color: selectedColor,
          });
        } else {
          const folder = await this.callbacks.onCreateFolder(
            trimmed,
            selectedColor,
          );
          if (onCreated) {
            await onCreated(folder);
          }
        }
        close();
      } finally {
        submitBtn.disabled = false;
      }
    });

    modal.appendChild(form);
    nameInput.focus();
    nameInput.select();
  }

  public openDeleteFolderModal(folder: Folder): void {
    const { modal, close } = this.createModal('Xóa thư mục');

    const desc = document.createElement('p');
    desc.className = 'idea-sorter-modal-desc';
    desc.textContent = `Xóa thư mục "${folder.name}"? Các cuộc trò chuyện bên trong sẽ trở về danh sách Chưa phân loại (không xóa hội thoại trên Gemini).`;
    modal.appendChild(desc);

    const footer = document.createElement('div');
    footer.className = 'idea-sorter-modal-footer';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'idea-sorter-btn';
    cancelBtn.textContent = 'Hủy';
    cancelBtn.addEventListener('click', close);

    const confirmBtn = document.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.className = 'idea-sorter-btn idea-sorter-btn--danger';
    confirmBtn.textContent = 'Xóa thư mục';
    confirmBtn.addEventListener('click', async () => {
      confirmBtn.disabled = true;
      try {
        await this.callbacks.onDeleteFolder(folder.id);
        close();
      } finally {
        confirmBtn.disabled = false;
      }
    });

    footer.appendChild(cancelBtn);
    footer.appendChild(confirmBtn);
    modal.appendChild(footer);
  }

  public openRulesModal(): void {
    this.openSettingsModal('rules');
  }

  public openSettingsModal(initialTab: SettingsTab = 'rules'): void {
    const { modal, close } = this.createModal('Quy tắc & Sao lưu');

    let activeTab: SettingsTab = initialTab;

    // Minimalist tab switcher
    const tabsBar = document.createElement('div');
    tabsBar.className = 'idea-sorter-tabs';
    tabsBar.setAttribute('role', 'tablist');

    const rulesTabBtn = document.createElement('button');
    rulesTabBtn.type = 'button';
    rulesTabBtn.className = 'idea-sorter-tab-btn';
    rulesTabBtn.setAttribute('role', 'tab');
    rulesTabBtn.setAttribute('data-tab', 'rules');
    rulesTabBtn.textContent = 'Quy tắc tự động';

    const backupTabBtn = document.createElement('button');
    backupTabBtn.type = 'button';
    backupTabBtn.className = 'idea-sorter-tab-btn';
    backupTabBtn.setAttribute('role', 'tab');
    backupTabBtn.setAttribute('data-tab', 'backup');
    backupTabBtn.textContent = 'Sao lưu (JSON)';

    tabsBar.appendChild(rulesTabBtn);
    tabsBar.appendChild(backupTabBtn);
    modal.appendChild(tabsBar);

    const body = document.createElement('div');
    body.className = 'idea-sorter-rules-body';
    modal.appendChild(body);

    const renderActiveTab = () => {
      rulesTabBtn.setAttribute(
        'aria-selected',
        activeTab === 'rules' ? 'true' : 'false',
      );
      backupTabBtn.setAttribute(
        'aria-selected',
        activeTab === 'backup' ? 'true' : 'false',
      );

      if (activeTab === 'rules') {
        this.renderRulesTab(body, close, renderActiveTab);
      } else {
        this.renderBackupTab(body, close);
      }
    };

    rulesTabBtn.addEventListener('click', () => {
      activeTab = 'rules';
      renderActiveTab();
    });

    backupTabBtn.addEventListener('click', () => {
      activeTab = 'backup';
      renderActiveTab();
    });

    renderActiveTab();
  }

  private renderRulesTab(
    body: HTMLDivElement,
    close: () => void,
    onRefresh: () => void,
  ): void {
    body.replaceChildren();
    const state = this.callbacks.getState();
    const folderMap = new Map(state.folders.map((f) => [f.id, f]));

    const hint = document.createElement('p');
    hint.className = 'idea-sorter-modal-desc';
    hint.textContent =
      'Tự động gom cuộc trò chuyện vào thư mục theo tiền tố tiêu đề (ưu tiên tiền tố dài hơn, ví dụ pkm-content- khớp trước pkm-).';
    body.appendChild(hint);

    // Existing rules list
    const list = document.createElement('div');
    list.className = 'idea-sorter-rules-list';

    if (state.autoRules.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'idea-sorter-empty';
      empty.textContent = 'Chưa có quy tắc nào.';
      list.appendChild(empty);
    } else {
      for (const rule of state.autoRules) {
        list.appendChild(
          this.renderRuleRow(rule, folderMap.get(rule.folderId), onRefresh),
        );
      }
    }
    body.appendChild(list);

    // Add new rule form
    const form = document.createElement('form');
    form.className = 'idea-sorter-form idea-sorter-rules-form';

    const formTitle = document.createElement('div');
    formTitle.className = 'idea-sorter-menu-section-label';
    formTitle.textContent = 'Thêm quy tắc mới';
    form.appendChild(formTitle);

    const prefixInput = document.createElement('input');
    prefixInput.type = 'text';
    prefixInput.className = 'idea-sorter-input';
    prefixInput.placeholder = 'Tiền tố (vd: pkm-, agent-, animation-)';
    prefixInput.required = true;
    prefixInput.maxLength = 40;
    form.appendChild(prefixInput);

    const folderSelect = document.createElement('select');
    folderSelect.className = 'idea-sorter-input';
    folderSelect.setAttribute('aria-label', 'Chọn thư mục đích');

    if (state.folders.length === 0) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = '— Hãy tạo ít nhất 1 thư mục trước —';
      folderSelect.appendChild(opt);
      folderSelect.disabled = true;
    } else {
      for (const folder of state.folders) {
        const opt = document.createElement('option');
        opt.value = folder.id;
        opt.textContent = folder.name;
        folderSelect.appendChild(opt);
      }
    }
    form.appendChild(folderSelect);

    const optionsRow = document.createElement('div');
    optionsRow.className = 'idea-sorter-inline-row';

    const caseLabel = document.createElement('label');
    caseLabel.className = 'idea-sorter-checkbox-label';
    const caseInput = document.createElement('input');
    caseInput.type = 'checkbox';
    caseLabel.appendChild(caseInput);
    caseLabel.appendChild(document.createTextNode('Phân biệt hoa/thường'));
    optionsRow.appendChild(caseLabel);

    const useCustomColorLabel = document.createElement('label');
    useCustomColorLabel.className = 'idea-sorter-checkbox-label';
    const useCustomColor = document.createElement('input');
    useCustomColor.type = 'checkbox';
    const colorPicker = document.createElement('input');
    colorPicker.type = 'color';
    colorPicker.className = 'idea-sorter-color-input';
    colorPicker.value = COLOR_PRESETS[0].hex;
    colorPicker.disabled = true;
    useCustomColor.addEventListener('change', () => {
      colorPicker.disabled = !useCustomColor.checked;
    });
    useCustomColorLabel.appendChild(useCustomColor);
    useCustomColorLabel.appendChild(document.createTextNode('Màu riêng'));
    useCustomColorLabel.appendChild(colorPicker);
    optionsRow.appendChild(useCustomColorLabel);

    form.appendChild(optionsRow);

    const formFooter = document.createElement('div');
    formFooter.className = 'idea-sorter-modal-footer';

    if (state.folders.length === 0) {
      const quickFolderBtn = document.createElement('button');
      quickFolderBtn.type = 'button';
      quickFolderBtn.className = 'idea-sorter-btn';
      quickFolderBtn.textContent = '+ Tạo thư mục';
      quickFolderBtn.addEventListener('click', () => {
        this.openFolderModal(undefined, () => {
          this.openSettingsModal('rules');
        });
      });
      formFooter.appendChild(quickFolderBtn);
    } else {
      const reapplyBtn = document.createElement('button');
      reapplyBtn.type = 'button';
      reapplyBtn.className = 'idea-sorter-btn';
      reapplyBtn.textContent = 'Áp dụng lại';
      reapplyBtn.addEventListener('click', async () => {
        reapplyBtn.disabled = true;
        try {
          const count = await this.callbacks.onReapplyAutoRules();
          reapplyBtn.textContent = `Đã khớp ${count} chat`;
          setTimeout(() => {
            reapplyBtn.textContent = 'Áp dụng lại';
            reapplyBtn.disabled = false;
          }, 1200);
        } catch {
          reapplyBtn.disabled = false;
        }
      });
      formFooter.appendChild(reapplyBtn);
    }

    const addBtn = document.createElement('button');
    addBtn.type = 'submit';
    addBtn.className = 'idea-sorter-btn idea-sorter-btn--primary';
    addBtn.textContent = 'Thêm quy tắc';
    addBtn.disabled = state.folders.length === 0;
    formFooter.appendChild(addBtn);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'idea-sorter-btn';
    closeBtn.textContent = 'Đóng';
    closeBtn.addEventListener('click', close);
    formFooter.appendChild(closeBtn);

    form.appendChild(formFooter);

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const prefix = prefixInput.value.trim();
      const folderId = folderSelect.value;
      if (!prefix || !folderId) return;

      addBtn.disabled = true;
      try {
        await this.callbacks.onCreateAutoRule({
          prefix,
          folderId,
          color: useCustomColor.checked ? colorPicker.value : null,
          caseSensitive: caseInput.checked,
        });
        onRefresh();
      } finally {
        addBtn.disabled = false;
      }
    });

    body.appendChild(form);
  }

  private renderBackupTab(body: HTMLDivElement, close: () => void): void {
    body.replaceChildren();
    const state = this.callbacks.getState();

    const desc = document.createElement('p');
    desc.className = 'idea-sorter-modal-desc';
    desc.textContent =
      'Xuất hoặc nhập tệp .json chứa toàn bộ thư mục, màu viền cuộc trò chuyện và quy tắc tự động để đồng bộ giữa Firefox và Chrome.';
    body.appendChild(desc);

    const statsBox = document.createElement('div');
    statsBox.className = 'idea-sorter-backup-stats';
    statsBox.textContent = `Hiện có: ${state.folders.length} thư mục · ${Object.keys(state.chats).length} hội thoại đã lưu · ${state.autoRules.length} quy tắc tự động`;
    body.appendChild(statsBox);

    const statusEl = document.createElement('div');
    statusEl.className = 'idea-sorter-status';
    statusEl.setAttribute('role', 'status');
    statusEl.hidden = true;
    body.appendChild(statusEl);

    const showStatus = (message: string, kind: 'success' | 'error') => {
      statusEl.hidden = false;
      statusEl.setAttribute('data-kind', kind);
      statusEl.textContent = message;
    };

    // Export block
    const exportSection = document.createElement('div');
    exportSection.className = 'idea-sorter-backup-block';

    const exportBtn = document.createElement('button');
    exportBtn.type = 'button';
    exportBtn.className = 'idea-sorter-btn idea-sorter-btn--primary';
    exportBtn.setAttribute('data-action', 'export-json');
    exportBtn.textContent = 'Xuất cấu hình (.json)';
    exportBtn.disabled = !this.callbacks.onExportJson;
    exportBtn.addEventListener('click', async () => {
      if (!this.callbacks.onExportJson) return;
      exportBtn.disabled = true;
      try {
        const jsonText = await this.callbacks.onExportJson();
        this.triggerJsonDownload(jsonText);
        showStatus('Đã xuất tệp sao lưu .json thành công.', 'success');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Lỗi khi xuất JSON.';
        showStatus(msg, 'error');
      } finally {
        exportBtn.disabled = false;
      }
    });
    exportSection.appendChild(exportBtn);
    body.appendChild(exportSection);

    // Import block
    const importSection = document.createElement('div');
    importSection.className = 'idea-sorter-backup-block';

    const importLabel = document.createElement('div');
    importLabel.className = 'idea-sorter-menu-section-label';
    importLabel.textContent = 'Nhập cấu hình từ tệp .json';
    importSection.appendChild(importLabel);

    let importMode: ImportMode = 'replace';

    const modeGroup = document.createElement('div');
    modeGroup.className = 'idea-sorter-radio-group';

    const makeModeOption = (
      value: ImportMode,
      label: string,
      checked: boolean,
    ) => {
      const lbl = document.createElement('label');
      lbl.className = 'idea-sorter-checkbox-label';
      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'idea-sorter-import-mode';
      radio.value = value;
      radio.checked = checked;
      radio.addEventListener('change', () => {
        if (radio.checked) importMode = value;
      });
      lbl.appendChild(radio);
      lbl.appendChild(document.createTextNode(label));
      return lbl;
    };

    modeGroup.appendChild(
      makeModeOption('replace', 'Ghi đè toàn bộ (khôi phục 100%)', true),
    );
    modeGroup.appendChild(
      makeModeOption('merge', 'Gộp thêm vào dữ liệu hiện tại', false),
    );
    importSection.appendChild(modeGroup);

    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = '.json,application/json';
    fileInput.className = 'idea-sorter-hidden-file';
    fileInput.setAttribute('data-action', 'import-file-input');

    const importBtn = document.createElement('button');
    importBtn.type = 'button';
    importBtn.className = 'idea-sorter-btn';
    importBtn.setAttribute('data-action', 'import-json');
    importBtn.textContent = 'Chọn tệp .json để nhập...';
    importBtn.disabled = !this.callbacks.onImportJson;

    importBtn.addEventListener('click', () => {
      fileInput.value = '';
      fileInput.click();
    });

    fileInput.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (!file || !this.callbacks.onImportJson) return;

      importBtn.disabled = true;
      try {
        const text = await file.text();
        const stats = await this.callbacks.onImportJson(text, importMode);
        statsBox.textContent = `Hiện có: ${stats.folders} thư mục · ${stats.chats} hội thoại đã lưu · ${stats.autoRules} quy tắc tự động`;
        showStatus(
          `Nhập thành công (${importMode === 'replace' ? 'ghi đè' : 'gộp'}): ${stats.folders} thư mục, ${stats.chats} hội thoại, ${stats.autoRules} quy tắc.`,
          'success',
        );
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Tệp sao lưu không hợp lệ.';
        showStatus(msg, 'error');
      } finally {
        importBtn.disabled = false;
      }
    });

    importSection.appendChild(fileInput);
    importSection.appendChild(importBtn);
    body.appendChild(importSection);

    const footer = document.createElement('div');
    footer.className = 'idea-sorter-modal-footer';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'idea-sorter-btn';
    closeBtn.textContent = 'Đóng';
    closeBtn.addEventListener('click', close);
    footer.appendChild(closeBtn);
    body.appendChild(footer);
  }

  private triggerJsonDownload(jsonText: string): void {
    const dateStamp = new Date().toISOString().slice(0, 10);
    const filename = `gemini-idea-sorter-backup-${dateStamp}.json`;
    const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.setAttribute(EXTENSION_ATTRS.ownedNode, 'true');
    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  public closeModal(): void {
    this.cleanupModalKey?.();
    this.cleanupModalKey = null;
    this.activeModalBackdrop?.remove();
    this.activeModalBackdrop = null;
  }

  public cleanup(root: ParentNode = document): void {
    this.closeModal();
    const toolbars = root.querySelectorAll(
      `.${TOOLBAR_CLASS}[${EXTENSION_ATTRS.ownedNode}="true"]`,
    );
    for (const el of toolbars) {
      el.remove();
    }
  }

  private renderRuleRow(
    rule: AutoRule,
    folder: Folder | undefined,
    onRefresh: () => void,
  ): HTMLDivElement {
    const row = document.createElement('div');
    row.className = 'idea-sorter-rule-row';
    if (!rule.enabled) {
      row.setAttribute('data-disabled', 'true');
    }

    const toggle = document.createElement('input');
    toggle.type = 'checkbox';
    toggle.checked = rule.enabled;
    toggle.title = rule.enabled ? 'Đang bật' : 'Đang tắt';
    toggle.addEventListener('change', async () => {
      await this.callbacks.onToggleAutoRule(rule.id, toggle.checked);
      onRefresh();
    });
    row.appendChild(toggle);

    const prefixCode = document.createElement('code');
    prefixCode.className = 'idea-sorter-rule-prefix';
    prefixCode.textContent = rule.prefix;
    row.appendChild(prefixCode);

    const arrow = document.createElement('span');
    arrow.className = 'idea-sorter-rule-arrow';
    arrow.textContent = '→';
    row.appendChild(arrow);

    const target = document.createElement('span');
    target.className = 'idea-sorter-rule-target';

    const dot = document.createElement('span');
    dot.className = 'idea-sorter-folder-dot';
    dot.style.backgroundColor = rule.color ?? folder?.color ?? COLOR_PRESETS[0].hex;
    target.appendChild(dot);

    const folderName = document.createElement('span');
    folderName.textContent = folder?.name ?? '(Đã xóa)';
    target.appendChild(folderName);
    row.appendChild(target);

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'idea-sorter-folder-action-btn';
    delBtn.setAttribute('aria-label', 'Xóa quy tắc');
    delBtn.title = 'Xóa quy tắc';
    delBtn.appendChild(createSvg('M18 6L6 18M6 6l12 12', 13));
    delBtn.addEventListener('click', async () => {
      await this.callbacks.onDeleteAutoRule(rule.id);
      onRefresh();
    });
    row.appendChild(delBtn);

    return row;
  }

  private createModal(title: string): {
    modal: HTMLDivElement;
    close: () => void;
  } {
    this.closeModal();

    const backdrop = document.createElement('div');
    backdrop.className = MODAL_BACKDROP_CLASS;
    backdrop.setAttribute(EXTENSION_ATTRS.ownedNode, 'true');

    const modal = document.createElement('div');
    modal.className = 'idea-sorter-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', title);

    const header = document.createElement('div');
    header.className = 'idea-sorter-modal-header';

    const heading = document.createElement('h3');
    heading.className = 'idea-sorter-modal-title';
    heading.textContent = title;
    header.appendChild(heading);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'idea-sorter-icon-btn';
    closeBtn.setAttribute('aria-label', 'Đóng');
    closeBtn.appendChild(createSvg('M18 6L6 18M6 6l12 12', 15));
    header.appendChild(closeBtn);

    modal.appendChild(header);
    backdrop.appendChild(modal);
    document.body.appendChild(backdrop);

    const close = () => this.closeModal();

    closeBtn.addEventListener('click', close);
    backdrop.addEventListener('mousedown', (event) => {
      if (event.target === backdrop) close();
    });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
      }
    };
    document.addEventListener('keydown', onKeyDown, true);

    this.activeModalBackdrop = backdrop;
    this.cleanupModalKey = () => {
      document.removeEventListener('keydown', onKeyDown, true);
    };

    return { modal, close };
  }
}
