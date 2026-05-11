const CONFIG_KEY = "deskpetExtensionConfig";
const MEMORY_KEY = "deskpetExtensionMemory";
const MEMORY_EVENT_PREFIX = "deskpet-extension-memory";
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

const injectedLinkIds = new Set();
const injectedScriptIds = new Set();
let lastAppliedConfigJson = "";
let extensionEnabled = true;
let memorySyncIntervalId = null;

function runtimeUrl(path) {
  return chrome.runtime.getURL(path);
}

function getPageContext() {
  return {
    pageUrl: window.location.href,
    siteHost: window.location.host,
  };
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

function normalizeOptions(options) {
  const siteFilterMode =
    options?.siteFilterMode === "allowlist" || options?.siteFilterMode === "blocklist"
      ? options.siteFilterMode
      : "all";
  const siteRules = Array.isArray(options?.siteRules)
    ? options.siteRules.map(normalizeHostRule).filter(Boolean)
    : [];

  return {
    ...DEFAULT_CONFIG.options,
    ...(options || {}),
    siteFilterMode,
    siteRules: [...new Set(siteRules)],
  };
}

function normalizeConfig(config) {
  return {
    enabled: Boolean(config?.enabled ?? DEFAULT_CONFIG.enabled),
    options: normalizeOptions(config?.options),
  };
}

function isSiteMatched(rule, siteHost) {
  if (!rule || !siteHost) {
    return false;
  }

  return siteHost === rule || siteHost.endsWith(`.${rule}`);
}

function shouldEnableOnCurrentSite(options) {
  const siteHost = window.location.host.toLowerCase();
  if (!siteHost) {
    return true;
  }

  if (options.siteFilterMode === "allowlist") {
    return options.siteRules.some((rule) => isSiteMatched(rule, siteHost));
  }

  if (options.siteFilterMode === "blocklist") {
    return !options.siteRules.some((rule) => isSiteMatched(rule, siteHost));
  }

  return true;
}

function getCurrentConfig() {
  return new Promise((resolve) => {
    chrome.storage.sync.get({ [CONFIG_KEY]: DEFAULT_CONFIG }, (result) => {
      resolve(normalizeConfig(result[CONFIG_KEY] || DEFAULT_CONFIG));
    });
  });
}

function injectStyle(href, id) {
  if (injectedLinkIds.has(id) || document.getElementById(id)) {
    return;
  }

  const link = document.createElement("link");
  link.id = id;
  link.rel = "stylesheet";
  link.href = href;
  (document.head || document.documentElement).appendChild(link);
  injectedLinkIds.add(id);
}

function injectScript(src, id) {
  if (injectedScriptIds.has(id) || document.getElementById(id)) {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.id = id;
    script.src = src;
    script.async = false;
    script.onload = () => {
      injectedScriptIds.add(id);
      resolve();
    };
    script.onerror = () => reject(new Error(`Failed to load ${src}`));
    (document.head || document.documentElement).appendChild(script);
  });
}

function dispatchPageEvent(name, detail) {
  document.dispatchEvent(new CustomEvent(name, { detail }));
}

async function ensureInjected() {
  injectStyle(runtimeUrl("style.css"), "deskpet-extension-style");
  await injectScript(runtimeUrl("react.production.min.js"), "deskpet-react");
  await injectScript(runtimeUrl("react-dom.production.min.js"), "deskpet-react-dom");
  await injectScript(runtimeUrl("deskpet.global.js"), "deskpet-bundle");
  await injectScript(runtimeUrl("page/deskpet-memory-bridge.js"), "deskpet-memory-bridge");
  await injectScript(runtimeUrl("page/deskpet-extension-main.js"), "deskpet-extension-main");
}

function sendMemoryMessage(type, payload = {}) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(
      {
        type,
        ...payload,
        ...getPageContext(),
      },
      (response) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }

        if (!response?.ok) {
          reject(new Error(response?.error || "DeskPet memory request failed."));
          return;
        }

        resolve(response.state || null);
      },
    );
  });
}

async function syncMemoryState() {
  if (!extensionEnabled) {
    return;
  }

  await ensureInjected();
  const state = await sendMemoryMessage("deskpet-memory-get-state");
  dispatchPageEvent(`${MEMORY_EVENT_PREFIX}-sync`, { state });
}

function stopMemorySyncLoop() {
  if (memorySyncIntervalId !== null) {
    window.clearInterval(memorySyncIntervalId);
    memorySyncIntervalId = null;
  }
}

function startMemorySyncLoop() {
  stopMemorySyncLoop();
  if (!extensionEnabled) {
    return;
  }

  memorySyncIntervalId = window.setInterval(() => {
    if (document.visibilityState === "hidden") {
      return;
    }

    void syncMemoryState();
  }, 5_000);
}

async function applyConfig(config, force = false, forceRemount = false) {
  const normalizedConfig = normalizeConfig(config || DEFAULT_CONFIG);
  const serialized = JSON.stringify(normalizedConfig);
  if (!force && !forceRemount && serialized === lastAppliedConfigJson) {
    return;
  }

  lastAppliedConfigJson = serialized;
  extensionEnabled =
    Boolean(normalizedConfig.enabled) && shouldEnableOnCurrentSite(normalizedConfig.options);

  if (!normalizedConfig.enabled || !extensionEnabled) {
    stopMemorySyncLoop();
    dispatchPageEvent("deskpet-extension-remove", {});
    return;
  }

  await ensureInjected();
  dispatchPageEvent("deskpet-extension-config", {
    options: normalizedConfig.options,
    forceRemount,
  });
  await syncMemoryState();
  startMemorySyncLoop();
}

document.addEventListener(`${MEMORY_EVENT_PREFIX}-request`, (event) => {
  const detail = event.detail || {};
  const requestId = detail.requestId;
  const reply = (payload) => {
    dispatchPageEvent(`${MEMORY_EVENT_PREFIX}-response`, {
      requestId,
      ...payload,
    });
  };

  let type = "";
  let payload = {};

  if (detail.type === "save") {
    type = "deskpet-memory-save";
    payload = { input: detail.input || {} };
  } else if (detail.type === "delete") {
    type = "deskpet-memory-delete";
    payload = { scope: detail.scope };
  } else if (detail.type === "snooze") {
    type = "deskpet-memory-snooze";
    payload = { scope: detail.scope, minutes: detail.minutes };
  }

  if (!type) {
    reply({ ok: false, error: "Unknown DeskPet memory action." });
    return;
  }

  void sendMemoryMessage(type, payload)
    .then((state) => reply({ ok: true, state }))
    .catch((error) => reply({ ok: false, error: error.message }));
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "deskpet-memory-read-popup") {
    sendMemoryMessage("deskpet-memory-get-state")
      .then((state) => sendResponse({ ok: true, state }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));

    return true;
  }

  if (message?.type === "deskpet-memory-delete-popup") {
    sendMemoryMessage("deskpet-memory-delete", { scope: message.scope })
      .then((state) => sendResponse({ ok: true, state }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));

    return true;
  }

  if (message?.type !== "deskpet-extension-apply") {
    return false;
  }

  applyConfig(message.config || DEFAULT_CONFIG, true, Boolean(message.forceRemount))
    .then(() => sendResponse({ ok: true }))
    .catch((error) => sendResponse({ ok: false, error: error.message }));

  return true;
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "sync" && changes[CONFIG_KEY]) {
    void applyConfig(changes[CONFIG_KEY].newValue || DEFAULT_CONFIG, true, false);
    return;
  }

  if (areaName === "local" && changes[MEMORY_KEY]) {
    void syncMemoryState();
  }
});

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && extensionEnabled) {
    void syncMemoryState();
  }
});

window.addEventListener("focus", () => {
  if (extensionEnabled) {
    void syncMemoryState();
  }
});

void getCurrentConfig().then((config) => applyConfig(config, true, false));
