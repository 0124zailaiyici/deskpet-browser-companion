const CONFIG_KEY = "deskpetExtensionConfig";
const DEFAULT_CONFIG = {
  enabled: true,
  options: {
    name: "小团",
    size: "compact",
    theme: "mint",
    muted: false,
    initialBubble: "安静陪你把事情做完。",
    siteFilterMode: "all",
    siteRules: [],
  },
};

const tabButtons = [...document.querySelectorAll("[data-tab-target]")];
const tabPanels = [...document.querySelectorAll("[data-tab-panel]")];

const enabledInput = document.getElementById("enabled");
const nameInput = document.getElementById("name");
const sizeInput = document.getElementById("size");
const themeInput = document.getElementById("theme");
const mutedInput = document.getElementById("muted");
const messageInput = document.getElementById("message");
const siteFilterModeInput = document.getElementById("site-filter-mode");
const siteRulesInput = document.getElementById("site-rules");
const currentSiteSummaryNode = document.getElementById("current-site-summary");
const toggleCurrentSiteButton = document.getElementById("toggle-current-site");
const saveButton = document.getElementById("save");
const remountButton = document.getElementById("remount");
const resetButton = document.getElementById("reset");
const statusNode = document.getElementById("status");

const memorySummaryNode = document.getElementById("memory-summary");
const createPageMemoryButton = document.getElementById("create-page-memory");
const createSiteMemoryButton = document.getElementById("create-site-memory");

const memoryVaultSearchInput = document.getElementById("memory-vault-search");
const memoryVaultScopeFilterInput = document.getElementById("memory-vault-scope-filter");
const memoryVaultReminderFilterInput = document.getElementById("memory-vault-reminder-filter");
const memoryVaultViewModeInput = document.getElementById("memory-vault-view-mode");
const memoryVaultSortInput = document.getElementById("memory-vault-sort");
const memoryVaultListNode = document.getElementById("memory-vault-list");

const memoryRecordEditorNode = document.getElementById("memory-record-editor");
const memoryRecordTargetNode = document.getElementById("memory-record-target");
const memoryRecordNoteInput = document.getElementById("memory-record-note");
const memoryRecordReminderEnabledInput = document.getElementById("memory-record-reminder-enabled");
const memoryRecordReminderAtInput = document.getElementById("memory-record-reminder-at");
const memoryRecordFrequencyInput = document.getElementById("memory-record-frequency");
const memoryRecordSaveButton = document.getElementById("memory-record-save");
const memoryRecordCancelButton = document.getElementById("memory-record-cancel");

const exportMemoryButton = document.getElementById("export-memory");
const importMemoryButton = document.getElementById("import-memory");
const clearMemoryButton = document.getElementById("clear-memory");
const memoryFileInput = document.getElementById("memory-file");

let currentHost = "";
let currentPageUrl = "";
let currentMemoryState = null;
let allRecords = [];
let editingDraft = null;
const collapsedVaultGroups = new Set();

function setActiveTab(tabName) {
  for (const button of tabButtons) {
    button.classList.toggle("is-active", button.dataset.tabTarget === tabName);
  }

  for (const panel of tabPanels) {
    panel.classList.toggle("is-active", panel.dataset.tabPanel === tabName);
  }
}

function normalizeMuted(value) {
  if (value === true || value === false) {
    return value;
  }
  return String(value) === "true";
}

function normalizeHostRule(value) {
  const text = String(value || "").trim().toLowerCase();
  if (!text) {
    return "";
  }

  try {
    return new URL(text.includes("://") ? text : `https://${text}`).host.toLowerCase();
  } catch {
    return text.replace(/^\/+|\/+$/g, "").split("/")[0].replace(/^\.+/, "");
  }
}

function parseSiteRules(value) {
  return [...new Set(String(value || "").split(/\r?\n/).map(normalizeHostRule).filter(Boolean))];
}

function normalizeConfig(config) {
  const options = config?.options || {};
  const siteFilterMode =
    options.siteFilterMode === "allowlist" || options.siteFilterMode === "blocklist"
      ? options.siteFilterMode
      : "all";

  return {
    enabled: Boolean(config?.enabled ?? DEFAULT_CONFIG.enabled),
    options: {
      ...DEFAULT_CONFIG.options,
      ...options,
      muted: normalizeMuted(options.muted),
      siteFilterMode,
      siteRules: Array.isArray(options.siteRules)
        ? [...new Set(options.siteRules.map(normalizeHostRule).filter(Boolean))]
        : [],
    },
  };
}

function isSiteMatched(rule, host) {
  if (!rule || !host) {
    return false;
  }
  return host === rule || host.endsWith(`.${rule}`);
}

function isCurrentSiteEnabled(config) {
  const normalized = normalizeConfig(config);
  if (!normalized.enabled || !currentHost) {
    return normalized.enabled;
  }

  if (normalized.options.siteFilterMode === "allowlist") {
    return normalized.options.siteRules.some((rule) => isSiteMatched(rule, currentHost));
  }

  if (normalized.options.siteFilterMode === "blocklist") {
    return !normalized.options.siteRules.some((rule) => isSiteMatched(rule, currentHost));
  }

  return true;
}

function setStatus(message) {
  statusNode.textContent = message;
}

function sendRuntimeMessage(message) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(message, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }

      if (!response?.ok) {
        reject(new Error(response?.error || "扩展操作失败。"));
        return;
      }

      resolve(response);
    });
  });
}

function sendMessageToActiveTab(message) {
  return new Promise((resolve, reject) => {
    chrome.tabs.query({ active: true, lastFocusedWindow: true }, (tabs) => {
      const activeTab = tabs[0];
      if (!activeTab?.id) {
        reject(new Error("没找到当前标签页。"));
        return;
      }

      chrome.tabs.sendMessage(activeTab.id, message, (response) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }

        if (!response?.ok) {
          reject(new Error(response?.error || "当前页面应用失败。"));
          return;
        }

        resolve(response);
      });
    });
  });
}

function downloadTextFile(filename, content) {
  const blob = new Blob([content], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

function formatReminderMeta(record) {
  if (!record?.reminderEnabled || !record?.reminderAt) {
    return "无提醒";
  }

  const date = new Date(record.reminderAt);
  if (Number.isNaN(date.getTime())) {
    return "提醒时间异常";
  }

  const frequencyLabel =
    record.frequency === "daily" ? "每天" : record.frequency === "weekly" ? "每周" : "单次";

  return `${frequencyLabel} · ${date.toLocaleString("zh-CN", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })}`;
}

function renderMemoryItem(title, record, emptyText) {
  if (!record) {
    return `
      <div class="memory-item">
        <div class="memory-label">${title}</div>
        <div class="memory-empty">${emptyText}</div>
      </div>
    `;
  }

  const note = String(record.note || "").trim() || "这条记录只有提醒，没有备注。";
  const scope = record.scope === "site" ? "site" : "page";
  return `
    <div class="memory-item">
      <div class="memory-label">${title}</div>
      <div class="memory-note">${note}</div>
      <div class="memory-meta">${formatReminderMeta(record)}</div>
      <div class="memory-actions">
        <button type="button" class="secondary" data-delete-scope="${scope}">删除这条</button>
      </div>
    </div>
  `;
}

function renderMemorySummary(state) {
  currentMemoryState = state || null;

  createPageMemoryButton.textContent = state?.pageRecord ? "编辑当前页记忆" : "新建当前页记忆";
  createSiteMemoryButton.textContent = state?.siteRecord ? "编辑当前站点记忆" : "新建当前站点记忆";

  if (!state) {
    memorySummaryNode.innerHTML = '<div class="memory-empty">当前页暂时没有可读取的记忆信息。</div>';
    return;
  }

  memorySummaryNode.innerHTML = `
    ${renderMemoryItem("页面备注", state.pageRecord, "当前页面还没有记忆。")}
    ${renderMemoryItem("站点备注", state.siteRecord, "当前站点还没有记忆。")}
  `;
}

function formatRecordTarget(record) {
  return record.scope === "site" ? record.siteHost || "" : record.pageUrl || "";
}

function formatDateTimeLocalValue(value) {
  if (!value) {
    return "";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hour = String(date.getHours()).padStart(2, "0");
  const minute = String(date.getMinutes()).padStart(2, "0");
  return `${year}-${month}-${day}T${hour}:${minute}`;
}

function closeRecordEditor() {
  editingDraft = null;
  memoryRecordEditorNode.classList.remove("is-open");
}

function openRecordEditor(record) {
  editingDraft = { ...record };
  memoryRecordEditorNode.classList.add("is-open");
  memoryRecordTargetNode.textContent = `${record.scope === "site" ? "站点" : "页面"}：${formatRecordTarget(record)}`;
  memoryRecordNoteInput.value = String(record.note || "");
  memoryRecordReminderEnabledInput.checked = Boolean(record.reminderEnabled);
  memoryRecordReminderAtInput.value = formatDateTimeLocalValue(record.reminderAt);
  memoryRecordFrequencyInput.value =
    record.frequency === "daily" || record.frequency === "weekly" ? record.frequency : "once";
}

function openQuickMemoryEditor(scope) {
  const existingRecord =
    scope === "site" ? currentMemoryState?.siteRecord || null : currentMemoryState?.pageRecord || null;

  if (existingRecord) {
    openRecordEditor(existingRecord);
    setActiveTab("current");
    setStatus(scope === "site" ? "当前站点记忆已回填到编辑区。" : "当前页面记忆已回填到编辑区。");
    return;
  }

  const draft =
    scope === "site"
      ? {
          id: "",
          scope: "site",
          siteHost: currentHost,
          note: "",
          reminderEnabled: false,
          reminderAt: null,
          frequency: "once",
        }
      : {
          id: "",
          scope: "page",
          pageUrl: currentPageUrl,
          siteHost: currentHost,
          note: "",
          reminderEnabled: false,
          reminderAt: null,
          frequency: "once",
        };

  openRecordEditor(draft);
  setActiveTab("current");
  setStatus(scope === "site" ? "可以直接为当前站点新建记忆了。" : "可以直接为当前页面新建记忆了。");
}

function getSortedRecords(records) {
  const sortMode = memoryVaultSortInput.value || "updated-desc";
  const next = [...records];

  const compareTime = (value) => {
    const time = value ? new Date(value).getTime() : Number.NaN;
    return Number.isFinite(time) ? time : null;
  };

  next.sort((a, b) => {
    if (sortMode.startsWith("reminder")) {
      const timeA = compareTime(a.reminderAt);
      const timeB = compareTime(b.reminderAt);
      if (timeA === null && timeB === null) {
        return 0;
      }
      if (timeA === null) {
        return 1;
      }
      if (timeB === null) {
        return -1;
      }
      return sortMode === "reminder-asc" ? timeA - timeB : timeB - timeA;
    }

    const timeA = compareTime(a.updatedAt || a.createdAt) ?? 0;
    const timeB = compareTime(b.updatedAt || b.createdAt) ?? 0;
    return sortMode === "updated-asc" ? timeA - timeB : timeB - timeA;
  });

  return next;
}

function getFilteredRecords(records) {
  const query = String(memoryVaultSearchInput.value || "").trim().toLowerCase();
  const scopeFilter = memoryVaultScopeFilterInput.value || "all";
  const reminderFilter = memoryVaultReminderFilterInput.value || "all";

  return getSortedRecords(records).filter((record) => {
    if (scopeFilter !== "all" && record.scope !== scopeFilter) {
      return false;
    }

    if (reminderFilter === "enabled" && !record.reminderEnabled) {
      return false;
    }

    if (reminderFilter === "disabled" && record.reminderEnabled) {
      return false;
    }

    if (!query) {
      return true;
    }

    const haystack = [record.note, record.pageUrl, record.siteHost, record.scope]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return haystack.includes(query);
  });
}

function renderVaultItem(record) {
  const target = formatRecordTarget(record);
  const note = String(record.note || "").trim() || "只有提醒，没有备注。";
  const updatedAt = record.updatedAt || record.createdAt;

  return `
    <div class="vault-item">
      <div class="vault-topline">
        <span class="vault-badge">${record.scope === "site" ? "站点" : "页面"}</span>
        <span class="vault-meta">${updatedAt ? new Date(updatedAt).toLocaleString("zh-CN") : ""}</span>
      </div>
      <div class="vault-host">${target || "无目标"}</div>
      <div class="vault-note">${note}</div>
      <div class="vault-meta">${formatReminderMeta(record)}</div>
      <div class="memory-actions">
        ${record.scope === "page" && record.pageUrl ? `<button type="button" class="secondary" data-open-url="${record.pageUrl}">打开页面</button>` : ""}
        <button type="button" class="secondary" data-edit-id="${record.id}">编辑</button>
        <button type="button" class="secondary" data-delete-id="${record.id}">删除</button>
      </div>
    </div>
  `;
}

function renderGroupedVault(records) {
  const groups = new Map();

  for (const record of records) {
    const key = normalizeHostRule(record.siteHost || record.pageUrl || "未分组");
    if (!groups.has(key)) {
      groups.set(key, []);
    }
    groups.get(key).push(record);
  }

  return [...groups.entries()]
    .map(([host, items]) => {
      const collapsed = collapsedVaultGroups.has(host);
      return `
        <div class="vault-group">
          <div class="vault-group-header">
            <div>
              <div class="vault-group-title">${host || "未分组"}</div>
              <div class="vault-group-meta">共 ${items.length} 条记录</div>
            </div>
            <button type="button" class="secondary vault-group-toggle" data-group-host="${host}">
              ${collapsed ? "展开" : "收起"}
            </button>
          </div>
          ${collapsed ? "" : `<div class="vault-group-items">${items.map((record) => renderVaultItem(record)).join("")}</div>`}
        </div>
      `;
    })
    .join("");
}

function renderMemoryVault(records) {
  const filtered = getFilteredRecords(records);
  const viewMode = memoryVaultViewModeInput.value || "flat";

  if (!filtered.length) {
    memoryVaultListNode.innerHTML = '<div class="memory-empty">没有匹配到记忆记录。</div>';
    return;
  }

  memoryVaultListNode.innerHTML =
    viewMode === "grouped"
      ? renderGroupedVault(filtered)
      : filtered.map((record) => renderVaultItem(record)).join("");
}

function writeConfig(config) {
  const normalized = normalizeConfig(config);
  enabledInput.checked = Boolean(normalized.enabled);
  nameInput.value = normalized.options.name;
  sizeInput.value = normalized.options.size;
  themeInput.value = normalized.options.theme;
  mutedInput.value = String(normalizeMuted(normalized.options.muted));
  messageInput.value = normalized.options.initialBubble;
  siteFilterModeInput.value = normalized.options.siteFilterMode;
  siteRulesInput.value = normalized.options.siteRules.join("\n");
  updateCurrentSiteSummary(normalized);
}

function readConfig() {
  return normalizeConfig({
    enabled: enabledInput.checked,
    options: {
      name: nameInput.value.trim() || DEFAULT_CONFIG.options.name,
      size: sizeInput.value,
      theme: themeInput.value,
      muted: normalizeMuted(mutedInput.value),
      initialBubble: messageInput.value.trim() || DEFAULT_CONFIG.options.initialBubble,
      siteFilterMode: siteFilterModeInput.value,
      siteRules: parseSiteRules(siteRulesInput.value),
    },
  });
}

function updateCurrentSiteSummary(config = readConfig()) {
  if (!currentHost) {
    currentSiteSummaryNode.textContent = "当前站点读取失败。";
    toggleCurrentSiteButton.disabled = true;
    return;
  }

  toggleCurrentSiteButton.disabled = false;
  const normalized = normalizeConfig(config);
  const matched = normalized.options.siteRules.some((rule) => isSiteMatched(rule, currentHost));
  const enabled = isCurrentSiteEnabled(normalized);
  const modeLabel =
    normalized.options.siteFilterMode === "allowlist"
      ? "仅白名单启用"
      : normalized.options.siteFilterMode === "blocklist"
        ? "黑名单排除"
        : "全部启用";

  currentSiteSummaryNode.textContent = `当前站点：${currentHost}｜模式：${modeLabel}｜当前结果：${enabled ? "会注入" : "不注入"}${matched ? "｜列表已命中" : ""}`;

  if (normalized.options.siteFilterMode === "all") {
    toggleCurrentSiteButton.textContent = "加入排除列表";
    return;
  }

  if (normalized.options.siteFilterMode === "blocklist") {
    toggleCurrentSiteButton.textContent = matched ? "移出排除列表" : "加入排除列表";
    return;
  }

  toggleCurrentSiteButton.textContent = matched ? "移出允许列表" : "加入允许列表";
}

async function applyToActiveTab(config, forceRemount = false) {
  await sendMessageToActiveTab({
    type: "deskpet-extension-apply",
    config,
    forceRemount,
  });
}

async function readMemoryFromActiveTab() {
  const response = await sendMessageToActiveTab({ type: "deskpet-memory-read-popup" });
  renderMemorySummary(response.state || null);
}

async function saveConfig(forceRemount = false) {
  const config = readConfig();
  await chrome.storage.sync.set({ [CONFIG_KEY]: config });
  await applyToActiveTab(config, forceRemount);
  updateCurrentSiteSummary(config);
  await readMemoryFromActiveTab();
  setStatus(forceRemount ? "已强制重挂载当前页团子。" : "已保存并应用到当前页。");
}

function toggleCurrentSiteRule() {
  if (!currentHost) {
    setStatus("当前站点读取失败。");
    return;
  }

  const config = readConfig();
  const rules = new Set(config.options.siteRules);
  const matched = [...rules].some((rule) => isSiteMatched(rule, currentHost));

  if (config.options.siteFilterMode === "all") {
    config.options.siteFilterMode = "blocklist";
    rules.add(currentHost);
  } else if (matched) {
    for (const rule of [...rules]) {
      if (isSiteMatched(rule, currentHost)) {
        rules.delete(rule);
      }
    }
  } else {
    rules.add(currentHost);
  }

  config.options.siteRules = [...rules];
  writeConfig(config);
  setStatus("当前站点规则已更新，记得点保存并应用。");
}

function refreshCurrentTabMemoryView() {
  chrome.storage.local.get("deskpetExtensionMemory", () => {
    void readMemoryFromActiveTab().catch((error) => {
      setStatus(error instanceof Error ? error.message : "读取当前页记忆失败。");
    });
  });
}

async function refreshMemoryVault() {
  const response = await sendRuntimeMessage({ type: "deskpet-memory-list-all" });
  allRecords = Array.isArray(response.records) ? response.records : [];
  renderMemoryVault(allRecords);
}

async function initCurrentPageContext() {
  return new Promise((resolve) => {
    chrome.tabs.query({ active: true, lastFocusedWindow: true }, (tabs) => {
      const activeTab = tabs[0];
      if (!activeTab?.url) {
        currentHost = "";
        currentPageUrl = "";
        resolve();
        return;
      }

      try {
        const url = new URL(activeTab.url);
        currentHost = url.host.toLowerCase();
        currentPageUrl = url.href;
      } catch {
        currentHost = "";
        currentPageUrl = "";
      }
      resolve();
    });
  });
}

tabButtons.forEach((button) => {
  button.addEventListener("click", () => {
    setActiveTab(button.dataset.tabTarget);
  });
});

saveButton.addEventListener("click", () => {
  void saveConfig(false).catch((error) => {
    setStatus(error instanceof Error ? error.message : "保存失败。");
  });
});

remountButton.addEventListener("click", () => {
  void saveConfig(true).catch((error) => {
    setStatus(error instanceof Error ? error.message : "重挂载失败。");
  });
});

resetButton.addEventListener("click", () => {
  writeConfig(DEFAULT_CONFIG);
  setStatus("已恢复默认配置，记得点保存并应用。");
});

siteFilterModeInput.addEventListener("change", () => {
  updateCurrentSiteSummary();
});

siteRulesInput.addEventListener("input", () => {
  updateCurrentSiteSummary();
});

memoryVaultSearchInput.addEventListener("input", () => {
  renderMemoryVault(allRecords);
});

memoryVaultScopeFilterInput.addEventListener("change", () => {
  renderMemoryVault(allRecords);
});

memoryVaultReminderFilterInput.addEventListener("change", () => {
  renderMemoryVault(allRecords);
});

memoryVaultViewModeInput.addEventListener("change", () => {
  renderMemoryVault(allRecords);
});

memoryVaultSortInput.addEventListener("change", () => {
  renderMemoryVault(allRecords);
});

createPageMemoryButton.addEventListener("click", () => {
  openQuickMemoryEditor("page");
});

createSiteMemoryButton.addEventListener("click", () => {
  openQuickMemoryEditor("site");
});

toggleCurrentSiteButton.addEventListener("click", () => {
  toggleCurrentSiteRule();
});

exportMemoryButton.addEventListener("click", async () => {
  try {
    const response = await sendRuntimeMessage({ type: "deskpet-memory-export" });
    const payload = JSON.stringify(response.payload, null, 2);
    const timestamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
    downloadTextFile(`deskpet-memory-${timestamp}.json`, payload);
    setStatus("记忆已导出。");
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "导出记忆失败。");
  }
});

importMemoryButton.addEventListener("click", () => {
  memoryFileInput.click();
});

memoryFileInput.addEventListener("change", async () => {
  const file = memoryFileInput.files?.[0];
  if (!file) {
    return;
  }

  try {
    const text = await file.text();
    const payload = JSON.parse(text);
    const response = await sendRuntimeMessage({
      type: "deskpet-memory-import",
      payload,
    });
    setStatus(`记忆已导入，共 ${response.count || 0} 条。`);
    refreshCurrentTabMemoryView();
    await refreshMemoryVault();
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "导入记忆失败。");
  } finally {
    memoryFileInput.value = "";
  }
});

clearMemoryButton.addEventListener("click", async () => {
  try {
    await sendRuntimeMessage({ type: "deskpet-memory-clear-all" });
    setStatus("全部记忆已清空。");
    refreshCurrentTabMemoryView();
    await refreshMemoryVault();
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "清空记忆失败。");
  }
});

memorySummaryNode.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLButtonElement)) {
    return;
  }

  const scope = target.dataset.deleteScope;
  if (scope !== "page" && scope !== "site") {
    return;
  }

  void sendMessageToActiveTab({ type: "deskpet-memory-delete-popup", scope })
    .then((response) => {
      renderMemorySummary(response.state || null);
      setStatus(scope === "page" ? "当前页面记忆已删除。" : "当前站点记忆已删除。");
    })
    .catch((error) => {
      setStatus(error instanceof Error ? error.message : "删除记忆失败。");
    });
});

memoryVaultListNode.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLButtonElement)) {
    return;
  }

  const groupHost = target.dataset.groupHost;
  if (groupHost) {
    if (collapsedVaultGroups.has(groupHost)) {
      collapsedVaultGroups.delete(groupHost);
    } else {
      collapsedVaultGroups.add(groupHost);
    }
    renderMemoryVault(allRecords);
    return;
  }

  const openUrl = target.dataset.openUrl;
  if (openUrl) {
    void chrome.tabs.create({ url: openUrl });
    return;
  }

  const editId = target.dataset.editId;
  if (editId) {
    const record = allRecords.find((item) => item.id === editId);
    if (!record) {
      setStatus("没找到这条记忆。");
      return;
    }

    openRecordEditor(record);
    setActiveTab("vault");
    setStatus("这条记忆已回填到编辑区。");
    return;
  }

  const deleteId = target.dataset.deleteId;
  if (!deleteId) {
    return;
  }

  void sendRuntimeMessage({ type: "deskpet-memory-delete-id", id: deleteId })
    .then((response) => {
      allRecords = Array.isArray(response.records) ? response.records : [];
      renderMemoryVault(allRecords);
      refreshCurrentTabMemoryView();
      setStatus("这条记忆已删除。");
    })
    .catch((error) => {
      setStatus(error instanceof Error ? error.message : "删除记忆失败。");
    });
});

memoryRecordCancelButton.addEventListener("click", () => {
  closeRecordEditor();
  setStatus("已取消编辑。");
});

memoryRecordSaveButton.addEventListener("click", async () => {
  const draft = editingDraft;
  if (!draft) {
    setStatus("当前没有可保存的记忆。");
    return;
  }

  try {
    const reminderEnabled = memoryRecordReminderEnabledInput.checked;
    const reminderAt = reminderEnabled
      ? new Date(memoryRecordReminderAtInput.value).toISOString()
      : null;

    const response = await sendRuntimeMessage({
      type: "deskpet-memory-save-record",
      input: {
        id: draft.id,
        scope: draft.scope,
        pageUrl: draft.pageUrl,
        siteHost: draft.siteHost,
        note: memoryRecordNoteInput.value,
        reminderEnabled,
        reminderAt,
        frequency: memoryRecordFrequencyInput.value,
      },
    });

    allRecords = Array.isArray(response.records) ? response.records : [];
    renderMemoryVault(allRecords);
    refreshCurrentTabMemoryView();
    closeRecordEditor();
    setStatus("记忆修改已保存。");
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "保存修改失败。");
  }
});

chrome.storage.sync.get({ [CONFIG_KEY]: DEFAULT_CONFIG }, async (result) => {
  await initCurrentPageContext();
  writeConfig(result[CONFIG_KEY] || DEFAULT_CONFIG);
  setStatus("当前配置已载入。");
  try {
    await readMemoryFromActiveTab();
    await refreshMemoryVault();
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "读取当前页信息失败。");
  }
});
