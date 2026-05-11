const MEMORY_KEY = "deskpetExtensionMemory";
const CHECK_ALARM = "deskpet-memory-check";
const RECENT_REMINDER_WINDOW_MS = 15 * 60 * 1000;
const NOTIFICATION_ICON =
  "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxMjgiIGhlaWdodD0iMTI4IiB2aWV3Qm94PSIwIDAgMTI4IDEyOCI+PHJlY3Qgd2lkdGg9IjEyOCIgIGhlaWdodD0iMTI4IiByeD0iMzAiIGZpbGw9IiNmZmY0ZWUiLz48ZWxsaXBzZSBjeD0iNjQiIGN5PSI3NiIgcng9IjM4IiByeT0iMzAiIGZpbGw9IiNmZmFiOGQiLz48Y2lyY2xlIGN4PSI0NyIgY3k9IjcwIiByPSI0IiBmaWxsPSIjNDUzMTM3Ii8+PGNpcmNsZSBjeD0iODEiIGN5PSI3MCIgcj0iNCIgZmlsbD0iIzQ1MzEzNyIvPjxwYXRoIGQ9Ik01NyA4NGM0IDQgMTAgNCAxNCAwIiBzdHJva2U9IiM0NTMxMzciIHN0cm9rZS13aWR0aD0iNCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBmaWxsPSJub25lIi8+PHBhdGggZD0iTTQ2IDQ5TDM1IDM1IiBzdHJva2U9IiNmZjk1NzMiIHN0cm9rZS13aWR0aD0iMTIiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik04MiA0OUw5MyAzNSIgc3Ryb2tlPSIjZmY5NTczIiBzdHJva2Utd2lkdGg9IjEyIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48L3N2Zz4=";
const DEFAULT_MEMORY = {
  records: [],
};

function normalizeMemory(memory) {
  if (!memory || !Array.isArray(memory.records)) {
    return { records: [] };
  }

  return {
    records: memory.records
      .filter(Boolean)
      .map((record) => ({
        id: String(record.id || ""),
        scope: record.scope === "site" ? "site" : "page",
        pageUrl: record.pageUrl ? String(record.pageUrl) : undefined,
        siteHost: record.siteHost ? String(record.siteHost) : undefined,
        note: String(record.note || "").slice(0, 180),
        reminderEnabled: Boolean(record.reminderEnabled),
        reminderAt: record.reminderAt ? String(record.reminderAt) : null,
        frequency:
          record.frequency === "daily" || record.frequency === "weekly"
            ? record.frequency
            : "once",
        lastTriggeredAt: record.lastTriggeredAt ? String(record.lastTriggeredAt) : null,
        createdAt: record.createdAt ? String(record.createdAt) : new Date().toISOString(),
        updatedAt: record.updatedAt ? String(record.updatedAt) : new Date().toISOString(),
      })),
  };
}

function getMemory() {
  return new Promise((resolve) => {
    chrome.storage.local.get({ [MEMORY_KEY]: DEFAULT_MEMORY }, (result) => {
      resolve(normalizeMemory(result[MEMORY_KEY]));
    });
  });
}

function setMemory(memory) {
  return new Promise((resolve) => {
    chrome.storage.local.set({ [MEMORY_KEY]: normalizeMemory(memory) }, () => resolve());
  });
}

function buildRecordId(scope, target) {
  return `${scope}:${target}`;
}

function getTargetForScope(scope, context) {
  return scope === "site" ? context.siteHost : context.pageUrl;
}

function trimNote(note) {
  return String(note || "").trim().slice(0, 180);
}

function isValidIso(value) {
  if (!value) {
    return false;
  }

  return Number.isFinite(new Date(value).getTime());
}

function addDays(iso, days) {
  const base = new Date(iso);
  if (!Number.isFinite(base.getTime())) {
    return iso;
  }

  base.setDate(base.getDate() + days);
  return base.toISOString();
}

function normalizeReminderAt(reminderAt, frequency, now) {
  if (!isValidIso(reminderAt)) {
    return null;
  }

  let nextReminderAt = new Date(reminderAt).toISOString();
  if (frequency === "once") {
    return new Date(nextReminderAt).getTime() > now ? nextReminderAt : null;
  }

  const stepDays = frequency === "weekly" ? 7 : 1;
  let attempts = 0;
  while (new Date(nextReminderAt).getTime() <= now && attempts < 64) {
    nextReminderAt = addDays(nextReminderAt, stepDays);
    attempts += 1;
  }

  return nextReminderAt;
}

function buildReminderMessage(record) {
  const note = trimNote(record.note);
  const prefix = record.scope === "page" ? "这页提醒你：" : "这个站点提醒你：";
  return note ? `${prefix}${note}` : `${prefix}你之前在这里留过一条提醒。`;
}

function getRecordReminder(record, now) {
  if (!record) {
    return null;
  }

  const reminderAt = record.reminderAt ? new Date(record.reminderAt).getTime() : null;
  const lastTriggeredAt = record.lastTriggeredAt ? new Date(record.lastTriggeredAt).getTime() : null;
  const isDue =
    record.reminderEnabled &&
    reminderAt !== null &&
    Number.isFinite(reminderAt) &&
    reminderAt <= now &&
    (lastTriggeredAt === null || !Number.isFinite(lastTriggeredAt) || lastTriggeredAt < reminderAt);
  const isRecent =
    lastTriggeredAt !== null &&
    Number.isFinite(lastTriggeredAt) &&
    now - lastTriggeredAt <= RECENT_REMINDER_WINDOW_MS;

  if (!isDue && !isRecent) {
    return null;
  }

  return {
    recordId: record.id,
    scope: record.scope,
    title: record.scope === "page" ? "页面提醒" : "站点提醒",
    message: buildReminderMessage(record),
    triggeredAt: isDue ? record.reminderAt : record.lastTriggeredAt,
    isOverdue: isDue,
  };
}

function buildSyncState(memory, context) {
  const pageRecord =
    memory.records.find((record) => record.scope === "page" && record.pageUrl === context.pageUrl) ||
    null;
  const siteRecord =
    memory.records.find((record) => record.scope === "site" && record.siteHost === context.siteHost) ||
    null;
  const now = Date.now();

  return {
    context,
    pageRecord,
    siteRecord,
    activeReminder: getRecordReminder(pageRecord, now) || getRecordReminder(siteRecord, now),
    lastUpdatedAt: new Date().toISOString(),
  };
}

function upsertRecord(memory, context, input) {
  const scope = input.scope === "site" ? "site" : "page";
  const target = getTargetForScope(scope, context);
  if (!target) {
    throw new Error("Missing page context.");
  }

  const note = trimNote(input.note);
  const reminderEnabled = Boolean(input.reminderEnabled);
  const frequency =
    input.frequency === "daily" || input.frequency === "weekly" ? input.frequency : "once";
  const now = Date.now();
  const reminderAt = reminderEnabled
    ? normalizeReminderAt(input.reminderAt, frequency, now)
    : null;

  if (reminderEnabled && !reminderAt) {
    throw new Error(
      frequency === "once" ? "单次提醒需要晚于现在的时间。" : "提醒时间无效，请重新选择。",
    );
  }

  if (!note && !reminderEnabled) {
    return {
      records: memory.records.filter((record) => record.scope !== scope || getTargetForScope(scope, record) !== target),
    };
  }

  const createdAt = new Date().toISOString();
  const id = buildRecordId(scope, target);
  const existing = memory.records.find((record) => record.id === id);
  const nextRecord = {
    id,
    scope,
    pageUrl: scope === "page" ? target : undefined,
    siteHost: scope === "site" ? target : undefined,
    note,
    reminderEnabled,
    reminderAt,
    frequency,
    lastTriggeredAt: null,
    createdAt: existing?.createdAt || createdAt,
    updatedAt: createdAt,
  };

  return {
    records: [...memory.records.filter((record) => record.id !== id), nextRecord],
  };
}

function upsertRecordDirect(memory, input) {
  const scope = input.scope === "site" ? "site" : "page";
  const target =
    scope === "site" ? String(input.siteHost || "") : String(input.pageUrl || "");

  if (!target) {
    throw new Error("Missing record target.");
  }

  const note = trimNote(input.note);
  const reminderEnabled = Boolean(input.reminderEnabled);
  const frequency =
    input.frequency === "daily" || input.frequency === "weekly" ? input.frequency : "once";
  const now = Date.now();
  const reminderAt = reminderEnabled
    ? normalizeReminderAt(input.reminderAt, frequency, now)
    : null;

  if (reminderEnabled && !reminderAt) {
    throw new Error(
      frequency === "once" ? "Single reminder must be in the future." : "Invalid reminder time.",
    );
  }

  const id = buildRecordId(scope, target);
  if (!note && !reminderEnabled) {
    return {
      records: memory.records.filter((record) => record.id !== id),
    };
  }

  const existing = memory.records.find((record) => record.id === id);
  const createdAt = existing?.createdAt || new Date().toISOString();
  const updatedAt = new Date().toISOString();

  return {
    records: [
      ...memory.records.filter((record) => record.id !== id),
      {
        id,
        scope,
        pageUrl: scope === "page" ? target : undefined,
        siteHost: scope === "site" ? target : undefined,
        note,
        reminderEnabled,
        reminderAt,
        frequency,
        lastTriggeredAt: null,
        createdAt,
        updatedAt,
      },
    ],
  };
}

function deleteRecord(memory, context, scope) {
  const target = getTargetForScope(scope, context);
  return {
    records: memory.records.filter(
      (record) => record.scope !== scope || getTargetForScope(scope, record) !== target,
    ),
  };
}

function snoozeRecord(memory, context, scope, minutes) {
  const target = getTargetForScope(scope, context);
  const id = buildRecordId(scope, target);
  const now = Date.now();
  const nextReminderAt = new Date(now + Math.max(5, minutes || 30) * 60 * 1000).toISOString();

  return {
    records: memory.records.map((record) => {
      if (record.id !== id) {
        return record;
      }

      return {
        ...record,
        reminderEnabled: true,
        reminderAt: nextReminderAt,
        lastTriggeredAt: null,
        updatedAt: new Date().toISOString(),
      };
    }),
  };
}

function shouldTrigger(record, now) {
  if (!record.reminderEnabled || !record.reminderAt) {
    return false;
  }

  const reminderTime = new Date(record.reminderAt).getTime();
  if (!Number.isFinite(reminderTime) || reminderTime > now) {
    return false;
  }

  if (!record.lastTriggeredAt) {
    return true;
  }

  const lastTriggered = new Date(record.lastTriggeredAt).getTime();
  return !Number.isFinite(lastTriggered) || lastTriggered < reminderTime;
}

function advanceReminder(record, now) {
  if (record.frequency === "daily" || record.frequency === "weekly") {
    const stepDays = record.frequency === "daily" ? 1 : 7;
    let nextReminderAt = record.reminderAt;
    let attempts = 0;

    while (nextReminderAt && new Date(nextReminderAt).getTime() <= now && attempts < 32) {
      nextReminderAt = addDays(nextReminderAt, stepDays);
      attempts += 1;
    }

    return {
      ...record,
      reminderAt: nextReminderAt,
    };
  }

  return {
    ...record,
    reminderEnabled: false,
    reminderAt: null,
  };
}

async function notifyTriggeredReminders() {
  if (!chrome.notifications) {
    return;
  }

  const memory = await getMemory();
  const now = Date.now();
  let changed = false;
  const nextRecords = memory.records.map((record) => {
    if (!shouldTrigger(record, now)) {
      return record;
    }

    changed = true;
    const triggeredAt = new Date(now).toISOString();
    chrome.notifications.create(`deskpet:${record.id}:${now}`, {
      type: "basic",
      iconUrl: NOTIFICATION_ICON,
      title: record.scope === "page" ? "团子页面提醒" : "团子站点提醒",
      message: buildReminderMessage(record),
    });

    return advanceReminder({
      ...record,
      lastTriggeredAt: triggeredAt,
      updatedAt: triggeredAt,
    }, now);
  });

  if (changed) {
    await setMemory({ records: nextRecords });
  }
}

function ensureAlarm() {
  chrome.alarms.create(CHECK_ALARM, {
    periodInMinutes: 1,
  });
}

function exportMemoryPayload(memory) {
  return {
    exportedAt: new Date().toISOString(),
    version: 1,
    memory: normalizeMemory(memory),
  };
}

function listMemoryRecords(memory) {
  return normalizeMemory(memory).records
    .slice()
    .sort((a, b) => {
      const timeA = new Date(a.updatedAt || a.createdAt || 0).getTime();
      const timeB = new Date(b.updatedAt || b.createdAt || 0).getTime();
      return timeB - timeA;
    });
}

function deleteRecordById(memory, id) {
  return {
    records: memory.records.filter((record) => record.id !== id),
  };
}

function importMemoryPayload(payload) {
  if (!payload || typeof payload !== "object") {
    throw new Error("导入内容不是有效对象。");
  }

  const candidate =
    payload && typeof payload === "object" && "memory" in payload ? payload.memory : payload;
  return normalizeMemory(candidate);
}

chrome.runtime.onInstalled.addListener(() => {
  ensureAlarm();
});

chrome.runtime.onStartup.addListener(() => {
  ensureAlarm();
});

ensureAlarm();

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name !== CHECK_ALARM) {
    return;
  }

  void notifyTriggeredReminders();
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "deskpet-memory-export") {
    void getMemory().then((memory) => {
      sendResponse({ ok: true, payload: exportMemoryPayload(memory) });
    });
    return true;
  }

  if (message?.type === "deskpet-memory-import") {
    void (async () => {
      try {
        const nextMemory = importMemoryPayload(message.payload);
        await setMemory(nextMemory);
        sendResponse({ ok: true, count: nextMemory.records.length });
      } catch (error) {
        sendResponse({
          ok: false,
          error: error instanceof Error ? error.message : "导入记忆失败。",
        });
      }
    })();
    return true;
  }

  if (message?.type === "deskpet-memory-list-all") {
    void getMemory().then((memory) => {
      sendResponse({ ok: true, records: listMemoryRecords(memory) });
    });
    return true;
  }

  if (message?.type === "deskpet-memory-delete-id") {
    void (async () => {
      const memory = await getMemory();
      const nextMemory = deleteRecordById(memory, String(message.id || ""));
      await setMemory(nextMemory);
      sendResponse({ ok: true, records: listMemoryRecords(nextMemory) });
    })();
    return true;
  }

  if (message?.type === "deskpet-memory-save-record") {
    void (async () => {
      try {
        const memory = await getMemory();
        const nextMemory = upsertRecordDirect(memory, message.input || {});
        await setMemory(nextMemory);
        sendResponse({ ok: true, records: listMemoryRecords(nextMemory) });
      } catch (error) {
        sendResponse({
          ok: false,
          error: error instanceof Error ? error.message : "Save record failed.",
        });
      }
    })();
    return true;
  }

  if (message?.type === "deskpet-memory-clear-all") {
    void setMemory({ records: [] }).then(() => {
      sendResponse({ ok: true });
    });
    return true;
  }

  if (!message?.type?.startsWith("deskpet-memory-")) {
    return false;
  }

  void (async () => {
    try {
      const context = {
        pageUrl: String(message.pageUrl || ""),
        siteHost: String(message.siteHost || ""),
      };

      if (message.type === "deskpet-memory-get-state") {
        const memory = await getMemory();
        sendResponse({ ok: true, state: buildSyncState(memory, context) });
        return;
      }

      const memory = await getMemory();
      let nextMemory = memory;

      if (message.type === "deskpet-memory-save") {
        nextMemory = upsertRecord(memory, context, message.input || {});
      } else if (message.type === "deskpet-memory-delete") {
        nextMemory = deleteRecord(memory, context, message.scope === "site" ? "site" : "page");
      } else if (message.type === "deskpet-memory-snooze") {
        nextMemory = snoozeRecord(
          memory,
          context,
          message.scope === "site" ? "site" : "page",
          Number(message.minutes) || 30,
        );
      }

      await setMemory(nextMemory);
      sendResponse({ ok: true, state: buildSyncState(nextMemory, context) });
    } catch (error) {
      sendResponse({
        ok: false,
        error: error instanceof Error ? error.message : "DeskPet memory worker failed.",
      });
    }
  })();

  return true;
});
