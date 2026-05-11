export type DeskPetMemoryScope = "page" | "site";

export type DeskPetReminderFrequency = "once" | "daily" | "weekly";

export interface DeskPetMemoryRecord {
  id: string;
  scope: DeskPetMemoryScope;
  pageUrl?: string;
  siteHost?: string;
  note: string;
  reminderEnabled: boolean;
  reminderAt: string | null;
  frequency: DeskPetReminderFrequency;
  lastTriggeredAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DeskPetMemoryContext {
  pageUrl: string;
  siteHost: string;
}

export interface DeskPetMemoryReminder {
  recordId: string;
  scope: DeskPetMemoryScope;
  title: string;
  message: string;
  triggeredAt: string;
  isOverdue: boolean;
}

export interface DeskPetMemorySyncState {
  context: DeskPetMemoryContext;
  pageRecord: DeskPetMemoryRecord | null;
  siteRecord: DeskPetMemoryRecord | null;
  activeReminder: DeskPetMemoryReminder | null;
  lastUpdatedAt: string;
}

export interface DeskPetMemorySaveInput {
  scope: DeskPetMemoryScope;
  note: string;
  reminderEnabled: boolean;
  reminderAt: string | null;
  frequency: DeskPetReminderFrequency;
}

export interface DeskPetExtensionBridge {
  getState: () => DeskPetMemorySyncState | null;
  subscribe: (listener: (state: DeskPetMemorySyncState | null) => void) => () => void;
  saveRecord: (input: DeskPetMemorySaveInput) => Promise<DeskPetMemorySyncState>;
  deleteRecord: (scope: DeskPetMemoryScope) => Promise<DeskPetMemorySyncState>;
  snoozeRecord: (scope: DeskPetMemoryScope, minutes?: number) => Promise<DeskPetMemorySyncState>;
}

declare global {
  interface Window {
    __DESKPET_EXTENSION_BRIDGE__?: DeskPetExtensionBridge;
  }
}

export function getDeskPetExtensionBridge() {
  if (typeof window === "undefined") {
    return null;
  }

  return window.__DESKPET_EXTENSION_BRIDGE__ ?? null;
}
