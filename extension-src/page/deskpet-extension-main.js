(function () {
  var STATE_KEY = "__deskPetExtensionState__";
  var DEFAULT_OPTIONS = {
    name: "小团",
    size: "compact",
    theme: "mint",
    muted: false,
    initialBubble: "安静陪你把事情做完。",
    zIndex: 2147483647,
  };

  function getState() {
    if (!window[STATE_KEY]) {
      window[STATE_KEY] = {
        mountedPet: null,
        currentOptions: Object.assign({}, DEFAULT_OPTIONS),
      };
    }

    return window[STATE_KEY];
  }

  function buildOptions(nextOptions) {
    var merged = Object.assign({}, DEFAULT_OPTIONS, getState().currentOptions, nextOptions);

    if (!merged.storageKey) {
      merged.storageKey = "deskpet-extension-position:" + window.location.host;
    }

    return merged;
  }

  function remove() {
    var state = getState();

    if (state.mountedPet && typeof state.mountedPet.unmount === "function") {
      state.mountedPet.unmount();
    }

    state.mountedPet = null;
  }

  function mount(nextOptions, forceRemount) {
    if (!window.DeskPet || typeof window.DeskPet.mountDeskPet !== "function") {
      return null;
    }

    var state = getState();
    state.currentOptions = buildOptions(nextOptions);

    if (forceRemount) {
      remove();
    }

    if (state.mountedPet && typeof state.mountedPet.update === "function") {
      state.mountedPet.update(state.currentOptions);
      return state.mountedPet;
    }

    state.mountedPet = window.DeskPet.mountDeskPet(state.currentOptions);
    return state.mountedPet;
  }

  document.addEventListener("deskpet-extension-config", function (event) {
    var detail = event.detail || {};
    mount(detail.options || {}, Boolean(detail.forceRemount));
  });

  document.addEventListener("deskpet-extension-remove", function () {
    remove();
  });

  window.DeskPetExtension = {
    mount: function (nextOptions) {
      return mount(nextOptions, false);
    },
    remount: function (nextOptions) {
      return mount(nextOptions, true);
    },
    remove: remove,
    getOptions: function () {
      return buildOptions();
    },
  };
})();
