(function () {
  var LOADER_STATE_KEY = "__deskPetBrowserLoaderState__";
  var DEFAULT_OPTIONS = {
    name: "小团",
    size: "compact",
    theme: "mint",
    initialBubble: "拖一拖我，继续陪你逛网页。",
    storageKey: "deskpet-browser-position:" + window.location.host,
    zIndex: 2147483647,
  };

  if (window.DeskPetBrowser && typeof window.DeskPetBrowser.mount === "function") {
    void window.DeskPetBrowser.mount();
    return;
  }

  function getLoaderScript() {
    if (document.currentScript instanceof HTMLScriptElement) {
      return document.currentScript;
    }

    var scripts = document.querySelectorAll("script[src]");
    for (var index = scripts.length - 1; index >= 0; index -= 1) {
      var script = scripts[index];
      if (script.src.indexOf("browser-loader.js") >= 0) {
        return script;
      }
    }

    return null;
  }

  function createUrl(path, baseHref) {
    return new URL(path, baseHref).href;
  }

  function ensureCss(href) {
    var existing = document.querySelector('link[data-deskpet-browser-style="true"]');
    if (existing) {
      return;
    }

    var link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.dataset.deskpetBrowserStyle = "true";
    document.head.appendChild(link);
  }

  function loadScript(src, test) {
    if (test()) {
      return Promise.resolve();
    }

    return new Promise(function (resolve, reject) {
      var existing = document.querySelector('script[data-deskpet-browser-src="' + src + '"]');
      if (existing) {
        existing.addEventListener("load", function () {
          resolve();
        });
        existing.addEventListener("error", function () {
          reject(new Error("Failed to load " + src));
        });
        return;
      }

      var script = document.createElement("script");
      script.src = src;
      script.async = true;
      script.dataset.deskpetBrowserSrc = src;
      script.onload = function () {
        resolve();
      };
      script.onerror = function () {
        reject(new Error("Failed to load " + src));
      };
      document.head.appendChild(script);
    });
  }

  var loaderScript = getLoaderScript();
  var loaderHref = loaderScript && loaderScript.src
    ? loaderScript.src
    : "http://localhost:3000/examples/browser-loader.js";
  var rootHref = createUrl("../", loaderHref);
  var reactHref = createUrl("node_modules/react/umd/react.production.min.js", rootHref);
  var reactDomHref = createUrl("node_modules/react-dom/umd/react-dom.production.min.js", rootHref);
  var styleHref = createUrl("dist-lib/style.css", rootHref);
  var bundleHref = createUrl("dist-lib/deskpet.global.js", rootHref);

  function getState() {
    var state = window[LOADER_STATE_KEY];
    if (state) {
      return state;
    }

    state = {
      mountedPet: null,
      loadingPromise: null,
    };
    window[LOADER_STATE_KEY] = state;
    return state;
  }

  function ensureProcessEnv() {
    if (!window.process) {
      window.process = { env: { NODE_ENV: "production" } };
      return;
    }

    if (!window.process.env) {
      window.process.env = { NODE_ENV: "production" };
      return;
    }

    if (!window.process.env.NODE_ENV) {
      window.process.env.NODE_ENV = "production";
    }
  }

  function ensureDeskPet() {
    var state = getState();
    if (state.loadingPromise) {
      return state.loadingPromise;
    }

    state.loadingPromise = (async function () {
      ensureCss(styleHref);
      ensureProcessEnv();
      await loadScript(reactHref, function () {
        return typeof window.React !== "undefined";
      });
      await loadScript(reactDomHref, function () {
        return typeof window.ReactDOM !== "undefined" && typeof window.ReactDOM.createRoot === "function";
      });
      await loadScript(bundleHref, function () {
        return typeof window.DeskPet !== "undefined" && typeof window.DeskPet.mountDeskPet === "function";
      });
    })();

    return state.loadingPromise;
  }

  function configure(nextOptions) {
    var merged = Object.assign({}, window.__DESKPET_BROWSER_OPTIONS__, nextOptions);
    window.__DESKPET_BROWSER_OPTIONS__ = merged;

    var state = getState();
    if (state.mountedPet && typeof state.mountedPet.update === "function") {
      state.mountedPet.update(Object.assign({}, DEFAULT_OPTIONS, merged));
    }

    return merged;
  }

  async function mount(options) {
    await ensureDeskPet();

    var state = getState();
    if (options && typeof options === "object") {
      configure(options);
    }

    var nextOptions = Object.assign({}, DEFAULT_OPTIONS, window.__DESKPET_BROWSER_OPTIONS__);

    if (state.mountedPet && typeof state.mountedPet.update === "function") {
      state.mountedPet.update(nextOptions);
      return state.mountedPet;
    }

    if (state.mountedPet && typeof state.mountedPet.unmount === "function") {
      state.mountedPet.unmount();
    }

    state.mountedPet = window.DeskPet.mountDeskPet(nextOptions);
    return state.mountedPet;
  }

  function remove() {
    var state = getState();

    if (state.mountedPet && typeof state.mountedPet.unmount === "function") {
      state.mountedPet.unmount();
    }

    state.mountedPet = null;
  }

  async function toggle(options) {
    var state = getState();

    if (state.mountedPet) {
      remove();
      return null;
    }

    return mount(options);
  }

  window.DeskPetBrowser = {
    configure: configure,
    mount: mount,
    remove: remove,
    toggle: toggle,
    urls: {
      loader: loaderHref,
      react: reactHref,
      reactDom: reactDomHref,
      style: styleHref,
      bundle: bundleHref,
    },
  };

  void mount();
})();
