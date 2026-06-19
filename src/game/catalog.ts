import type { GameMode } from "./types";

export const HAS_PLAYED_ONCE_KEY = "duanwu_has_played_once";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface CatalogEntryState {
  visible: boolean;
  label: string;
  hint: string;
}

export interface CatalogItem {
  itemId: "zongzi" | "mugwort" | "sachet" | "rope";
  name: string;
  description: string;
}

export const CATALOG_ITEMS: CatalogItem[] = [
  {
    itemId: "zongzi",
    name: "粽子",
    description:
      "端午食粽是最有代表性的习俗之一。粽叶包裹糯米，寓意团圆、安康，也承载着人们对节日和家人的祝福。",
  },
  {
    itemId: "mugwort",
    name: "艾草",
    description:
      "端午前后天气转热，民间有挂艾草、佩艾草的习俗。艾草常被视为驱虫避秽、祈求安康的节日象征。",
  },
  {
    itemId: "sachet",
    name: "香囊",
    description:
      "端午佩香囊是传统习俗之一。香囊中常放香草药材，既有清香，也寄托着避邪祈福、守护平安的愿望。",
  },
  {
    itemId: "rope",
    name: "五彩绳",
    description:
      "五彩绳又叫长命缕，常在端午系于手腕。五色丝线象征吉祥守护，寓意平安顺遂、好运常伴。",
  },
];

export function readHasPlayedOnce(storage: StorageLike = localStorage): boolean {
  try {
    return storage.getItem(HAS_PLAYED_ONCE_KEY) === "true";
  } catch {
    return false;
  }
}

export function canOpenCatalog(storage: StorageLike = localStorage): boolean {
  return readHasPlayedOnce(storage);
}

export function createCatalogEntryState(hasPlayedOnce: boolean): CatalogEntryState {
  return {
    visible: hasPlayedOnce,
    label: "端午图鉴",
    hint: "已解锁",
  };
}

export function unlockCatalogAfterCompletedGame(
  _mode: GameMode,
  storage: StorageLike = localStorage,
): { hasPlayedOnce: true; unlockedNow: boolean } {
  const unlockedNow = !readHasPlayedOnce(storage);
  if (unlockedNow) {
    try {
      storage.setItem(HAS_PLAYED_ONCE_KEY, "true");
    } catch {
      // Ignore storage errors in private browsing modes.
    }
  }
  return { hasPlayedOnce: true, unlockedNow };
}
