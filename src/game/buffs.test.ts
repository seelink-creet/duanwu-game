import { describe, expect, it } from "vitest";
import { BACKGROUND_URLS, BOAT_CONFIG, ITEM_DEFINITIONS } from "./content";
import { getBoatMetrics, getCharacterCollisionRects } from "./layout";
import {
  createGameState,
  getActiveBoatScale,
  getActiveSpawnMultiplier,
  getActiveStatusLabels,
  updateGameState,
} from "./simulation";
import { DEFAULT_GAME_SETTINGS } from "./settings";
import type { GameEvent, GameState } from "./types";

describe("buff resources", () => {
  it("declares buff item definitions, shield art, and poster background variants", () => {
    const definitions = new Map(ITEM_DEFINITIONS.map((item) => [item.id, item]));

    expect(definitions.get("buff_x2")).toMatchObject({ kind: "buff", buffType: "x2" });
    expect(definitions.get("buff_x3")).toMatchObject({ kind: "buff", buffType: "x3" });
    expect(definitions.get("buff_speed")).toMatchObject({ kind: "buff", buffType: "speed" });
    expect(definitions.get("buff_hudun")).toMatchObject({ kind: "buff", buffType: "shield" });
    expect(definitions.get("buff_small")).toMatchObject({ kind: "buff", buffType: "shrink" });
    expect(definitions.get("buff_x2")?.source.w).toBeLessThanOrEqual(32);
    expect(definitions.get("buff_x2")?.source.h).toBeLessThanOrEqual(32);
    expect(definitions.get("buff_x3")?.source.w).toBeLessThanOrEqual(32);
    expect(definitions.get("buff_x3")?.source.h).toBeLessThanOrEqual(32);
    expect(definitions.get("buff_speed")?.source.w).toBeLessThanOrEqual(32);
    expect(definitions.get("buff_speed")?.source.h).toBeLessThanOrEqual(32);
    expect(definitions.get("buff_hudun")?.source.w).toBeLessThanOrEqual(32);
    expect(definitions.get("buff_hudun")?.source.h).toBeLessThanOrEqual(32);
    expect(definitions.get("buff_small")?.source.w).toBeLessThanOrEqual(32);
    expect(definitions.get("buff_small")?.source.h).toBeLessThanOrEqual(32);
    expect(definitions.get("buff_small")?.label).toBe("福舟变小");
    expect((BOAT_CONFIG as { shieldImageUrl?: string }).shieldImageUrl).toContain("boat_atlas.png");
    expect(Object.keys((BACKGROUND_URLS as { resultVariants?: Record<string, string> }).resultVariants ?? {}))
      .toEqual(["result_bg_01", "result_bg_02", "result_bg_03", "result_bg_04"]);
  });
});

describe("spawn multiplier buffs", () => {
  it("keeps X2 active for 5 seconds and then restores X1", () => {
    const state = createGameState(390, 844, "timed");

    catchItem(state, "buff_x2");

    expect(getActiveSpawnMultiplier(state)).toBe(2);
    expect(getActiveStatusLabels(state)).toContain("福气 X2 5s");

    updateGameState(state, 4_999, () => 0.5);
    expect(getActiveSpawnMultiplier(state)).toBe(2);

    updateGameState(state, 2, () => 0.5);
    expect(getActiveSpawnMultiplier(state)).toBe(1);
  });

  it("keeps X3 higher priority than X2 without multiplicative stacking", () => {
    const state = createGameState(390, 844, "timed");

    catchItem(state, "buff_x2");
    expect(getActiveSpawnMultiplier(state)).toBe(2);

    catchItem(state, "buff_x3");
    expect(getActiveSpawnMultiplier(state)).toBe(3);

    updateGameState(state, 1_000, () => 0.5);
    catchItem(state, "buff_x2");

    expect(getActiveSpawnMultiplier(state)).toBe(3);
    expect(getActiveStatusLabels(state)).toContain("福气 X3 5s");
  });

  it("upgrades LINK Bonus plus X2 or X3 to X5 and never exceeds X5", () => {
    const state = createGameState(390, 844, "endless");

    catchItem(state, "buff_x2");
    catchItem(state, "letter_l");
    catchItem(state, "letter_i");
    catchItem(state, "letter_n");
    catchItem(state, "letter_k");

    expect(getActiveSpawnMultiplier(state)).toBe(5);
    expect(getActiveStatusLabels(state)).toContain("福气爆发 X5 5s");

    catchItem(state, "buff_x3");
    expect(getActiveSpawnMultiplier(state)).toBe(5);

    updateGameState(state, 5_001, () => 0.5);
    expect(getActiveSpawnMultiplier(state)).toBe(1);
  });
});

describe("speed buff", () => {
  it("doubles falling speed and increases boat easing while active for 10 seconds", () => {
    const normal = createGameState(390, 844, "timed");
    const boosted = createGameState(390, 844, "timed");
    normal.nextSpawnInMs = Number.POSITIVE_INFINITY;
    boosted.nextSpawnInMs = Number.POSITIVE_INFINITY;

    catchItem(boosted, "buff_speed");
    addLooseItem(normal, "zongzi", { x: 24, y: 24, speed: 100 });
    addLooseItem(boosted, "zongzi", { x: 24, y: 24, speed: 100 });
    normal.boatTargetX = normal.boatX + 120;
    boosted.boatTargetX = boosted.boatX + 120;

    updateGameState(normal, 1_000, () => 0.5);
    updateGameState(boosted, 1_000, () => 0.5);

    expect(boosted.items[0].y - 24).toBeGreaterThan((normal.items[0].y - 24) * 1.8);
    expect(boosted.boatX - 195).toBeGreaterThan(normal.boatX - 195);
    expect(getActiveStatusLabels(boosted)).toContain("疾风接福 9s");

    updateGameState(boosted, 9_001, () => 0.5);
    expect(getActiveStatusLabels(boosted).some((label) => label.startsWith("疾风接福"))).toBe(false);
  });
});

describe("shield buff", () => {
  it("keeps shield active for 10 seconds and blocks bad items without health loss", () => {
    const state = createGameState(390, 844, "endless");
    state.nextSpawnInMs = Number.POSITIVE_INFINITY;

    catchItem(state, "buff_hudun");
    expect((state as { shieldActive?: boolean }).shieldActive).toBe(true);
    expect(getActiveStatusLabels(state)).toContain("艾草护盾 10s");

    const boat = getBoatMetrics(state.width, state.height, state.boatX);
    addLooseItem(state, "bug", {
      x: boat.x + boat.width * 0.5,
      y: boat.y - 10,
      speed: 0,
    });
    addLooseItem(state, "zongzi", {
      x: boat.x + boat.width * 0.52,
      y: boat.y + boat.height * 0.54,
      speed: 0,
    });

    updateGameState(state, 16, () => 0.5);

    expect(state.health).toBe(10);
    expect(state.score).toBe(10);
    expect(state.finished).toBe(false);
    expect(state.items.some((item) => item.definitionId === "bug" && item.isDissolving)).toBe(true);

    updateGameState(state, state.shieldEndTime - state.elapsedMs - 1, () => 0.5);
    expect((state as { shieldActive?: boolean }).shieldActive).toBe(true);

    updateGameState(state, 2, () => 0.5);
    expect((state as { shieldActive?: boolean }).shieldActive).toBe(false);
  });
});

describe("shrink buff", () => {
  it("shrinks the boat and character catch area to one fifth for 8 seconds", () => {
    const state = createGameState(390, 844, "timed");
    state.nextSpawnInMs = Number.POSITIVE_INFINITY;

    catchItem(state, "buff_small");

    expect((state as { shrinkActive?: boolean }).shrinkActive).toBe(true);
    expect(getActiveStatusLabels(state)).toContain("福舟变小 8s");
    expect(getActiveBoatScale(state)).toBe(0.2);

    const normalRects = getCharacterCollisionRects(state.width, state.height, state.boatX, 1);
    const shrunkenRects = getCharacterCollisionRects(state.width, state.height, state.boatX, 0.2);
    expect(shrunkenRects[1].width).toBeCloseTo(normalRects[1].width * 0.2, 5);
    expect(shrunkenRects[1].height).toBeCloseTo(normalRects[1].height * 0.2, 5);

    addLooseItemAtRectCenter(state, "zongzi", normalRects[1], 8);
    updateGameState(state, 16, () => 0.5);
    expect(state.score).toBe(0);
    state.items.length = 0;

    addLooseItemAtRectCenter(state, "zongzi", shrunkenRects[1], 8);
    updateGameState(state, 16, () => 0.5);
    expect(state.score).toBe(10);

    updateGameState(state, state.shrinkEndTime - state.elapsedMs + 1, () => 0.5);
    expect((state as { shrinkActive?: boolean }).shrinkActive).toBe(false);
  });

  it("uses the configured shrink scale for the active boat scale", () => {
    const state = createGameState(390, 844, "timed", {
      settings: {
        ...DEFAULT_GAME_SETTINGS,
        buffDurationsMs: { ...DEFAULT_GAME_SETTINGS.buffDurationsMs },
        preset: "custom",
        shrinkScale: 0.35,
      },
    });
    state.nextSpawnInMs = Number.POSITIVE_INFINITY;

    catchItem(state, "buff_small");

    expect(getActiveBoatScale(state)).toBe(0.35);
  });
});

function catchItem(state: GameState, definitionId: string): GameEvent[] {
  const definition = ITEM_DEFINITIONS.find((item) => item.id === definitionId);
  expect(definition).toBeDefined();
  if (!definition) return [];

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

  return updateGameState(state, 16, () => 0.5);
}

function addLooseItem(
  state: GameState,
  definitionId: string,
  overrides: Partial<Pick<GameState["items"][number], "x" | "y" | "speed" | "size">> = {},
): void {
  state.items.push({
    id: state.nextId++,
    definitionId,
    x: overrides.x ?? 32 + state.items.length * 36,
    y: overrides.y ?? 96,
    size: overrides.size ?? 36,
    speed: overrides.speed ?? 0,
    rotation: 0,
    spin: 0,
    wobble: 0,
    ageMs: 0,
  });
}

function addLooseItemAtRectCenter(
  state: GameState,
  definitionId: string,
  rect: ReturnType<typeof getCharacterCollisionRects>[number],
  size: number,
): void {
  addLooseItem(state, definitionId, {
    x: rect.x + rect.width / 2,
    y: rect.y + rect.height / 2 - size / 2,
    size,
    speed: 0,
  });
}
