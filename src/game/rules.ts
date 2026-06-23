import type { GameMode } from "./types";

export const RULE_SEEN_KEY = "duanwu_rule_seen";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface RulesGroupViewModel {
  title: string;
  description: string;
  itemIds: string[];
}

export interface RulesViewModel {
  mode: GameMode;
  title: string;
  lead: string;
  groups: RulesGroupViewModel[];
}

const POSITIVE_ITEM_IDS = ["zongzi", "mugwort", "sachet", "rope"];
const BAD_ITEM_IDS = ["cloud", "bug"];
const BUFF_ITEM_IDS = ["buff_x2", "buff_x3", "buff_speed", "buff_hudun", "buff_small"];

export function readRulesSeen(storage: StorageLike = localStorage): boolean {
  try {
    return storage.getItem(RULE_SEEN_KEY) === "true";
  } catch {
    return false;
  }
}

export function shouldShowRulesBeforeStart(storage: StorageLike = localStorage): boolean {
  return !readRulesSeen(storage);
}

export function markRulesSeen(storage: StorageLike = localStorage): void {
  try {
    storage.setItem(RULE_SEEN_KEY, "true");
  } catch {
    // Ignore storage errors in private browsing modes.
  }
}

export function createRulesViewModel(mode: GameMode): RulesViewModel {
  const isTimed = mode === "timed";
  return {
    mode,
    title: isTimed ? "20秒接福玩法" : "无尽挑战玩法",
    lead: isTimed
      ? "20秒内接得越多，福气越高。小乌云和小病虫会扣福气。"
      : "小乌云和小病虫会扣安康值，安康值归零结束；大师模式只有 1 点安康值。",
    groups: [
      {
        title: "正向道具",
        description: "粽子、艾草、香囊、五彩绳，接到增加福气值。",
        itemIds: POSITIVE_ITEM_IDS,
      },
      {
        title: "负面道具",
        description: isTimed
          ? "小乌云、小病虫会扣福气。"
          : "小乌云、小病虫会扣安康值。",
        itemIds: BAD_ITEM_IDS,
      },
      {
        title: "增益道具",
        description: "X2、X3、加速、艾草护盾、福舟变小，短时间提升接福能力。",
        itemIds: BUFF_ITEM_IDS,
      },
    ],
  };
}
