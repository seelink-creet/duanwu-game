import type { ResultData } from "./types";
import { formatResultTitleLines } from "./typography";

export const LINK_EASTER_EGG_TITLE_LINES = ["Link祝您", "端午安康"] as const;

export interface ResultViewModel {
  isEndless: boolean;
  isLinkBonus: boolean;
  eyebrow: string;
  titleLines: string[];
  scoreLabel: string;
  showRank: boolean;
  rank: string;
  blessing: string;
  linkBonusText: string;
  hiddenBlessingText: string;
  showHomeButton: boolean;
  showChallengeEndlessButton: boolean;
}

export function createResultViewModel(result: ResultData): ResultViewModel {
  const isEndless = result.mode === "endless";
  const isLinkBonus = isEndless ? result.linkBonusCount > 0 : result.hasLinkBonus;
  return {
    isEndless,
    isLinkBonus,
    eyebrow: isEndless ? "无尽挑战" : "福气签",
    titleLines: isLinkBonus
      ? [...LINK_EASTER_EGG_TITLE_LINES]
      : formatResultTitleLines(isEndless ? "龙舟靠岸，福气已收" : result.title),
    scoreLabel: isEndless ? "本局福气值" : "福气值",
    showRank: isEndless || isLinkBonus,
    rank: result.title,
    blessing: result.blessing,
    linkBonusText: `${result.linkBonusCount} 次`,
    hiddenBlessingText: "福气满屏",
    showHomeButton: true,
    showChallengeEndlessButton: !isEndless,
  };
}
