import type { BuffDurationSettings, GameSettings, SettingsPreset } from "./types";

export const GAME_SETTINGS_STORAGE_KEY = "duanwu_game_settings";

const MIN_BUFF_DURATION_MS = 3_000;
const MAX_BUFF_DURATION_MS = 20_000;
const MIN_ITEM_DENSITY_MULTIPLIER = 0.5;
const MAX_ITEM_DENSITY_MULTIPLIER = 1.5;
const MIN_NEGATIVE_ITEM_MULTIPLIER = 0;
const MAX_NEGATIVE_ITEM_MULTIPLIER = 1.5;
const MIN_SHRINK_SCALE = 0.1;
const MAX_SHRINK_SCALE = 0.5;

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  preset: "default",
  buffDurationsMs: {
    x2: 5_000,
    x3: 5_000,
    speed: 10_000,
    shield: 10_000,
    shrink: 8_000,
  },
  shrinkScale: 0.2,
  itemDensityMultiplier: 1,
  negativeItemMultiplier: 1,
};

export const EASY_GAME_SETTINGS: GameSettings = {
  preset: "easy",
  buffDurationsMs: {
    x2: 8_000,
    x3: 8_000,
    speed: 12_000,
    shield: 12_000,
    shrink: 10_000,
  },
  shrinkScale: 0.2,
  itemDensityMultiplier: 0.82,
  negativeItemMultiplier: 0.55,
};

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function cloneGameSettings(settings: GameSettings): GameSettings {
  return {
    preset: settings.preset,
    buffDurationsMs: { ...settings.buffDurationsMs },
    shrinkScale: settings.shrinkScale,
    itemDensityMultiplier: settings.itemDensityMultiplier,
    negativeItemMultiplier: settings.negativeItemMultiplier,
  };
}

export function normalizeGameSettings(value: unknown): GameSettings {
  if (!isRecord(value)) return cloneGameSettings(DEFAULT_GAME_SETTINGS);
  const preset = normalizePreset(value.preset);
  const base = preset === "easy"
    ? EASY_GAME_SETTINGS
    : preset === "default"
      ? DEFAULT_GAME_SETTINGS
      : DEFAULT_GAME_SETTINGS;
  const rawDurations = isRecord(value.buffDurationsMs) ? value.buffDurationsMs : {};
  return {
    preset,
    buffDurationsMs: normalizeBuffDurations(rawDurations, base.buffDurationsMs),
    shrinkScale: clampFinite(value.shrinkScale, MIN_SHRINK_SCALE, MAX_SHRINK_SCALE, base.shrinkScale),
    itemDensityMultiplier: clampFinite(
      value.itemDensityMultiplier,
      MIN_ITEM_DENSITY_MULTIPLIER,
      MAX_ITEM_DENSITY_MULTIPLIER,
      base.itemDensityMultiplier,
    ),
    negativeItemMultiplier: clampFinite(
      value.negativeItemMultiplier,
      MIN_NEGATIVE_ITEM_MULTIPLIER,
      MAX_NEGATIVE_ITEM_MULTIPLIER,
      base.negativeItemMultiplier,
    ),
  };
}

export function readGameSettings(storage: StorageLike = localStorage): GameSettings {
  try {
    const raw = storage.getItem(GAME_SETTINGS_STORAGE_KEY);
    if (!raw) return cloneGameSettings(DEFAULT_GAME_SETTINGS);
    return normalizeGameSettings(JSON.parse(raw));
  } catch {
    return cloneGameSettings(DEFAULT_GAME_SETTINGS);
  }
}

export function writeGameSettings(settings: GameSettings, storage: StorageLike = localStorage): void {
  const normalized = normalizeGameSettings(settings);
  try {
    storage.setItem(GAME_SETTINGS_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // Ignore storage errors in private browsing modes.
  }
}

function normalizePreset(value: unknown): SettingsPreset {
  if (value === "easy" || value === "custom" || value === "default") return value;
  return "default";
}

function normalizeBuffDurations(
  value: Record<string, unknown>,
  fallback: BuffDurationSettings,
): BuffDurationSettings {
  return {
    x2: clampFinite(value.x2, MIN_BUFF_DURATION_MS, MAX_BUFF_DURATION_MS, fallback.x2),
    x3: clampFinite(value.x3, MIN_BUFF_DURATION_MS, MAX_BUFF_DURATION_MS, fallback.x3),
    speed: clampFinite(value.speed, MIN_BUFF_DURATION_MS, MAX_BUFF_DURATION_MS, fallback.speed),
    shield: clampFinite(value.shield, MIN_BUFF_DURATION_MS, MAX_BUFF_DURATION_MS, fallback.shield),
    shrink: clampFinite(value.shrink, MIN_BUFF_DURATION_MS, MAX_BUFF_DURATION_MS, fallback.shrink),
  };
}

function clampFinite(value: unknown, min: number, max: number, fallback: number): number {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(min, Math.min(max, number));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
