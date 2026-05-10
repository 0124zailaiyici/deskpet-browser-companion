import type { ReactNode } from "react";

export type PetMood = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

export type PetGrowth =
  | 0
  | 1
  | 2
  | 3
  | 4
  | 5
  | 6
  | 7
  | 8
  | 9
  | 10
  | 11
  | 12
  | 13
  | 14
  | 15
  | 16
  | 17
  | 18
  | 19
  | 20;

export type PetStage = "baby" | "buddy" | "senior";

export type PetAnimation =
  | "idle"
  | "blink"
  | "drag"
  | "eat"
  | "happy"
  | "sleepy";

export type FoodType = "cookie" | "strawberry" | "fish";

export type PetIdleCue = "none" | "wiggle" | "perk";

export type DeskPetSize = "normal" | "compact";

export type DeskPetTheme = "peach" | "mint";

export interface DeskPetSpriteRenderState {
  animation: PetAnimation;
  mood: PetMood;
  growth: PetGrowth;
  stage: PetStage;
  idleCue: PetIdleCue;
  isCollapsed: boolean;
  size: DeskPetSize;
}

export interface DeskPetWidgetProps {
  language?: "zh-CN";
  defaultPosition?: { x: number; y: number };
  muted?: boolean;
  name?: string;
  size?: DeskPetSize;
  theme?: DeskPetTheme;
  initialBubble?: string;
  defaultCollapsed?: boolean;
  draggable?: boolean;
  storageKey?: string;
  zIndex?: number;
  className?: string;
  renderSprite?: (state: DeskPetSpriteRenderState) => ReactNode;
}
