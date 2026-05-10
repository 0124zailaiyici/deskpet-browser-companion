import type { FoodType, PetAnimation, PetStage } from "./deskPetTypes";

export const MOOD_DECAY_MS = 45_000;
export const SLEEPY_AFTER_MS = 90_000;
export const BUBBLE_DURATION_MS = 2_600;
export const DEFAULT_OFFSET = 24;

export const PET_STAGE_LABELS: Record<PetStage, string> = {
  baby: "团子幼崽",
  buddy: "团子伙伴",
  senior: "团子前辈",
};

export const PET_NAME = "团团";

export const ANIMATION_LABELS: Record<PetAnimation, string> = {
  idle: "发呆中",
  blink: "眨巴眨巴",
  drag: "被拎起来啦",
  eat: "嚼嚼嚼",
  happy: "开心翻倍",
  sleepy: "困成团子饼",
};

export const FOOD_OPTIONS: Array<{
  type: FoodType;
  label: string;
  emoji: string;
}> = [
  { type: "cookie", label: "饼干", emoji: "🍪" },
  { type: "strawberry", label: "草莓", emoji: "🍓" },
  { type: "fish", label: "小鱼干", emoji: "🐟" },
];

export const BUBBLE_POOLS = {
  default: [
    "{title}今天想贴着你办公。",
    "{title}发了一会儿呆，又偷偷看你。",
    "{title}在角落里呼噜呼噜蓄能。",
    "{title}觉得今天也会是软乎乎的一天。",
  ],
  happy: [
    "{title}快乐值上涨啦。",
    "{title}想把尾巴摇成小风扇。",
    "{title}被你注意到真的会发光。",
    "{title}现在是超有精神的小团子。",
  ],
  hungry: [
    "{title}闻到香香的零食气味了。",
    "{title}可以申请一口点心吗？",
    "{title}肚肚在小声咕噜咕噜。",
    "{title}想念饼干和草莓的味道。",
  ],
  drag: [
    "{title}刚刚飞起来了一小会儿。",
    "{title}被轻轻拎走也会害羞。",
    "{title}降落成功，还想蹭蹭你。",
    "{title}已经选好新的角落窝点啦。",
  ],
} as const;
