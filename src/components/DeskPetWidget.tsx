import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import "./DeskPetWidget.css";
import { DeskPetMemoryPanel } from "./DeskPetMemoryPanel";
import { DeskPetSprite } from "./DeskPetSprite";
import {
  ANIMATION_LABELS,
  BUBBLE_DURATION_MS,
  BUBBLE_POOLS,
  DEFAULT_OFFSET,
  FOOD_OPTIONS,
  MOOD_DECAY_MS,
  PET_NAME,
  PET_STAGE_LABELS,
  SLEEPY_AFTER_MS,
} from "./deskPetData";
import {
  getDeskPetExtensionBridge,
  type DeskPetMemorySaveInput,
  type DeskPetMemoryScope,
  type DeskPetMemorySyncState,
} from "./deskPetExtensionBridge";
import type {
  DeskPetWidgetProps,
  FoodType,
  PetIdleCue,
  PetAnimation,
  PetGrowth,
  PetMood,
  PetStage,
} from "./deskPetTypes";

type BubbleGroup = keyof typeof BUBBLE_POOLS;
type Position = { x: number; y: number };
type TimerId = ReturnType<typeof window.setTimeout>;

const DEFAULT_MOOD: PetMood = 6;
const DEFAULT_GROWTH: PetGrowth = 0;
const EDGE_MARGIN = 12;
const EXPANDED_WIDGET_SIZE = { width: 248, height: 238 };
const COMPACT_WIDGET_SIZE = { width: 208, height: 208 };
const IDLE_CUE_MIN_MS = 3_500;
const IDLE_CUE_SPREAD_MS = 3_000;
const IDLE_CUE_DURATION_MS = 1_100;
const KEYBOARD_NUDGE_STEP = 12;
const KEYBOARD_NUDGE_FAST_STEP = 32;
const MEMORY_BUBBLE_DURATION_MS = 4_200;

function parseReminderTime(value: string | null | undefined) {
  if (!value) {
    return null;
  }

  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : null;
}

function truncateMemoryNote(note: string, limit = 26) {
  const text = note.trim();
  if (!text) {
    return "";
  }

  return text.length > limit ? `${text.slice(0, limit)}…` : text;
}

class TinyPetSynth {
  private context: AudioContext | null = null;

  async prime() {
    const AudioContextCtor =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;

    if (!AudioContextCtor) {
      return;
    }

    if (!this.context) {
      this.context = new AudioContextCtor();
    }

    if (this.context.state === "suspended") {
      await this.context.resume();
    }
  }

  async play(kind: "tap" | "feed" | "happy") {
    await this.prime();

    if (!this.context) {
      return;
    }

    const startAt = this.context.currentTime;

    if (kind === "tap") {
      this.beep(460, 0.07, "triangle", 0.028, startAt);
      this.beep(620, 0.05, "sine", 0.02, startAt + 0.05);
      return;
    }

    if (kind === "feed") {
      this.beep(330, 0.08, "triangle", 0.03, startAt);
      this.beep(420, 0.08, "triangle", 0.024, startAt + 0.08);
      this.beep(520, 0.1, "sine", 0.022, startAt + 0.16);
      return;
    }

    this.beep(560, 0.09, "sine", 0.028, startAt);
    this.beep(720, 0.09, "triangle", 0.024, startAt + 0.08);
  }

  private beep(
    frequency: number,
    duration: number,
    type: OscillatorType,
    gainValue: number,
    startAt: number,
  ) {
    if (!this.context) {
      return;
    }

    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();

    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, startAt);

    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(gainValue, startAt + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);

    oscillator.connect(gain);
    gain.connect(this.context.destination);

    oscillator.start(startAt);
    oscillator.stop(startAt + duration + 0.03);
  }
}

function clampMood(value: number): PetMood {
  return Math.min(10, Math.max(0, Math.round(value))) as PetMood;
}

function clampGrowth(value: number): PetGrowth {
  return Math.min(20, Math.max(0, Math.round(value))) as PetGrowth;
}

function getStageFromGrowth(growth: PetGrowth): PetStage {
  if (growth <= 6) {
    return "baby";
  }

  if (growth <= 13) {
    return "buddy";
  }

  return "senior";
}

function formatBubble(template: string, stage: PetStage) {
  return template.split("{title}").join(PET_STAGE_LABELS[stage]);
}

function randomItem<T>(items: readonly T[]) {
  return items[Math.floor(Math.random() * items.length)];
}

function normalizePetName(name?: string) {
  const trimmed = name?.trim();
  return trimmed ? Array.from(trimmed).slice(0, 6).join("") : PET_NAME;
}

function sanitizePetNameInput(value: string) {
  return Array.from(value).slice(0, 6).join("");
}

export function DeskPetWidget({
  language = "zh-CN",
  defaultPosition,
  muted = false,
  name,
  size = "normal",
  theme = "peach",
  initialBubble,
  defaultCollapsed = false,
  draggable = true,
  storageKey,
  zIndex,
  className,
  renderSprite,
}: DeskPetWidgetProps) {
  const widgetRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<TinyPetSynth | null>(null);
  const dragOffsetRef = useRef({ x: 0, y: 0 });
  const pointerIdRef = useRef<number | null>(null);
  const dragDistanceRef = useRef(0);
  const dragJustEndedRef = useRef(false);
  const lastInteractionRef = useRef(Date.now());
  const animationTimersRef = useRef<number[]>([]);
  const bubbleTimerRef = useRef<TimerId | null>(null);
  const blinkTimerRef = useRef<TimerId | null>(null);
  const effectTimerRef = useRef<TimerId | null>(null);
  const idleCueTimerRef = useRef<TimerId | null>(null);
  const extensionBridgeRef = useRef(getDeskPetExtensionBridge());
  const lastMemoryBubbleKeyRef = useRef<string | null>(null);
  const localReminderShownKeysRef = useRef<Set<string>>(new Set());
  const [position, setPosition] = useState<Position | null>(null);
  const [mood, setMood] = useState<PetMood>(DEFAULT_MOOD);
  const [growth, setGrowth] = useState<PetGrowth>(DEFAULT_GROWTH);
  const [animation, setAnimation] = useState<PetAnimation>("idle");
  const [bubbleText, setBubbleText] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [isMuted, setIsMuted] = useState(muted);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(defaultCollapsed);
  const [activeFood, setActiveFood] = useState<(typeof FOOD_OPTIONS)[number] | null>(null);
  const [tapPulse, setTapPulse] = useState(0);
  const [idleCue, setIdleCue] = useState<PetIdleCue>("none");
  const [customName, setCustomName] = useState(() => normalizePetName(name));
  const [memoryState, setMemoryState] = useState<DeskPetMemorySyncState | null>(() =>
    extensionBridgeRef.current?.getState() ?? null,
  );
  const [memoryBusy, setMemoryBusy] = useState(false);

  const stage = getStageFromGrowth(growth);
  const petName = normalizePetName(customName);

  useEffect(() => {
    setCustomName(normalizePetName(name));
  }, [name]);

  useEffect(() => {
    if (initialBubble?.trim()) {
      setBubble(initialBubble.trim());
    }
  }, [initialBubble]);

  useEffect(() => {
    const bridge = extensionBridgeRef.current;
    if (!bridge) {
      return;
    }

    setMemoryState(bridge.getState());
    return bridge.subscribe((nextState) => {
      setMemoryState(nextState);
    });
  }, []);

  const clearAnimationTimers = () => {
    animationTimersRef.current.forEach((timer) => window.clearTimeout(timer));
    animationTimersRef.current = [];
  };

  const clearBubbleTimer = () => {
    if (bubbleTimerRef.current) {
      window.clearTimeout(bubbleTimerRef.current);
      bubbleTimerRef.current = null;
    }
  };

  const clearEffectTimer = () => {
    if (effectTimerRef.current) {
      window.clearTimeout(effectTimerRef.current);
      effectTimerRef.current = null;
    }
  };

  const clearIdleCueTimer = () => {
    if (idleCueTimerRef.current) {
      window.clearTimeout(idleCueTimerRef.current);
      idleCueTimerRef.current = null;
    }
  };

  const setBubble = (text: string, duration = BUBBLE_DURATION_MS) => {
    setBubbleText(text);
    clearBubbleTimer();
    bubbleTimerRef.current = window.setTimeout(() => {
      setBubbleText(null);
      bubbleTimerRef.current = null;
    }, duration);
  };

  const showBubbleFrom = (group: BubbleGroup) => {
    const line = randomItem(BUBBLE_POOLS[group]);
    setBubble(formatBubble(line, stage));
  };

  const primeAudio = async () => {
    if (!audioRef.current) {
      audioRef.current = new TinyPetSynth();
    }

    await audioRef.current.prime();
  };

  const playSound = async (kind: "tap" | "feed" | "happy") => {
    if (isMuted) {
      return;
    }

    if (!audioRef.current) {
      audioRef.current = new TinyPetSynth();
    }

    await audioRef.current.play(kind);
  };

  const markInteraction = async () => {
    lastInteractionRef.current = Date.now();
    setIdleCue("none");
    if (animation === "sleepy") {
      setAnimation("idle");
    }
    await primeAudio();
  };

  const measureWidget = (fallback = size === "compact" ? COMPACT_WIDGET_SIZE : EXPANDED_WIDGET_SIZE) => {
    const rect = widgetRef.current?.getBoundingClientRect();
    return {
      width: rect?.width ?? fallback.width,
      height: rect?.height ?? fallback.height,
    };
  };

  const clampToViewport = (target: Position, size = measureWidget()) => {
    const maxX = Math.max(EDGE_MARGIN, window.innerWidth - size.width - EDGE_MARGIN);
    const maxY = Math.max(EDGE_MARGIN, window.innerHeight - size.height - EDGE_MARGIN);

    return {
      x: Math.min(Math.max(EDGE_MARGIN, target.x), maxX),
      y: Math.min(Math.max(EDGE_MARGIN, target.y), maxY),
    };
  };

  const readStoredPosition = (): Position | null => {
    if (!storageKey) {
      return null;
    }

    try {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) {
        return null;
      }

      const parsed = JSON.parse(raw) as Partial<Position> | null;
      if (
        !parsed ||
        typeof parsed.x !== "number" ||
        !Number.isFinite(parsed.x) ||
        typeof parsed.y !== "number" ||
        !Number.isFinite(parsed.y)
      ) {
        return null;
      }

      return { x: parsed.x, y: parsed.y };
    } catch {
      return null;
    }
  };

  const nudgeExpandedIntoView = () => {
    window.requestAnimationFrame(() => {
      setPosition((current) => {
        if (!current) {
          return current;
        }

        const measured = measureWidget(EXPANDED_WIDGET_SIZE);
        const expandedSize = {
          width: Math.max(measured.width, EXPANDED_WIDGET_SIZE.width),
          height: Math.max(measured.height, EXPANDED_WIDGET_SIZE.height),
        };

        return clampToViewport(current, expandedSize);
      });
    });
  };

  const resetToIdleSoon = (delay: number) => {
    const timer = window.setTimeout(() => {
      if (!isDragging) {
        setAnimation("idle");
      }
    }, delay);
    animationTimersRef.current.push(timer);
  };

  useLayoutEffect(() => {
    if (language !== "zh-CN") {
      return;
    }

    const { width, height } = measureWidget();
    const storedPosition = readStoredPosition();
    const nextPosition = storedPosition ?? defaultPosition ?? {
      x: window.innerWidth - width - DEFAULT_OFFSET,
      y: window.innerHeight - height - DEFAULT_OFFSET,
    };

    setPosition(clampToViewport(nextPosition));
  }, [defaultPosition, language, size, storageKey]);

  useEffect(() => {
    setIsMuted(muted);
  }, [muted]);

  useLayoutEffect(() => {
    if (position === null) {
      return;
    }

    const clamped = clampToViewport(position);
    if (clamped.x !== position.x || clamped.y !== position.y) {
      setPosition(clamped);
    }
  }, [position, isCollapsed, detailsOpen, memoryOpen, menuOpen, size]);

  useEffect(() => {
    if (!storageKey || position === null) {
      return;
    }

    try {
      window.localStorage.setItem(storageKey, JSON.stringify(position));
    } catch {
      // Ignore storage failures so the widget still works in restricted contexts.
    }
  }, [position, storageKey]);

  useLayoutEffect(() => {
    if (!isCollapsed) {
      nudgeExpandedIntoView();
    }
  }, [isCollapsed, detailsOpen, memoryOpen, menuOpen]);

  useEffect(() => {
    const handleResize = () => {
      setPosition((current) => {
        if (!current) {
          return current;
        }

        return clampToViewport(current);
      });
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    const decayTimer = window.setInterval(() => {
      let nextMood = DEFAULT_MOOD;

      setMood((current) => {
        nextMood = clampMood(current - 1);
        return nextMood;
      });

      if (nextMood <= 3 && !isDragging && !menuOpen && Math.random() < 0.5) {
        showBubbleFrom("hungry");
      }
    }, MOOD_DECAY_MS);

    return () => window.clearInterval(decayTimer);
  }, [isDragging, menuOpen, stage]);

  useEffect(() => {
    const sleepyWatch = window.setInterval(() => {
      const idleFor = Date.now() - lastInteractionRef.current;

      if (
        idleFor >= SLEEPY_AFTER_MS &&
        !isDragging &&
        !menuOpen &&
        !detailsOpen &&
        !memoryOpen &&
        animation !== "eat" &&
        animation !== "drag"
      ) {
        setAnimation("sleepy");
      }
    }, 1000);

    return () => window.clearInterval(sleepyWatch);
  }, [animation, detailsOpen, isDragging, memoryOpen, menuOpen]);

  useEffect(() => {
    clearIdleCueTimer();

    if (animation !== "idle" || isDragging || menuOpen || detailsOpen || memoryOpen) {
      setIdleCue("none");
      return;
    }

    idleCueTimerRef.current = window.setTimeout(
      () => {
        const nextCue: PetIdleCue = Math.random() > 0.5 ? "wiggle" : "perk";
        setIdleCue(nextCue);

        if (!isCollapsed && Math.random() < 0.32) {
          showBubbleFrom(mood <= 3 ? "hungry" : mood >= 8 ? "happy" : "default");
        }

        idleCueTimerRef.current = window.setTimeout(() => {
          setIdleCue("none");
          idleCueTimerRef.current = null;
        }, IDLE_CUE_DURATION_MS);
      },
      IDLE_CUE_MIN_MS + Math.random() * IDLE_CUE_SPREAD_MS,
    );

    return () => clearIdleCueTimer();
  }, [animation, detailsOpen, isCollapsed, isDragging, memoryOpen, menuOpen, mood, stage]);

  useEffect(() => {
    if (animation !== "idle" || isDragging || menuOpen || memoryOpen) {
      if (blinkTimerRef.current) {
        window.clearTimeout(blinkTimerRef.current);
        blinkTimerRef.current = null;
      }
      return;
    }

    blinkTimerRef.current = window.setTimeout(
      () => {
        setAnimation("blink");
        const restoreTimer = window.setTimeout(() => {
          setAnimation("idle");
        }, 180);
        animationTimersRef.current.push(restoreTimer);
      },
      2800 + Math.random() * 2600,
    );

    return () => {
      if (blinkTimerRef.current) {
        window.clearTimeout(blinkTimerRef.current);
        blinkTimerRef.current = null;
      }
    };
  }, [animation, isDragging, memoryOpen, menuOpen]);

  useEffect(() => {
    if (!memoryState) {
      return;
    }

    const { activeReminder, pageRecord, siteRecord } = memoryState;
    let nextKey: string | null = null;
    let nextBubble: string | null = null;

    if (activeReminder) {
      nextKey = `reminder:${activeReminder.recordId}:${activeReminder.triggeredAt}`;
      nextBubble = activeReminder.message;
    } else if (pageRecord?.note) {
      nextKey = `page:${pageRecord.id}:${pageRecord.updatedAt}`;
      nextBubble = `这页记着：${truncateMemoryNote(pageRecord.note)}`;
    } else if (siteRecord?.note) {
      nextKey = `site:${siteRecord.id}:${siteRecord.updatedAt}`;
      nextBubble = `这个站点提醒你：${truncateMemoryNote(siteRecord.note)}`;
    }

    if (!nextKey || !nextBubble || lastMemoryBubbleKeyRef.current === nextKey) {
      return;
    }

    lastMemoryBubbleKeyRef.current = nextKey;
    setBubble(nextBubble, MEMORY_BUBBLE_DURATION_MS);
  }, [memoryState]);

  useEffect(() => {
    if (!memoryState) {
      return;
    }

    const evaluateDueReminder = () => {
      const now = Date.now();
      const candidates = [memoryState.pageRecord, memoryState.siteRecord].filter(Boolean);

      for (const record of candidates) {
        const reminderAt = parseReminderTime(record?.reminderAt);
        const lastTriggeredAt = parseReminderTime(record?.lastTriggeredAt);
        if (
          !record ||
          !record.reminderEnabled ||
          reminderAt === null ||
          reminderAt > now ||
          (lastTriggeredAt !== null && lastTriggeredAt >= reminderAt)
        ) {
          continue;
        }

        const reminderKey = `${record.id}:${record.reminderAt}`;
        if (localReminderShownKeysRef.current.has(reminderKey)) {
          continue;
        }

        localReminderShownKeysRef.current.add(reminderKey);
        lastMemoryBubbleKeyRef.current = `local-reminder:${reminderKey}`;
        setBubble(
          record.scope === "page"
            ? `这页到点啦：${truncateMemoryNote(record.note) || "记得回来看看。"}`
            : `这个站点到点啦：${truncateMemoryNote(record.note) || "记得回来看看。"}`,
          MEMORY_BUBBLE_DURATION_MS,
        );
        break;
      }
    };

    evaluateDueReminder();
    const intervalId = window.setInterval(evaluateDueReminder, 5_000);
    return () => window.clearInterval(intervalId);
  }, [memoryState]);

  useEffect(() => {
    const closeMenuOnOutsidePress = (event: PointerEvent) => {
      if (!widgetRef.current?.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };

    window.addEventListener("pointerdown", closeMenuOnOutsidePress);
    return () => window.removeEventListener("pointerdown", closeMenuOnOutsidePress);
  }, []);

  useEffect(() => {
    return () => {
      clearAnimationTimers();
      clearBubbleTimer();
      if (blinkTimerRef.current) {
        window.clearTimeout(blinkTimerRef.current);
      }
      clearEffectTimer();
      clearIdleCueTimer();
    };
  }, []);

  const handlePointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!draggable || position === null) {
      return;
    }

    void markInteraction();
    clearAnimationTimers();
    setMenuOpen(false);
    setIsDragging(true);
    setAnimation("drag");
    pointerIdRef.current = event.pointerId;
    dragDistanceRef.current = 0;
    dragOffsetRef.current = {
      x: event.clientX - position.x,
      y: event.clientY - position.y,
    };

    const handlePointerMove = (moveEvent: PointerEvent) => {
      if (pointerIdRef.current !== moveEvent.pointerId) {
        return;
      }

      const nextPosition = clampToViewport({
        x: moveEvent.clientX - dragOffsetRef.current.x,
        y: moveEvent.clientY - dragOffsetRef.current.y,
      });

      setPosition(nextPosition);
      dragDistanceRef.current += Math.abs(moveEvent.movementX) + Math.abs(moveEvent.movementY);
    };

    const handlePointerUp = (upEvent: PointerEvent) => {
      if (pointerIdRef.current !== upEvent.pointerId) {
        return;
      }

      pointerIdRef.current = null;
      setIsDragging(false);
      setPosition((current) => (current ? clampToViewport(current) : current));

      if (dragDistanceRef.current > 8) {
        dragJustEndedRef.current = true;
        window.setTimeout(() => {
          dragJustEndedRef.current = false;
        }, 120);
        showBubbleFrom("drag");
      }

      setAnimation("idle");

      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
    };

    event.currentTarget.setPointerCapture(event.pointerId);
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp, { once: true });
  };

  const handlePetClick = async () => {
    if (dragJustEndedRef.current) {
      return;
    }

    await markInteraction();
    clearAnimationTimers();
    setMood((current) => clampMood(current + 1));
    setAnimation("happy");
    setTapPulse((current) => current + 1);
    resetToIdleSoon(860);
    void playSound("tap");

    if (Math.random() < 0.55) {
      showBubbleFrom(Math.random() < 0.5 ? "default" : "happy");
    }
  };

  const handleToggleMenu = async () => {
    await markInteraction();
    setIsCollapsed(false);
    setMemoryOpen(false);
    setMenuOpen((current) => {
      const next = !current;
      if (next) {
        setDetailsOpen(false);
        showBubbleFrom("hungry");
      }
      return next;
    });
  };

  const handleFeed = async (foodType: FoodType) => {
    await markInteraction();
    clearAnimationTimers();
    setMenuOpen(false);
    setMood((current) => clampMood(current + 2));
    setGrowth((current) => clampGrowth(current + 1));
    setAnimation("eat");

    const food = FOOD_OPTIONS.find((item) => item.type === foodType);
    if (food) {
      clearEffectTimer();
      setActiveFood(food);
      effectTimerRef.current = window.setTimeout(() => {
        setActiveFood(null);
        effectTimerRef.current = null;
      }, 720);
      setBubble(`${PET_STAGE_LABELS[stage]}嗷呜一口吃掉了${food.label}。`);
    }

    void playSound("feed");

    animationTimersRef.current.push(
      window.setTimeout(() => {
        setAnimation("happy");
        void playSound("happy");
        showBubbleFrom("happy");
      }, 680),
    );

    resetToIdleSoon(1_560);
  };

  const handleToggleDetails = async () => {
    await markInteraction();
    setIsCollapsed(false);
    setMenuOpen(false);
    setMemoryOpen(false);
    setDetailsOpen((current) => !current);
  };

  const handleToggleMemory = async () => {
    await markInteraction();
    setIsCollapsed(false);
    setMenuOpen(false);
    setDetailsOpen(false);
    setMemoryOpen((current) => !current);
  };

  const handleToggleCollapsed = async () => {
    await markInteraction();
    setMenuOpen(false);
    setDetailsOpen(false);
    setMemoryOpen(false);
    setIsCollapsed((current) => !current);
  };

  const handlePetButtonClick = async () => {
    if (isCollapsed && !dragJustEndedRef.current) {
      setIsCollapsed(false);
    }

    await handlePetClick();
  };

  const handlePetButtonKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    const keyDeltas: Partial<Record<string, Position>> = {
      ArrowUp: { x: 0, y: -1 },
      ArrowRight: { x: 1, y: 0 },
      ArrowDown: { x: 0, y: 1 },
      ArrowLeft: { x: -1, y: 0 },
    };
    const delta = keyDeltas[event.key];

    if (!delta) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    void markInteraction();
    clearAnimationTimers();
    setMenuOpen(false);
    setAnimation("drag");

    const step = event.shiftKey ? KEYBOARD_NUDGE_FAST_STEP : KEYBOARD_NUDGE_STEP;
    setPosition((current) =>
      current
        ? clampToViewport({
            x: current.x + delta.x * step,
            y: current.y + delta.y * step,
          })
        : current,
    );
    resetToIdleSoon(360);
  };

  const handleWidgetKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Escape" || (!menuOpen && !detailsOpen && !memoryOpen)) {
      return;
    }

    event.stopPropagation();
    setMenuOpen(false);
    setDetailsOpen(false);
    setMemoryOpen(false);
  };

  const syncMemoryState = async (
    action: () => Promise<DeskPetMemorySyncState>,
    successBubble: string,
    fallbackBubble: string,
  ) => {
    const bridge = extensionBridgeRef.current;
    if (!bridge) {
      setBubble("这个模式下还没接上网页记忆。");
      return;
    }

    setMemoryBusy(true);
    try {
      const nextState = await action();
      setMemoryState(nextState);
      setBubble(successBubble, MEMORY_BUBBLE_DURATION_MS);
    } catch {
      setBubble(fallbackBubble, MEMORY_BUBBLE_DURATION_MS);
    } finally {
      setMemoryBusy(false);
    }
  };

  const handleSaveMemory = async (input: DeskPetMemorySaveInput) => {
    const bridge = extensionBridgeRef.current;
    if (!bridge) {
      return;
    }

    await syncMemoryState(
      () => bridge.saveRecord(input),
      "记忆更新好了。",
      "保存这条记忆时卡住了。",
    );
  };

  const handleDeleteMemory = async (scope: DeskPetMemoryScope) => {
    const bridge = extensionBridgeRef.current;
    if (!bridge) {
      return;
    }

    await syncMemoryState(
      () => bridge.deleteRecord(scope),
      "这条记忆已经帮你擦掉啦。",
      "删除这条记忆时卡住了。",
    );
  };

  const handleSnoozeMemory = async (scope: DeskPetMemoryScope, minutes = 30) => {
    const bridge = extensionBridgeRef.current;
    if (!bridge) {
      return;
    }

    await syncMemoryState(
      () => bridge.snoozeRecord(scope, minutes),
      `提醒往后挪了${minutes}分钟。`,
      "稍后提醒时出了点小状况。",
    );
  };

  const hasMemoryFeature = Boolean(extensionBridgeRef.current);
  const hasMemoryFlag =
    Boolean(memoryState?.pageRecord) ||
    Boolean(memoryState?.siteRecord) ||
    Boolean(memoryState?.activeReminder);

  const moodPercent = (mood / 10) * 100;
  const growthPercent = (growth / 20) * 100;
  const renderPetSprite = (collapsed: boolean) =>
    renderSprite?.({
      animation,
      mood,
      growth,
      stage,
      idleCue,
      isCollapsed: collapsed,
      size,
    }) ?? <DeskPetSprite animation={animation} idleCue={idleCue} />;
  const moodClassName =
    mood <= 3
      ? "desk-pet--mood-low"
      : mood >= 8
        ? "desk-pet--mood-high"
        : "desk-pet--mood-mid";
  const rootClassName = [
    "desk-pet",
    size === "compact" ? "desk-pet--compact" : "",
    `desk-pet--theme-${theme}`,
    moodClassName,
    isCollapsed ? "desk-pet--collapsed" : "",
    detailsOpen ? "desk-pet--details-open" : "",
    memoryOpen ? "desk-pet--memory-open" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  if (position === null) {
    return null;
  }

  return (
    <div
      ref={widgetRef}
      className={rootClassName}
      role="region"
      aria-label={`${petName}桌宠挂件`}
      onKeyDown={handleWidgetKeyDown}
      style={{
        left: `${position.x}px`,
        top: `${position.y}px`,
        zIndex,
      }}
    >
      {bubbleText ? (
        <div className="desk-pet__bubble" role="status" aria-live="polite">
          {bubbleText}
        </div>
      ) : null}

      <div className={`desk-pet__panel ${isCollapsed ? "desk-pet__panel--collapsed" : ""}`}>
        {isCollapsed ? (
          <>
            <button
              type="button"
              className="desk-pet__expand-button"
              onClick={() => {
                void handleToggleCollapsed();
              }}
              aria-label="展开桌宠"
              title="展开"
            >
              +
            </button>
            <div className="desk-pet__pet-area desk-pet__pet-area--collapsed">
              <button
                type="button"
                className="desk-pet__pet-button desk-pet__pet-button--mini"
                onPointerDown={
                  draggable
                    ? (event) => {
                        void handlePointerDown(event);
                      }
                    : undefined
                }
                onClick={() => {
                  void handlePetButtonClick();
                }}
                onKeyDown={handlePetButtonKeyDown}
                aria-label="展开并和团子桌宠互动"
                aria-keyshortcuts="ArrowUp ArrowRight ArrowDown ArrowLeft"
                title={draggable ? "点我展开" : "点我互动"}
              >
                <div className="desk-pet__shadow" />
                {tapPulse > 0 ? (
                  <div key={`mini-tap-${tapPulse}`} className="desk-pet__tap-burst">
                    <span />
                    <span />
                    <span />
                  </div>
                ) : null}
                {renderPetSprite(true)}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="desk-pet__toolbar" role="toolbar" aria-label="桌宠控制">
              <div className="desk-pet__tag">
                <span className="desk-pet__name-dot" aria-hidden="true" />
                <span className="desk-pet__name">{petName}</span>
                <span className="desk-pet__status">{ANIMATION_LABELS[animation]}</span>
              </div>
              <div className="desk-pet__controls">
                <button
                  type="button"
                  className={`desk-pet__icon-button ${detailsOpen ? "is-active" : ""}`}
                  onClick={() => {
                    void handleToggleDetails();
                  }}
                  aria-pressed={detailsOpen}
                  aria-label="查看状态"
                  title="状态"
                >
                  i
                </button>
                {hasMemoryFeature ? (
                  <button
                    type="button"
                    className={`desk-pet__icon-button ${memoryOpen ? "is-active" : ""} ${
                      hasMemoryFlag ? "has-memory" : ""
                    }`}
                    onClick={() => {
                      void handleToggleMemory();
                    }}
                    aria-pressed={memoryOpen}
                    aria-label="打开网页记忆"
                    title="网页记忆"
                  >
                    📝
                  </button>
                ) : null}
                <button
                  type="button"
                  className={`desk-pet__icon-button ${menuOpen ? "is-active" : ""}`}
                  onClick={() => {
                    void handleToggleMenu();
                  }}
                  aria-expanded={menuOpen}
                  aria-pressed={menuOpen}
                  aria-label="打开喂食菜单"
                  title="喂食"
                >
                  🍽️
                </button>
                <button
                  type="button"
                  className={`desk-pet__icon-button ${isMuted ? "is-active" : ""}`}
                  onClick={async () => {
                    await markInteraction();
                    setIsMuted((current) => !current);
                  }}
                  aria-pressed={isMuted}
                  aria-label={isMuted ? "打开声音" : "静音"}
                  title={isMuted ? "打开声音" : "静音"}
                >
                  {isMuted ? "🔇" : "🔔"}
                </button>
                <button
                  type="button"
                  className="desk-pet__icon-button"
                  onClick={() => {
                    void handleToggleCollapsed();
                  }}
                  aria-label="收起桌宠"
                  title="收起"
                >
                  -
                </button>
              </div>
            </div>

            {menuOpen ? (
              <div
                className={`desk-pet__food-menu ${
                  position.y > 170
                    ? "desk-pet__food-menu--up"
                    : "desk-pet__food-menu--down"
                }`}
                aria-label="喂食菜单"
              >
                {FOOD_OPTIONS.map((food) => (
                  <button
                    key={food.type}
                    type="button"
                    className="desk-pet__food-item"
                    aria-label={`喂${food.label}`}
                    onClick={() => {
                      void handleFeed(food.type);
                    }}
                  >
                    <span className="desk-pet__food-emoji">{food.emoji}</span>
                    <span>{food.label}</span>
                  </button>
                ))}
              </div>
            ) : null}

            <div className="desk-pet__pet-area">
              {activeFood ? (
                <div className="desk-pet__flying-food" aria-hidden="true">
                  {activeFood.emoji}
                </div>
              ) : null}
              <button
                type="button"
                className="desk-pet__pet-button"
                onPointerDown={
                  draggable
                    ? (event) => {
                        void handlePointerDown(event);
                      }
                    : undefined
                }
                onClick={() => {
                  void handlePetButtonClick();
                }}
                onKeyDown={handlePetButtonKeyDown}
                aria-label="和团子桌宠互动"
                aria-keyshortcuts="ArrowUp ArrowRight ArrowDown ArrowLeft"
                title={draggable ? "点我或拖我" : "点我互动"}
              >
                <div className="desk-pet__shadow" />
                {tapPulse > 0 ? (
                  <div key={`tap-${tapPulse}`} className="desk-pet__tap-burst">
                    <span />
                    <span />
                    <span />
                  </div>
                ) : null}
                {renderPetSprite(false)}
              </button>
            </div>

            {detailsOpen ? (
              <div className="desk-pet__details">
                <div className="desk-pet__profile">
                  <label className="desk-pet__name-field">
                    <span>昵称</span>
                    <input
                      type="text"
                      value={customName}
                      maxLength={12}
                      onChange={(event) => {
                        setCustomName(sanitizePetNameInput(event.target.value));
                      }}
                      onBlur={() => {
                        setCustomName((current) => normalizePetName(current));
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.currentTarget.blur();
                        }

                        if (event.key === "Escape") {
                          setCustomName(normalizePetName(name));
                          event.currentTarget.blur();
                        }
                      }}
                      aria-label="编辑桌宠昵称"
                      autoComplete="off"
                      spellCheck={false}
                    />
                  </label>
                  <span className="desk-pet__stage-label">{PET_STAGE_LABELS[stage]}</span>
                </div>

                <div className="desk-pet__metric">
                  <div className="desk-pet__metric-label">
                    <span>心情</span>
                    <span>{mood}/10</span>
                  </div>
                  <div className="desk-pet__meter">
                    <div
                      className="desk-pet__meter-fill"
                      data-kind="mood"
                      style={{ width: `${moodPercent}%` }}
                    />
                  </div>
                </div>

                <div className="desk-pet__metric">
                  <div className="desk-pet__metric-label">
                    <span>成长</span>
                    <span>{growth}/20</span>
                  </div>
                  <div className="desk-pet__meter">
                    <div
                      className="desk-pet__meter-fill"
                      data-kind="growth"
                      style={{ width: `${growthPercent}%` }}
                    />
                  </div>
                </div>
              </div>
            ) : null}

            {memoryOpen && memoryState ? (
              <DeskPetMemoryPanel
                size={size}
                memoryState={memoryState}
                busy={memoryBusy}
                onSave={handleSaveMemory}
                onDelete={handleDeleteMemory}
                onSnooze={handleSnoozeMemory}
              />
            ) : null}

            {detailsOpen || memoryOpen ? (
              <div className="desk-pet__hint">
                {memoryOpen
                  ? "这页和这个站点都能记一笔，提醒也会跟着你。"
                  : draggable
                    ? "拖它换窝点，点餐喂它长大。"
                    : "点餐喂它长大，先让它陪你待着。"}
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
