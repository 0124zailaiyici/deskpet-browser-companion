const CONFIG_KEY = "deskpetExtensionConfig";
const DEFAULT_CONFIG = {
  enabled: true,
  options: {
    name: "小团",
    size: "compact",
    theme: "mint",
    muted: false,
    initialBubble: "安静陪你把事情做完。",
  },
};

const enabledInput = document.getElementById("enabled");
const nameInput = document.getElementById("name");
const sizeInput = document.getElementById("size");
const themeInput = document.getElementById("theme");
const mutedInput = document.getElementById("muted");
const messageInput = document.getElementById("message");
const saveButton = document.getElementById("save");
const remountButton = document.getElementById("remount");
const resetButton = document.getElementById("reset");
const statusNode = document.getElementById("status");

function normalizeMuted(value) {
  if (value === true || value === false) {
    return value;
  }

  return String(value) === "true";
}

function setStatus(message) {
  statusNode.textContent = message;
}

function writeConfig(config) {
  enabledInput.checked = Boolean(config.enabled);
  nameInput.value = config.options.name;
  sizeInput.value = config.options.size;
  themeInput.value = config.options.theme;
  mutedInput.value = String(normalizeMuted(config.options.muted));
  messageInput.value = config.options.initialBubble;
}

function readConfig() {
  return {
    enabled: enabledInput.checked,
    options: {
      name: nameInput.value.trim() || DEFAULT_CONFIG.options.name,
      size: sizeInput.value,
      theme: themeInput.value,
      muted: normalizeMuted(mutedInput.value),
      initialBubble: messageInput.value.trim() || DEFAULT_CONFIG.options.initialBubble,
    },
  };
}

function applyToActiveTab(config, forceRemount = false) {
  chrome.tabs.query({ active: true, lastFocusedWindow: true }, (tabs) => {
    const activeTab = tabs[0];
    if (!activeTab?.id) {
      setStatus("已保存，但没找到当前标签页。");
      return;
    }

    chrome.tabs.sendMessage(
      activeTab.id,
      { type: "deskpet-extension-apply", config, forceRemount },
      () => {
        if (chrome.runtime.lastError) {
          setStatus("已保存，当前页可能需要刷新一次。");
          return;
        }

        if (forceRemount) {
          setStatus("已强制重挂载当前页团子。");
          return;
        }

        setStatus(
          normalizeMuted(config.options.muted)
            ? "已保存。当前为静音，如页面没跟着变可点“强制重挂载”。"
            : "已保存。如页面没跟着变可点“强制重挂载”。",
        );
      },
    );
  });
}

chrome.storage.sync.get({ [CONFIG_KEY]: DEFAULT_CONFIG }, (result) => {
  writeConfig(result[CONFIG_KEY] || DEFAULT_CONFIG);
  setStatus("当前配置已载入。");
});

saveButton.addEventListener("click", () => {
  const config = readConfig();

  chrome.storage.sync.set({ [CONFIG_KEY]: config }, () => {
    applyToActiveTab(config, false);
  });
});

remountButton.addEventListener("click", () => {
  const config = readConfig();

  chrome.storage.sync.set({ [CONFIG_KEY]: config }, () => {
    applyToActiveTab(config, true);
  });
});

resetButton.addEventListener("click", () => {
  writeConfig(DEFAULT_CONFIG);
  chrome.storage.sync.set({ [CONFIG_KEY]: DEFAULT_CONFIG }, () => {
    applyToActiveTab(DEFAULT_CONFIG, true);
  });
});
