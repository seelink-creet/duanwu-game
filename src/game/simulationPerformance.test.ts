import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ITEM_DEFINITION_BY_ID } from "./content";
import { createRect, getBoatMetrics } from "./layout";
import { createGameState, isItemNearBoatCatchZone, updateGameState } from "./simulation";
import type { GameState } from "./types";

describe("simulation mobile performance budgets", () => {
  it("keeps gameplay hot paths off linear item definition lookups", () => {
    const simulationSource = readSource("simulation.ts");
    const rendererSource = readSource("renderer.ts");

    expect(simulationSource).not.toContain("ITEM_DEFINITIONS.find");
    expect(rendererSource).not.toContain("ITEM_DEFINITIONS.find");
  });

  it("caps active falling items on mobile-sized screens", () => {
    const state = createGameState(390, 844, "endless");
    state.performanceTier = "low";
    state.nextLinkSpawnTime = Number.POSITIVE_INFINITY;

    for (let index = 0; index < 40; index += 1) {
      state.nextSpawnInMs = 0;
      updateGameState(state, 16, () => 0.5);
    }

    expect(countActiveFallingItems(state)).toBeLessThanOrEqual(6);
  });

  it("keeps LINK Bonus item pressure within the mobile budget", () => {
    const state = createGameState(390, 844, "endless");
    state.performanceTier = "low";
    state.nextLinkSpawnTime = Number.POSITIVE_INFINITY;
    state.linkBonusActive = true;
    state.linkBonusStartTime = 1_000;
    state.linkBonusEndTime = 6_000;
    state.linkBonusCooldownEndTime = 21_000;

    for (let index = 0; index < 40; index += 1) {
      state.nextSpawnInMs = 0;
      updateGameState(state, 16, () => 0.5);
    }

    expect(countActiveFallingItems(state)).toBeLessThanOrEqual(8);
    expect(state.items.every((item) =>
      ITEM_DEFINITION_BY_ID.get(item.definitionId)?.kind !== "bad",
    )).toBe(true);
  });

  it("caps transient float text and burst effects during rapid catches", () => {
    const state = createGameState(390, 844, "timed");
    state.performanceTier = "low";
    state.nextSpawnInMs = Number.POSITIVE_INFINITY;
    state.nextLinkSpawnTime = Number.POSITIVE_INFINITY;

    for (let index = 0; index < 30; index += 1) {
      addCatchableItem(state, "zongzi");
      updateGameState(state, 16, () => 0.5);
    }

    expect(state.floatTexts.length).toBeLessThanOrEqual(3);
    expect(state.bursts.length).toBeLessThanOrEqual(4);
  });

  it("keeps item and transient effect arrays stable across updates", () => {
    const state = createGameState(390, 844, "timed");
    state.nextSpawnInMs = Number.POSITIVE_INFINITY;
    state.nextLinkSpawnTime = Number.POSITIVE_INFINITY;
    state.nextBuffSpawnTime = Number.POSITIVE_INFINITY;
    state.items.push({
      id: state.nextId++,
      definitionId: "zongzi",
      x: state.width / 2,
      y: 120,
      size: 36,
      speed: 20,
      rotation: 0,
      spin: 0,
      wobble: 0,
      ageMs: 0,
    });
    state.floatTexts.push({
      id: state.nextId++,
      text: "+10",
      x: 100,
      y: 100,
      ageMs: 0,
      durationMs: 1_000,
      kind: "good",
    });
    state.bursts.push({
      id: state.nextId++,
      x: 100,
      y: 100,
      ageMs: 0,
      durationMs: 1_000,
      kind: "good",
    });
    const items = state.items;
    const floatTexts = state.floatTexts;
    const bursts = state.bursts;

    updateGameState(state, 16, () => 0.5);

    expect(state.items).toBe(items);
    expect(state.floatTexts).toBe(floatTexts);
    expect(state.bursts).toBe(bursts);
  });

  it("only treats falling items near the boat as collision candidates", () => {
    const state = createGameState(390, 844, "timed");
    const boat = getBoatMetrics(state.width, state.height, state.boatX);
    const farAbove = createRect(boat.x + boat.width / 2, boat.y - boat.height * 2, 24, 24);
    const nearBoat = createRect(boat.x + boat.width / 2, boat.y + boat.height * 0.5, 24, 24);

    expect(isItemNearBoatCatchZone(farAbove, boat)).toBe(false);
    expect(isItemNearBoatCatchZone(nearBoat, boat)).toBe(true);
  });
});

function countActiveFallingItems(state: GameState): number {
  let count = 0;
  for (const item of state.items) {
    if (!item.isDissolving) count += 1;
  }
  return count;
}

function addCatchableItem(state: GameState, definitionId: string): void {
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
}

function readSource(fileName: string): string {
  return readFileSync(new URL(fileName, import.meta.url), "utf8");
}
