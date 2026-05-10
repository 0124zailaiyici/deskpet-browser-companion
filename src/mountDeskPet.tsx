import React from "react";
import { createRoot, type Root } from "react-dom/client";
import { DeskPetWidget } from "./components";
import type { DeskPetWidgetProps } from "./components";
import type { DeskPetSize, DeskPetTheme } from "./components";

export interface MountDeskPetOptions extends DeskPetWidgetProps {
  target?: HTMLElement | string;
}

export interface AutoMountDeskPetOptions {
  selector?: string;
  root?: ParentNode;
}

export interface MountedDeskPet {
  element: HTMLElement;
  update: (nextProps?: DeskPetWidgetProps) => void;
  unmount: () => void;
}

interface MountedRootRecord {
  root: Root;
  mountId: symbol;
  shouldRemoveElement: boolean;
}

type DeskPetPositionPreset =
  | "bottom-right"
  | "top-right"
  | "bottom-left"
  | "top-left"
  | "edge-right";

const AUTO_POSITION_MARGIN = 24;
const AUTO_POSITION_SIZE: Record<DeskPetSize, { width: number; height: number }> = {
  normal: { width: 248, height: 238 },
  compact: { width: 208, height: 218 },
};

const mountedRoots = new WeakMap<HTMLElement, MountedRootRecord>();

function resolveMountTarget(target?: HTMLElement | string) {
  if (target instanceof HTMLElement) {
    return target;
  }

  if (typeof target === "string") {
    const element = document.querySelector<HTMLElement>(target);
    if (!element) {
      throw new Error(`DeskPet mount target not found: ${target}`);
    }

    return element;
  }

  const element = document.createElement("div");
  element.dataset.deskPetMount = "true";
  document.body.appendChild(element);
  return element;
}

function renderDeskPet(root: Root, props: DeskPetWidgetProps) {
  root.render(
    <React.StrictMode>
      <DeskPetWidget {...props} />
    </React.StrictMode>,
  );
}

function readBoolean(value: string | undefined) {
  return value === "true" || value === "1" || value === "";
}

function readPosition(xValue: string | undefined, yValue: string | undefined) {
  if (xValue === undefined || yValue === undefined) {
    return undefined;
  }

  const x = Number(xValue);
  const y = Number(yValue);

  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return undefined;
  }

  return { x, y };
}

function readPositionPreset(value: string | undefined): DeskPetPositionPreset | undefined {
  if (
    value === "bottom-right" ||
    value === "top-right" ||
    value === "bottom-left" ||
    value === "top-left" ||
    value === "edge-right"
  ) {
    return value;
  }

  return undefined;
}

function getPositionFromPreset(preset: DeskPetPositionPreset | undefined, size: DeskPetSize) {
  if (!preset) {
    return undefined;
  }

  const { width, height } = AUTO_POSITION_SIZE[size];
  const left = AUTO_POSITION_MARGIN;
  const top = AUTO_POSITION_MARGIN;
  const right = window.innerWidth - width - AUTO_POSITION_MARGIN;
  const bottom = window.innerHeight - height - AUTO_POSITION_MARGIN;
  const centerY = Math.max(top, Math.round((window.innerHeight - height) / 2));

  if (preset === "top-right") {
    return { x: right, y: top };
  }

  if (preset === "bottom-left") {
    return { x: left, y: bottom };
  }

  if (preset === "top-left") {
    return { x: left, y: top };
  }

  if (preset === "edge-right") {
    return { x: window.innerWidth - Math.round(width / 2), y: centerY };
  }

  return { x: right, y: bottom };
}

function readSize(value: string | undefined): DeskPetSize | undefined {
  return value === "normal" || value === "compact" ? value : undefined;
}

function readNumber(value: string | undefined) {
  if (value === undefined) {
    return undefined;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function readTheme(value: string | undefined): DeskPetTheme | undefined {
  return value === "peach" || value === "mint" ? value : undefined;
}

function readOptionsFromElement(element: HTMLElement): MountDeskPetOptions {
  const {
    deskpetName,
    deskpetSize,
    deskpetTheme,
    deskpetMuted,
    deskpetDraggable,
    deskpetMessage,
    deskpetCollapsed,
    deskpetStorageKey,
    deskpetPosition,
    deskpetZIndex,
    deskpetX,
    deskpetY,
  } = element.dataset;
  const size = readSize(deskpetSize);
  const explicitPosition = readPosition(deskpetX, deskpetY);

  return {
    target: element,
    name: deskpetName,
    size,
    theme: readTheme(deskpetTheme),
    draggable: deskpetDraggable === undefined ? undefined : readBoolean(deskpetDraggable),
    initialBubble: deskpetMessage,
    defaultCollapsed: deskpetCollapsed === undefined ? undefined : readBoolean(deskpetCollapsed),
    storageKey: deskpetStorageKey,
    zIndex: readNumber(deskpetZIndex),
    muted: deskpetMuted === undefined ? undefined : readBoolean(deskpetMuted),
    defaultPosition:
      explicitPosition ??
      getPositionFromPreset(readPositionPreset(deskpetPosition), size ?? "normal"),
  };
}

export function mountDeskPet(options: MountDeskPetOptions = {}): MountedDeskPet {
  const { target, ...props } = options;
  const element = resolveMountTarget(target);
  const existingRecord = mountedRoots.get(element);

  if (existingRecord) {
    existingRecord.root.unmount();
  }

  const root: Root = createRoot(element);
  const mountId = Symbol("desk-pet-mount");
  const shouldRemoveElement = !target;
  let currentProps = props;
  mountedRoots.set(element, {
    root,
    mountId,
    shouldRemoveElement,
  });

  renderDeskPet(root, props);

  return {
    element,
    update: (nextProps: DeskPetWidgetProps = {}) => {
      const activeRecord = mountedRoots.get(element);

      if (activeRecord?.mountId !== mountId) {
        return;
      }

      currentProps = {
        ...currentProps,
        ...nextProps,
      };
      renderDeskPet(root, currentProps);
    },
    unmount: () => {
      const activeRecord = mountedRoots.get(element);

      if (activeRecord?.mountId !== mountId) {
        return;
      }

      root.unmount();
      mountedRoots.delete(element);
      if (shouldRemoveElement) {
        element.remove();
      }
    },
  };
}

export function autoMountDeskPet({
  selector = "[data-deskpet]",
  root = document,
}: AutoMountDeskPetOptions = {}): MountedDeskPet | null {
  const element = root.querySelector<HTMLElement>(selector);

  return element ? mountDeskPet(readOptionsFromElement(element)) : null;
}
