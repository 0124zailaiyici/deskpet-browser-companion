const CONFIG_KEY = "deskpetExtensionConfig";
const DEFAULT_OPTIONS = {
  enabled: true,
  options: {
    name: "小团",
    size: "compact",
    theme: "mint",
    muted: false,
    initialBubble: "安静陪你把事情做完。",
  },
};

const injectedLinkIds = new Set();
const injectedScriptIds = new Set();
let lastAppliedConfigJson = "";

function runtimeUrl(path) {
  return chrome.runtime.getURL(path);
}

function getCurrentConfig() {
  return new Promise((resolve) => {
    chrome.storage.sync.get({ [CONFIG_KEY]: DEFAULT_OPTIONS }, (result) => {
      resolve(result[CONFIG_KEY] || DEFAULT_OPTIONS);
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
    script.onerror = () => {
      reject(new Error(`Failed to load ${src}`));
    };
    (document.head || document.documentElement).appendChild(script);
  });
}

function dispatchPageEvent(name, detail) {
  document.dispatchEvent(
    new CustomEvent(name, {
      detail,
    }),
  );
}

async function ensureInjected() {
  injectStyle(runtimeUrl("style.css"), "deskpet-extension-style");

  await injectScript(runtimeUrl("react.production.min.js"), "deskpet-react");
  await injectScript(runtimeUrl("react-dom.production.min.js"), "deskpet-react-dom");
  await injectScript(runtimeUrl("deskpet.global.js"), "deskpet-bundle");
  await injectScript(runtimeUrl("page/deskpet-extension-main.js"), "deskpet-extension-main");
}

async function applyConfig(config, force = false, forceRemount = false) {
  const serialized = JSON.stringify(config || DEFAULT_OPTIONS);
  if (!force && !forceRemount && serialized === lastAppliedConfigJson) {
    return;
  }

  lastAppliedConfigJson = serialized;

  if (!config?.enabled) {
    dispatchPageEvent("deskpet-extension-remove", {});
    return;
  }

  await ensureInjected();
  dispatchPageEvent("deskpet-extension-config", {
    options: config.options || DEFAULT_OPTIONS.options,
    forceRemount,
  });
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== "deskpet-extension-apply") {
    return false;
  }

  applyConfig(message.config || DEFAULT_OPTIONS, true, Boolean(message.forceRemount))
    .then(() => sendResponse({ ok: true }))
    .catch((error) => sendResponse({ ok: false, error: error.message }));

  return true;
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "sync" || !changes[CONFIG_KEY]) {
    return;
  }

  void applyConfig(changes[CONFIG_KEY].newValue || DEFAULT_OPTIONS, true, false);
});

void getCurrentConfig().then((config) => applyConfig(config, true, false));
