(function () {
  var STATE_KEY = "__deskPetExtensionMemoryBridge__";
  var EVENT_PREFIX = "deskpet-extension-memory";

  function getState() {
    if (!window[STATE_KEY]) {
      window[STATE_KEY] = {
        current: null,
        listeners: [],
      };
    }

    return window[STATE_KEY];
  }

  function emit(nextState) {
    var state = getState();
    state.current = nextState || null;
    state.listeners.forEach(function (listener) {
      listener(state.current);
    });
  }

  function sendRequest(type, detail) {
    return new Promise(function (resolve, reject) {
      var requestId = EVENT_PREFIX + "-req-" + Math.random().toString(36).slice(2);
      var responseType = EVENT_PREFIX + "-response";

      function handleResponse(event) {
        var payload = event.detail || {};
        if (payload.requestId !== requestId) {
          return;
        }

        document.removeEventListener(responseType, handleResponse);
        if (!payload.ok) {
          reject(new Error(payload.error || "DeskPet memory bridge failed."));
          return;
        }

        resolve(payload.state || null);
      }

      document.addEventListener(responseType, handleResponse);
      document.dispatchEvent(
        new CustomEvent(EVENT_PREFIX + "-request", {
          detail: Object.assign({ requestId: requestId, type: type }, detail || {}),
        }),
      );
    });
  }

  document.addEventListener(EVENT_PREFIX + "-sync", function (event) {
    emit((event.detail || {}).state || null);
  });

  window.__DESKPET_EXTENSION_BRIDGE__ = {
    getState: function () {
      return getState().current;
    },
    subscribe: function (listener) {
      var state = getState();
      state.listeners.push(listener);
      return function () {
        state.listeners = state.listeners.filter(function (item) {
          return item !== listener;
        });
      };
    },
    saveRecord: function (input) {
      return sendRequest("save", { input: input }).then(function (nextState) {
        emit(nextState);
        return nextState;
      });
    },
    deleteRecord: function (scope) {
      return sendRequest("delete", { scope: scope }).then(function (nextState) {
        emit(nextState);
        return nextState;
      });
    },
    snoozeRecord: function (scope, minutes) {
      return sendRequest("snooze", { scope: scope, minutes: minutes }).then(function (nextState) {
        emit(nextState);
        return nextState;
      });
    },
  };
})();
