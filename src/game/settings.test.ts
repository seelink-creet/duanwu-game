import { describe, expect, it } from "vitest";
import {
  DEFAULT_GAME_SETTINGS,
  EASY_GAME_SETTINGS,
  GAME_SETTINGS_STORAGE_KEY,
  normalizeGameSettings,
  readGameSettings,
  writeGameSettings,
} from "./settings";

function createMemoryStorage(seed?: Record<string, string>) {
  const values = new Map(Object.entries(seed ?? {}));
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
}

describe("game settings", () => {
  it("uses shield 10s and shrink 8s as default buff durations", () => {
    expect(DEFAULT_GAME_SETTINGS.buffDurationsMs.shield).toBe(10_000);
    expect(DEFAULT_GAME_SETTINGS.buffDurationsMs.shrink).toBe(8_000);
    expect(DEFAULT_GAME_SETTINGS.shrinkScale).toBe(0.2);
    expect(DEFAULT_GAME_SETTINGS.itemDensityMultiplier).toBe(1);
    expect(DEFAULT_GAME_SETTINGS.negativeItemMultiplier).toBe(1);
  });

  it("provides an easy preset with fewer items and fewer negative drops", () => {
    expect(EASY_GAME_SETTINGS.preset).toBe("easy");
    expect(EASY_GAME_SETTINGS.itemDensityMultiplier).toBeLessThan(1);
    expect(EASY_GAME_SETTINGS.negativeItemMultiplier).toBeLessThan(1);
    expect(EASY_GAME_SETTINGS.buffDurationsMs.shield).toBeGreaterThanOrEqual(
      DEFAULT_GAME_SETTINGS.buffDurationsMs.shield,
    );
  });

  it("persists custom settings to localStorage", () => {
    const storage = createMemoryStorage();
    const custom = normalizeGameSettings({
      preset: "custom",
      buffDurationsMs: {
        ...DEFAULT_GAME_SETTINGS.buffDurationsMs,
        shield: 12_000,
        shrink: 9_000,
      },
      shrinkScale: 0.35,
      itemDensityMultiplier: 0.75,
      negativeItemMultiplier: 0.4,
    });

    writeGameSettings(custom, storage);

    expect(storage.getItem(GAME_SETTINGS_STORAGE_KEY)).toContain('"preset":"custom"');
    expect(readGameSettings(storage)).toEqual(custom);
  });

  it("normalizes invalid or out-of-range settings", () => {
    const settings = normalizeGameSettings({
      preset: "custom",
      buffDurationsMs: {
        x2: 1_000,
        x3: 60_000,
        speed: Number.NaN,
        shield: 9_500,
        shrink: 8_500,
      },
      shrinkScale: 0.02,
      itemDensityMultiplier: 9,
      negativeItemMultiplier: -4,
    });

    expect(settings.buffDurationsMs.x2).toBe(3_000);
    expect(settings.buffDurationsMs.x3).toBe(20_000);
    expect(settings.buffDurationsMs.speed).toBe(DEFAULT_GAME_SETTINGS.buffDurationsMs.speed);
    expect(settings.buffDurationsMs.shield).toBe(9_500);
    expect(settings.buffDurationsMs.shrink).toBe(8_500);
    expect(settings.shrinkScale).toBe(0.1);
    expect(settings.itemDensityMultiplier).toBe(1.5);
    expect(settings.negativeItemMultiplier).toBe(0);
  });
});
