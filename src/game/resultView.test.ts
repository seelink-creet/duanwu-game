import { describe, expect, it } from "vitest";
import { createResultViewModel, LINK_EASTER_EGG_TITLE_LINES } from "./resultView";
import type { ResultData } from "./types";

describe("result view model", () => {
  it("keeps the ordinary timed result title when LINK bonus was not completed", () => {
    const result: ResultData = {
      mode: "timed",
      score: 30,
      title: "小福粽",
      blessing: "粽有好运，舟到福来",
      hasLinkBonus: false,
      linkBonusCount: 0,
    };

    expect(createResultViewModel(result).titleLines).toEqual(["小福粽"]);
  });

  it("shows the home button on timed results", () => {
    const result: ResultData = {
      mode: "timed",
      score: 60,
      title: "好运粽",
      blessing: "艾香入户，福气满屋",
      hasLinkBonus: false,
      linkBonusCount: 0,
    };

    const view = createResultViewModel(result) as ReturnType<typeof createResultViewModel> & {
      showHomeButton?: boolean;
      showChallengeEndlessButton?: boolean;
    };

    expect(view.showHomeButton).toBe(true);
    expect(view.showChallengeEndlessButton).toBe(true);
  });

  it("uses the LINK easter egg title when LINK bonus was completed", () => {
    const result: ResultData = {
      mode: "timed",
      score: 188,
      title: "天选粽子王",
      blessing: "端午安康，百事顺遂",
      hasLinkBonus: true,
      linkBonusCount: 1,
    };

    expect(createResultViewModel(result).titleLines).toEqual(LINK_EASTER_EGG_TITLE_LINES);
    expect(createResultViewModel(result).showRank).toBe(true);
  });

  it("uses the LINK easter egg title for endless results after LINK Bonus has started", () => {
    const result: ResultData = {
      mode: "endless",
      score: 520,
      title: "端午破浪者",
      blessing: "好运上岸，福气进门",
      elapsedMs: 96_000,
      hasLinkBonus: false,
      linkBonusCount: 2,
    };

    const view = createResultViewModel(result);

    expect(view.titleLines).toEqual(LINK_EASTER_EGG_TITLE_LINES);
    expect(view.linkBonusText).toBe("2 次");
  });

  it("keeps the ordinary endless result title without LINK Bonus", () => {
    const result: ResultData = {
      mode: "endless",
      score: 120,
      title: "接福小能手",
      blessing: "粽有好运，舟到福来",
      elapsedMs: 45_000,
      hasLinkBonus: false,
      linkBonusCount: 0,
    };

    expect(createResultViewModel(result).titleLines).toEqual(["龙舟靠岸，", "福气已收"]);
  });
});
