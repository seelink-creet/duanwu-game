import { describe, expect, it } from "vitest";
import type { GameMode } from "./types";
import {
  CATALOG_ITEMS,
  HAS_PLAYED_ONCE_KEY,
  canOpenCatalog,
  createCatalogEntryState,
  readHasPlayedOnce,
  unlockCatalogAfterCompletedGame,
} from "./catalog";

function createMemoryStorage(seed?: Record<string, string>) {
  const values = new Map(Object.entries(seed ?? {}));
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    removeItem: (key: string) => {
      values.delete(key);
    },
  };
}

describe("catalog unlock state", () => {
  it("keeps the catalog entry hidden for a new player", () => {
    const storage = createMemoryStorage();

    expect(readHasPlayedOnce(storage)).toBe(false);
    expect(canOpenCatalog(storage)).toBe(false);
    expect(createCatalogEntryState(false)).toEqual({
      visible: false,
      label: "端午图鉴",
      hint: "已解锁",
    });
  });

  it("does not unlock when a game is only started but not completed", () => {
    const storage = createMemoryStorage();

    readHasPlayedOnce(storage);

    expect(storage.getItem(HAS_PLAYED_ONCE_KEY)).toBeNull();
    expect(createCatalogEntryState(readHasPlayedOnce(storage)).visible).toBe(false);
  });

  it("unlocks after completing timed mode", () => {
    const storage = createMemoryStorage();

    const result = unlockCatalogAfterCompletedGame("timed", storage);

    expect(result).toEqual({ hasPlayedOnce: true, unlockedNow: true });
    expect(storage.getItem(HAS_PLAYED_ONCE_KEY)).toBe("true");
    expect(createCatalogEntryState(readHasPlayedOnce(storage)).visible).toBe(true);
  });

  it("unlocks after completing endless mode", () => {
    const storage = createMemoryStorage();

    const result = unlockCatalogAfterCompletedGame("endless", storage);

    expect(result).toEqual({ hasPlayedOnce: true, unlockedNow: true });
    expect(storage.getItem(HAS_PLAYED_ONCE_KEY)).toBe("true");
  });

  it("keeps the catalog unlocked after refresh when localStorage is true", () => {
    const storage = createMemoryStorage({ [HAS_PLAYED_ONCE_KEY]: "true" });

    expect(readHasPlayedOnce(storage)).toBe(true);
    expect(canOpenCatalog(storage)).toBe(true);
    expect(createCatalogEntryState(readHasPlayedOnce(storage)).visible).toBe(true);
  });

  it("locks the catalog again after localStorage is cleared", () => {
    const storage = createMemoryStorage({ [HAS_PLAYED_ONCE_KEY]: "true" });

    storage.removeItem(HAS_PLAYED_ONCE_KEY);

    expect(readHasPlayedOnce(storage)).toBe(false);
    expect(canOpenCatalog(storage)).toBe(false);
  });

  it("supports only completed gameplay modes as unlock sources", () => {
    const modes: GameMode[] = ["timed", "endless"];

    expect(modes.every((mode) => unlockCatalogAfterCompletedGame(mode, createMemoryStorage()).hasPlayedOnce))
      .toBe(true);
  });
});

describe("catalog content", () => {
  it("contains only traditional positive festival items", () => {
    expect(CATALOG_ITEMS.map((item) => item.itemId)).toEqual([
      "zongzi",
      "mugwort",
      "sachet",
      "rope",
    ]);
    expect(CATALOG_ITEMS.map((item) => item.name)).toEqual([
      "粽子",
      "艾草",
      "香囊",
      "五彩绳",
    ]);
  });
});
