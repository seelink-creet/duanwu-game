import { describe, expect, it } from "vitest";
import {
  RULE_SEEN_KEY,
  createRulesViewModel,
  markRulesSeen,
  readRulesSeen,
  shouldShowRulesBeforeStart,
} from "./rules";

function createMemoryStorage(seed?: Record<string, string>) {
  const values = new Map(Object.entries(seed ?? {}));
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
}

describe("rules seen state", () => {
  it("stores the first rules view in localStorage", () => {
    const storage = createMemoryStorage();

    expect(readRulesSeen(storage)).toBe(false);
    expect(shouldShowRulesBeforeStart(storage)).toBe(true);

    markRulesSeen(storage);

    expect(storage.getItem(RULE_SEEN_KEY)).toBe("true");
    expect(readRulesSeen(storage)).toBe(true);
    expect(shouldShowRulesBeforeStart(storage)).toBe(false);
  });
});

describe("rules modal copy", () => {
  it("keeps timed mode instructions short and mode specific", () => {
    const view = createRulesViewModel("timed");

    expect(view.title).toBe("20秒接福玩法");
    expect(view.lead).toContain("20秒内接得越多");
    expect(view.lead).toContain("小乌云和小病虫会扣福气");
    expect(view.groups.map((group) => group.title)).toEqual(["正向道具", "负面道具", "增益道具"]);
    expect(view.groups[0].itemIds).toEqual(["zongzi", "mugwort", "sachet", "rope"]);
    expect(view.groups[1].itemIds).toEqual(["cloud", "bug"]);
    expect(view.groups[2].itemIds).toEqual(["buff_x2", "buff_x3", "buff_speed", "buff_hudun", "buff_small"]);
  });

  it("keeps endless mode instructions focused on health and master mode", () => {
    const view = createRulesViewModel("endless");

    expect(view.title).toBe("无尽挑战玩法");
    expect(view.lead).toContain("安康值归零结束");
    expect(view.lead).toContain("大师模式只有 1 点安康值");
    expect(view.groups[1].description).toContain("扣安康值");
  });
});
