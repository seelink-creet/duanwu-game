import { describe, expect, it } from "vitest";
import {
  readEndlessDifficultySelection,
  readEndlessRecord,
  updateEndlessRecord,
  writeEndlessDifficultySelection,
} from "./storage";

function createMemoryStorage(seed?: string) {
  const values = new Map<string, string>();
  if (seed) values.set("duanwu-endless-record", seed);
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
}

function createStorageWithValues(seed?: Record<string, string>) {
  const values = new Map(Object.entries(seed ?? {}));
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
}

describe("endless record storage", () => {
  it("keeps the best endless score and survival time independently", () => {
    const storage = createMemoryStorage(JSON.stringify({ bestScore: 50, bestTimeMs: 45_000 }));

    const result = updateEndlessRecord(40, 61_000, storage);

    expect(result.record).toEqual({ bestScore: 50, bestTimeMs: 61_000 });
    expect(result.isNewRecord).toBe(true);
    expect(readEndlessRecord(storage)).toEqual({ bestScore: 50, bestTimeMs: 61_000 });
  });

  it("does not mark lower results as a new record", () => {
    const storage = createMemoryStorage(JSON.stringify({ bestScore: 50, bestTimeMs: 45_000 }));

    const result = updateEndlessRecord(30, 20_000, storage);

    expect(result.record).toEqual({ bestScore: 50, bestTimeMs: 45_000 });
    expect(result.isNewRecord).toBe(false);
  });

  it("keeps best records separated by endless difficulty", () => {
    const storage = createStorageWithValues();

    updateEndlessRecord(100, 30_000, storage, 1);
    updateEndlessRecord(10, 8_000, storage, "master");

    expect(readEndlessRecord(storage, 1)).toEqual({ bestScore: 100, bestTimeMs: 30_000 });
    expect(readEndlessRecord(storage, "master")).toEqual({ bestScore: 10, bestTimeMs: 8_000 });
  });
});

describe("endless difficulty selection storage", () => {
  it("defaults to level 1 and persists the last selected difficulty", () => {
    const storage = createStorageWithValues();

    expect(readEndlessDifficultySelection(storage)).toBe(1);

    writeEndlessDifficultySelection("master", storage);
    expect(readEndlessDifficultySelection(storage)).toBe("master");
  });

  it("falls back to level 1 for invalid stored difficulty values", () => {
    const storage = createStorageWithValues({ duanwu_endless_difficulty: "99" });

    expect(readEndlessDifficultySelection(storage)).toBe(1);
  });
});
