import { useEffect, useMemo, useRef, useState } from "react";
import type { DeskPetSize } from "./deskPetTypes";
import type {
  DeskPetMemoryRecord,
  DeskPetMemorySaveInput,
  DeskPetMemoryScope,
  DeskPetMemorySyncState,
  DeskPetReminderFrequency,
} from "./deskPetExtensionBridge";

interface DeskPetMemoryPanelProps {
  size: DeskPetSize;
  memoryState: DeskPetMemorySyncState;
  busy: boolean;
  onSave: (input: DeskPetMemorySaveInput) => Promise<void>;
  onDelete: (scope: DeskPetMemoryScope) => Promise<void>;
  onSnooze: (scope: DeskPetMemoryScope, minutes?: number) => Promise<void>;
}

const HOUR_OPTIONS = ["00", "04", "08", "12", "16", "20"];
const MINUTE_OPTIONS = Array.from({ length: 12 }, (_, index) => String(index * 5).padStart(2, "0"));

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function formatDateInputValue(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function roundDownHourToPreset(hour: number) {
  return HOUR_OPTIONS.reduce((current, option) => {
    const numeric = Number(option);
    return numeric <= hour ? numeric : current;
  }, 0);
}

function roundDownMinuteToPreset(minute: number) {
  return Math.floor(minute / 5) * 5;
}

function splitReminderFields(value: string | null) {
  const now = new Date();
  if (!value) {
    return {
      date: formatDateInputValue(now),
      hour: "08",
      minutePreset: "00",
      actualHour: 8,
      actualMinute: 0,
    };
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return {
      date: formatDateInputValue(now),
      hour: "08",
      minutePreset: "00",
      actualHour: 8,
      actualMinute: 0,
    };
  }

  const actualHour = date.getHours();
  const actualMinute = date.getMinutes();

  return {
    date: formatDateInputValue(date),
    hour: pad(roundDownHourToPreset(actualHour)),
    minutePreset: pad(roundDownMinuteToPreset(actualMinute)),
    actualHour,
    actualMinute,
  };
}

function buildLocalReminderIso(dateValue: string, actualHour: number, actualMinute: number) {
  if (!dateValue) {
    return null;
  }

  const [year, month, day] = dateValue.split("-").map(Number);
  if (
    !Number.isFinite(year) ||
    !Number.isFinite(month) ||
    !Number.isFinite(day) ||
    !Number.isFinite(actualHour) ||
    !Number.isFinite(actualMinute)
  ) {
    return null;
  }

  const date = new Date(year, month - 1, day, actualHour, actualMinute, 0, 0);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date.toISOString();
}

function trimNote(value: string) {
  return value.trim().slice(0, 180);
}

function formatReminderSummary(record: DeskPetMemoryRecord | null) {
  if (!record) {
    return "还没记东西";
  }

  if (!record.reminderEnabled || !record.reminderAt) {
    return record.note ? "已记录，无提醒" : "只有提醒设置";
  }

  const date = new Date(record.reminderAt);
  const label = Number.isNaN(date.getTime())
    ? "提醒时间异常"
    : date.toLocaleString("zh-CN", {
        month: "numeric",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });

  const frequencyLabel =
    record.frequency === "daily" ? "每天" : record.frequency === "weekly" ? "每周" : "单次";

  return `${frequencyLabel} · ${label}`;
}

function addMinutes(base: Date, minutes: number) {
  return new Date(base.getTime() + minutes * 60_000);
}

function normalizePreviewTime(reminderIso: string | null, frequency: DeskPetReminderFrequency) {
  if (!reminderIso) {
    return null;
  }

  const now = Date.now();
  let next = new Date(reminderIso);
  if (Number.isNaN(next.getTime())) {
    return null;
  }

  if (frequency === "once") {
    return next.getTime() > now ? next : null;
  }

  const stepDays = frequency === "weekly" ? 7 : 1;
  let attempts = 0;
  while (next.getTime() <= now && attempts < 64) {
    next.setDate(next.getDate() + stepDays);
    attempts += 1;
  }

  return next;
}

function formatPreviewText(
  reminderIso: string | null,
  frequency: DeskPetReminderFrequency,
  reminderEnabled: boolean,
) {
  if (!reminderEnabled) {
    return "提醒关闭中。";
  }

  const previewTime = normalizePreviewTime(reminderIso, frequency);
  if (!previewTime) {
    return frequency === "once" ? "单次提醒必须晚于当前时间。" : "请先选一个有效时间。";
  }

  const frequencyLabel =
    frequency === "daily" ? "每天" : frequency === "weekly" ? "每周" : "单次";
  const exact = previewTime.toLocaleString("zh-CN", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  if (frequency === "once") {
    return `将于 ${exact} 提醒一次。`;
  }

  return `${frequencyLabel}提醒从 ${exact} 开始生效。`;
}

export function DeskPetMemoryPanel({
  size,
  memoryState,
  busy,
  onSave,
  onDelete,
  onSnooze,
}: DeskPetMemoryPanelProps) {
  const [scope, setScope] = useState<DeskPetMemoryScope>("page");
  const [note, setNote] = useState("");
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderDate, setReminderDate] = useState(formatDateInputValue(new Date()));
  const [selectedHourPreset, setSelectedHourPreset] = useState("08");
  const [selectedMinutePreset, setSelectedMinutePreset] = useState("00");
  const [actualHour, setActualHour] = useState(8);
  const [actualMinute, setActualMinute] = useState(0);
  const [frequency, setFrequency] = useState<DeskPetReminderFrequency>("once");
  const lastLoadedKeyRef = useRef<string>("");

  const activeRecord = scope === "page" ? memoryState.pageRecord : memoryState.siteRecord;
  const inactiveRecord = scope === "page" ? memoryState.siteRecord : memoryState.pageRecord;
  const scopeTitle = scope === "page" ? "当前页面" : "当前站点";
  const scopeHint =
    scope === "page"
      ? memoryState.context.pageUrl
      : memoryState.context.siteHost || memoryState.context.pageUrl;
  const activeRecordKey = `${scope}:${activeRecord?.id ?? "new"}:${activeRecord?.updatedAt ?? "draft"}`;

  useEffect(() => {
    if (lastLoadedKeyRef.current === activeRecordKey) {
      return;
    }

    const fields = splitReminderFields(activeRecord?.reminderAt ?? null);
    setNote(activeRecord?.note ?? "");
    setReminderEnabled(Boolean(activeRecord?.reminderEnabled));
    setReminderDate(fields.date);
    setSelectedHourPreset(fields.hour);
    setSelectedMinutePreset(fields.minutePreset);
    setActualHour(fields.actualHour);
    setActualMinute(fields.actualMinute);
    setFrequency(activeRecord?.frequency ?? "once");
    lastLoadedKeyRef.current = activeRecordKey;
  }, [activeRecord, activeRecordKey, scope]);

  const statusSummary = useMemo(() => {
    const pageSummary = formatReminderSummary(memoryState.pageRecord);
    const siteSummary = formatReminderSummary(memoryState.siteRecord);

    return {
      page: pageSummary,
      site: siteSummary,
    };
  }, [memoryState.pageRecord, memoryState.siteRecord]);

  const selectedReminderIso = reminderEnabled
    ? buildLocalReminderIso(reminderDate, actualHour, actualMinute)
    : null;
  const previewTime = normalizePreviewTime(selectedReminderIso, frequency);
  const canSave = note.trim().length > 0 || reminderEnabled;
  const hasActiveReminder = Boolean(activeRecord?.reminderEnabled) && Boolean(activeRecord?.reminderAt);

  const applyQuickReminder = (nextDate: Date) => {
    setReminderEnabled(true);
    setReminderDate(formatDateInputValue(nextDate));
    setSelectedHourPreset(pad(roundDownHourToPreset(nextDate.getHours())));
    setSelectedMinutePreset(pad(roundDownMinuteToPreset(nextDate.getMinutes())));
    setActualHour(nextDate.getHours());
    setActualMinute(nextDate.getMinutes());
  };

  const adjustActualHour = (delta: number) => {
    setActualHour((current) => (current + delta + 24) % 24);
  };

  const adjustActualMinute = (delta: number) => {
    setActualMinute((current) => (current + delta + 60) % 60);
  };

  return (
    <div className={`desk-pet__memory ${size === "compact" ? "desk-pet__memory--compact" : ""}`}>
      <div className="desk-pet__memory-summary">
        <button
          type="button"
          className={`desk-pet__memory-tab ${scope === "page" ? "is-active" : ""}`}
          onClick={() => setScope("page")}
        >
          <span>页面</span>
          <small>{statusSummary.page}</small>
        </button>
        <button
          type="button"
          className={`desk-pet__memory-tab ${scope === "site" ? "is-active" : ""}`}
          onClick={() => setScope("site")}
        >
          <span>站点</span>
          <small>{statusSummary.site}</small>
        </button>
      </div>

      <div className="desk-pet__memory-card">
        <div className="desk-pet__memory-header">
          <div>
            <strong>{scopeTitle}</strong>
            <span>{scopeHint}</span>
          </div>
          {activeRecord ? <em>{activeRecord.updatedAt ? "已保存" : "未保存"}</em> : <em>新记录</em>}
        </div>

        <label className="desk-pet__memory-field">
          <span>备注</span>
          <textarea
            value={note}
            maxLength={180}
            onChange={(event) => {
              setNote(trimNote(event.target.value));
            }}
            placeholder={scope === "page" ? "这页想记住什么？" : "这个站点整体要提醒什么？"}
          />
        </label>

        <label className="desk-pet__memory-toggle">
          <input
            type="checkbox"
            checked={reminderEnabled}
            onChange={(event) => setReminderEnabled(event.target.checked)}
          />
          <span>给这条记忆加提醒</span>
        </label>

        {reminderEnabled ? (
          <>
            <div className="desk-pet__memory-reminder-grid">
              <label className="desk-pet__memory-field">
                <span>日期</span>
                <input
                  type="date"
                  value={reminderDate}
                  onChange={(event) => setReminderDate(event.target.value)}
                />
              </label>

              <div className="desk-pet__memory-field">
                <span>时间</span>
                <div className="desk-pet__memory-time-row">
                  <div className="desk-pet__memory-stepper">
                    <span>小时</span>
                    <div className="desk-pet__memory-picker-row">
                      <select
                        value={selectedHourPreset}
                        onChange={(event) => {
                          const nextValue = event.target.value;
                          setSelectedHourPreset(nextValue);
                          setActualHour(Number(nextValue));
                        }}
                      >
                        {HOUR_OPTIONS.map((hour) => (
                          <option key={hour} value={hour}>
                            {hour} 时
                          </option>
                        ))}
                      </select>
                      <div className="desk-pet__memory-fine-inline">
                        <button
                          type="button"
                          className="desk-pet__memory-fine-button"
                          onClick={(event) => {
                            event.preventDefault();
                            event.stopPropagation();
                            adjustActualHour(-1);
                          }}
                          aria-label="小时微调减一"
                        >
                          -1h
                        </button>
                        <button
                          type="button"
                          className="desk-pet__memory-fine-button"
                          onClick={(event) => {
                            event.preventDefault();
                            event.stopPropagation();
                            adjustActualHour(1);
                          }}
                          aria-label="小时微调加一"
                        >
                          +1h
                        </button>
                      </div>
                    </div>
                  </div>
                  <div className="desk-pet__memory-stepper">
                    <span>分钟</span>
                    <div className="desk-pet__memory-picker-row">
                      <select
                        value={selectedMinutePreset}
                        onChange={(event) => {
                          const nextValue = event.target.value;
                          setSelectedMinutePreset(nextValue);
                          setActualMinute(Number(nextValue));
                        }}
                      >
                        {MINUTE_OPTIONS.map((minute) => (
                          <option key={minute} value={minute}>
                            {minute} 分
                          </option>
                        ))}
                      </select>
                      <div className="desk-pet__memory-fine-inline">
                        <button
                          type="button"
                          className="desk-pet__memory-fine-button"
                          onClick={(event) => {
                            event.preventDefault();
                            event.stopPropagation();
                            adjustActualMinute(-1);
                          }}
                          aria-label="分钟微调减一"
                        >
                          -1m
                        </button>
                        <button
                          type="button"
                          className="desk-pet__memory-fine-button"
                          onClick={(event) => {
                            event.preventDefault();
                            event.stopPropagation();
                            adjustActualMinute(1);
                          }}
                          aria-label="分钟微调加一"
                        >
                          +1m
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="desk-pet__memory-note">
                  当前精确时间：{pad(actualHour)}:{pad(actualMinute)}
                </div>
              </div>
            </div>

            <div className="desk-pet__memory-quick-actions">
              <button
                type="button"
                className="desk-pet__memory-chip"
                onClick={() => applyQuickReminder(addMinutes(new Date(), 10))}
              >
                10分钟后
              </button>
              <button
                type="button"
                className="desk-pet__memory-chip"
                onClick={() => applyQuickReminder(addMinutes(new Date(), 30))}
              >
                30分钟后
              </button>
              <button
                type="button"
                className="desk-pet__memory-chip"
                onClick={() => {
                  const next = new Date();
                  next.setHours(21, 0, 0, 0);
                  applyQuickReminder(next);
                }}
              >
                今晚 21:00
              </button>
              <button
                type="button"
                className="desk-pet__memory-chip"
                onClick={() => {
                  const next = new Date();
                  next.setDate(next.getDate() + 1);
                  next.setHours(9, 0, 0, 0);
                  applyQuickReminder(next);
                }}
              >
                明早 09:00
              </button>
            </div>
          </>
        ) : null}

        {reminderEnabled ? (
          <div className="desk-pet__memory-note">
            {formatPreviewText(selectedReminderIso, frequency, reminderEnabled)}
          </div>
        ) : null}

        {inactiveRecord ? (
          <div className="desk-pet__memory-peek">
            另一层也有记录：
            <strong>{scope === "page" ? "站点" : "页面"}</strong>
            <span>{trimNote(inactiveRecord.note) || "只有提醒设置"}</span>
          </div>
        ) : null}

        <div className="desk-pet__memory-actions">
          <button
            type="button"
            className="desk-pet__memory-button is-primary"
            disabled={busy || !canSave || (reminderEnabled && previewTime === null)}
            onClick={() => {
              lastLoadedKeyRef.current = "";
              void onSave({
                scope,
                note: trimNote(note),
                reminderEnabled,
                reminderAt: reminderEnabled ? selectedReminderIso : null,
                frequency,
              });
            }}
          >
            {busy ? "保存中..." : "保存记忆"}
          </button>
          <button
            type="button"
            className="desk-pet__memory-button"
            disabled={busy || !activeRecord}
            onClick={() => void onDelete(scope)}
          >
            删除
          </button>
          <button
            type="button"
            className="desk-pet__memory-button"
            disabled={busy || !hasActiveReminder}
            onClick={() => void onSnooze(scope, 30)}
          >
            稍后30分
          </button>
        </div>
      </div>
    </div>
  );
}
