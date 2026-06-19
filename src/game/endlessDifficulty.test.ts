import { describe, expect, it } from "vitest";
import {
  ENDLESS_DIFFICULTY_CONFIGS,
  createGameState,
  getEffectiveScore,
  getEndlessDifficulty,
  updateGameState,
} from "./simulation";
import { ITEM_DEFINITIONS } from "./content";
import { getBoatMetrics } from "./layout";

describe("endless difficulty configuration", () => {
  it("defines levels 1 to 9 and master with denser base parameters", () => {
    expect(ENDLESS_DIFFICULTY_CONFIGS.map((config) => config.id)).toEqual([
      1,
      2,
      3,
      4,
      5,
      6,
      7,
      8,
      9,
      "master",
    ]);
    expect(getEndlessDifficulty(0, 1)).toMatchObject({
      level: 1,
      label: "Lv.1",
      spawnIntervalMs: 450,
      speedMultiplier: 1.15,
      negativeRatio: 0.2,
      maxHealth: 10,
      scoreMultiplier: 1,
    });
    expect(getEndlessDifficulty(0, "master")).toMatchObject({
      level: 10,
      label: "大师",
      spawnIntervalMs: 200,
      speedMultiplier: 2.35,
      negativeRatio: 0.38,
      maxHealth: 1,
      scoreMultiplier: 2,
    });
  });

  it("applies time pressure while respecting hard caps", () => {
    const late = getEndlessDifficulty(180_000, 9);
    const masterLate = getEndlessDifficulty(180_000, "master");

    expect(late.spawnIntervalMs).toBeGreaterThanOrEqual(150);
    expect(late.speedMultiplier).toBeLessThanOrEqual(2.8);
    expect(late.negativeRatio).toBeLessThanOrEqual(0.45);
    expect(masterLate.spawnIntervalMs).toBeGreaterThanOrEqual(150);
    expect(masterLate.speedMultiplier).toBe(2.8);
    expect(masterLate.negativeRatio).toBeLessThanOrEqual(0.45);
  });

  it("creates master mode with one health and ends immediately on an unshielded bad hit", () => {
    const state = createGameState(390, 844, "endless", { endlessDifficulty: "master" });

    expect(state.health).toBe(1);
    expect(state.maxHealth).toBe(1);
    expect(state.endlessDifficultyId).toBe("master");

    catchItem(state, "bug");

    expect(state.health).toBe(0);
    expect(state.finished).toBe(true);
  });

  it("keeps master mode alive when shield blocks a bad item", () => {
    const state = createGameState(390, 844, "endless", { endlessDifficulty: "master" });
    catchItem(state, "buff_hudun");

    const boat = getBoatMetrics(state.width, state.height, state.boatX);
    state.items.push({
      id: state.nextId++,
      definitionId: "cloud",
      x: boat.x + boat.width * 0.5,
      y: boat.y - 10,
      size: 36,
      speed: 0,
      rotation: 0,
      spin: 0,
      wobble: 0,
      ageMs: 0,
    });

    updateGameState(state, 16, () => 0.5);

    expect(state.health).toBe(1);
    expect(state.finished).toBe(false);
    expect(state.items.some((item) => item.definitionId === "cloud" && item.isDissolving)).toBe(true);
  });

  it("uses the selected difficulty score multiplier for endless final score", () => {
    const state = createGameState(390, 844, "endless", { endlessDifficulty: 7 });
    state.score = 100;

    expect(getEffectiveScore(state)).toBe(160);
  });

  it("starts each endless difficulty with only two to three opening positive drops", () => {
    for (const difficulty of [1, 5, 9, "master"] as const) {
      const state = createGameState(390, 844, "endless", { endlessDifficulty: difficulty });
      state.nextSpawnInMs = Number.POSITIVE_INFINITY;
      state.nextLinkSpawnTime = Number.POSITIVE_INFINITY;

      updateGameState(state, 16, () => 0.99);

      expect(state.items).toHaveLength(3);
      expect(state.items.every((item) =>
        ITEM_DEFINITIONS.find((definition) => definition.id === item.definitionId)?.kind === "good",
      )).toBe(true);
    }
  });
});

function catchItem(state: ReturnType<typeof createGameState>, definitionId: string): void {
  const definition = ITEM_DEFINITIONS.find((item) => item.id === definitionId);
  expect(definition).toBeDefined();
  if (!definition) return;

  const boat = getBoatMetrics(state.width, state.height, state.boatX);
  state.items.push({
    id: state.nextId++,
    definitionId,
    x: boat.x + boat.width * 0.52,
    y: boat.y + boat.height * 0.54,
    size: 36,
    speed: 0,
    rotation: 0,
    spin: 0,
    wobble: 0,
    ageMs: 0,
  });

  updateGameState(state, 16, () => 0.5);
}
