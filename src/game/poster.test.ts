import { describe, expect, it } from "vitest";
import { createPosterTextPlan, createResultPoster, selectPosterBackgroundKey } from "./poster";
import type { ResultData } from "./types";

describe("poster text plan", () => {
  it("keeps ordinary poster title when LINK bonus was not completed", () => {
    const result: ResultData = {
      mode: "timed",
      score: 40,
      title: "好运粽",
      blessing: "艾香入户，福气满屋",
      hasLinkBonus: false,
      linkBonusCount: 0,
    };

    const plan = createPosterTextPlan(result);

    expect(plan.isLinkBonus).toBe(false);
    expect(plan.titleLines).toEqual(["好运粽"]);
  });

  it("keeps ordinary timed poster title even when LINK bonus was completed", () => {
    const result: ResultData = {
      mode: "timed",
      score: 168,
      title: "端午福王",
      blessing: "好运上岸，福气进门",
      hasLinkBonus: true,
      linkBonusCount: 1,
    };

    const plan = createPosterTextPlan(result);

    expect(plan.isLinkBonus).toBe(false);
    expect(plan.titleLines).toEqual(["端午福王"]);
    expect(plan.lines).toEqual([]);
  });

  it("keeps ordinary endless challenge poster even when LINK Bonus was completed", () => {
    const result: ResultData = {
      mode: "endless",
      score: 388,
      title: "端午破浪者",
      blessing: "好运上岸，福气进门",
      elapsedMs: 91_000,
      hasLinkBonus: true,
      linkBonusCount: 2,
    };

    const plan = createPosterTextPlan(result);

    expect(plan.isLinkBonus).toBe(false);
    expect(plan.titleLines).toEqual(["端午破浪者"]);
    expect(plan.lines).toEqual([]);
  });

  it("does not draw long-press save prompts into generated poster images", async () => {
    const timedTexts = await collectPosterTexts({
      mode: "timed",
      score: 88,
      title: "端午福王",
      blessing: "粽有好运，舟到福来",
      hasLinkBonus: false,
      linkBonusCount: 0,
    });
    const endlessTexts = await collectPosterTexts({
      mode: "endless",
      score: 388,
      title: "端午破浪者",
      blessing: "好运上岸，福气进门",
      elapsedMs: 91_000,
      hasLinkBonus: true,
      linkBonusCount: 2,
    });

    expect(timedTexts).not.toContain("长按保存福气签");
    expect(endlessTexts).not.toContain("长按保存挑战图");
  });
});

describe("poster background selection", () => {
  it("selects one of the result background variants and reports the key", () => {
    const variants = {
      result_bg_01: {} as HTMLImageElement,
      result_bg_02: {} as HTMLImageElement,
      result_bg_03: {} as HTMLImageElement,
      result_bg_04: {} as HTMLImageElement,
    };

    expect(selectPosterBackgroundKey(variants, () => 0)).toBe("result_bg_01");
    expect(selectPosterBackgroundKey(variants, () => 0.74)).toBe("result_bg_03");
    expect(selectPosterBackgroundKey(variants, () => 0.999)).toBe("result_bg_04");
  });
});

async function collectPosterTexts(result: ResultData): Promise<string[]> {
  const drawnTexts: string[] = [];
  const previousDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
  const context = {
    fillText: (text: string) => drawnTexts.push(String(text)),
    strokeText: (text: string) => drawnTexts.push(String(text)),
    measureText: (text: string) => ({ width: [...String(text)].length * 30 }),
    drawImage: () => undefined,
    fillRect: () => undefined,
    strokeRect: () => undefined,
    save: () => undefined,
    restore: () => undefined,
  };
  const fakeDocument = {
    createElement: (tagName: string) => {
      expect(tagName).toBe("canvas");
      return {
        width: 0,
        height: 0,
        getContext: () => context,
        toBlob: (callback: (blob: Blob | null) => void) => {
          callback(new Blob(["poster"], { type: "image/png" }));
        },
      };
    },
  };

  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: fakeDocument,
  });
  try {
    await createResultPoster({} as HTMLImageElement, result);
    return drawnTexts;
  } finally {
    if (previousDocument) {
      Object.defineProperty(globalThis, "document", previousDocument);
    } else {
      Reflect.deleteProperty(globalThis, "document");
    }
  }
}
