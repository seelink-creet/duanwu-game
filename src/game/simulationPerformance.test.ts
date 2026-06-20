import { describe, expect, it } from "vitest";
import { ITEM_DEFINITIONS } from "./content";
import { getBoatMetrics } from "./layout";
import { createGameState, updateGameState } from "./simulation";
import type { GameState } from "./types";

describe("simulation mobile performance budgets", () => {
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
      ITEM_DEFINITIONS.find((definition) => definition.id === item.definitionId)?.kind !== "bad",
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
});

function countActiveFallingItems(state: GameState): number {
  return state.items.filter((item) => !item.isDissolving).length;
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
