// ==UserScript==
// @name         DeskPet Browser Companion
// @namespace    https://deskpet.local/
// @version      0.1.0
// @description  Inject the DeskPet widget into everyday websites.
// @author       DeskPet
// @match        *://*/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(function () {
  "use strict";

  var loaderUrl = "http://localhost:3000/examples/browser-loader.js";
  var defaultOptions = {
    name: "小团",
    size: "compact",
    theme: "mint",
    muted: true,
    initialBubble: "安静陪你把事情做完。",
  };

  function mountExisting() {
    if (!window.DeskPetBrowser || typeof window.DeskPetBrowser.mount !== "function") {
      return false;
    }

    window.__DESKPET_BROWSER_OPTIONS__ = Object.assign(
      {},
      window.__DESKPET_BROWSER_OPTIONS__,
      defaultOptions,
    );
    void window.DeskPetBrowser.mount(defaultOptions);
    return true;
  }

  if (mountExisting()) {
    return;
  }

  window.__DESKPET_BROWSER_OPTIONS__ = Object.assign(
    {},
    window.__DESKPET_BROWSER_OPTIONS__,
    defaultOptions,
  );

  var script = document.createElement("script");
  script.src = loaderUrl;
  script.async = true;
  document.head.appendChild(script);
})();
