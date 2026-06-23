import { describe, expect, it } from "vitest";
import { ITEM_DEFINITIONS } from "./content";
import { getBoatMetrics } from "./layout";
import { createGameState, triggerRopeAbsorb, updateGameState } from "./simulation";
import type { GameState } from "./types";

describe("rope absorb", () => {
  it("adds one absorb charge per caught rope and caps at five ropes", () => {
    const state = createGameState(390, 844, "timed");
    state.nextSpawnInMs = Number.POSITIVE_INFINITY;

    for (let index = 0; index < 7; index += 1) {
      catchItem(state, "rope");
    }

    expect(state.ropeAbsorbCharges).toBe(5);
  });

  it("spends one charge, runs a short absorb animation, and does not stack while active", () => {
    const state = createGameState(390, 844, "timed");
    state.nextSpawnInMs = Number.POSITIVE_INFINITY;
    catchItem(state, "rope");

    const events = triggerRopeAbsorb(state);

    expect(state.ropeAbsorbCharges).toBe(0);
    expect(state.ropeAbsorbActive).toBe(true);
    expect(state.ropeAbsorbEndTime - state.ropeAbsorbStartTime).toBe(650);
    expect(events).toEqual([
      expect.objectContaining({
        type: "rope_absorb",
        absorbedItemCount: expect.any(Number),
        remainingCharges: 0,
      }),
    ]);

    expect(triggerRopeAbsorb(state)).toEqual([]);
    updateGameState(state, 651, () => 0.5);
    expect(state.ropeAbsorbActive).toBe(false);
  });

  it("absorbs positive items on screen without absorbing bad items or buff items", () => {
    const state = createGameState(390, 844, "endless");
    state.nextSpawnInMs = Number.POSITIVE_INFINITY;
    catchItem(state, "rope");
    const beforeScore = state.score;

    addLooseItem(state, "zongzi", { x: 70, y: 160 });
    addLooseItem(state, "mugwort", { x: 310, y: 220 });
    addLooseItem(state, "cloud", { x: 180, y: 210 });
    addLooseItem(state, "buff_x2", { x: 220, y: 250 });

    const events = triggerRopeAbsorb(state);

    expect(events).toContainEqual(expect.objectContaining({ type: "rope_absorb", absorbedItemCount: 2 }));
    expect(state.score).toBe(beforeScore + 25);
    expect(state.mugwortSwingCharges).toBe(3);
    expect(state.items.find((item) => item.definitionId === "zongzi")?.isDissolving).toBe(true);
    expect(state.items.find((item) => item.definitionId === "mugwort" && item.y === 220)?.isDissolving).toBe(true);
    expect(state.items.find((item) => item.definitionId === "cloud")?.isDissolving).toBeFalsy();
    expect(state.items.find((item) => item.definitionId === "buff_x2")?.isDissolving).toBeFalsy();
    expect(state.health).toBe(10);
  });
});

function catchItem(state: GameState, definitionId: string): void {
  const boat = getBoatMetrics(state.width, state.height, state.boatX);
  addLooseItem(state, definitionId, {
    x: boat.x + boat.width * 0.52,
    y: boat.y + boat.height * 0.54,
  });
  updateGameState(state, 16, () => 0.5);
}

function addLooseItem(
  state: GameState,
  definitionId: string,
  overrides: Partial<Pick<GameState["items"][number], "x" | "y" | "speed" | "size">> = {},
): void {
  expect(ITEM_DEFINITIONS.some((item) => item.id === definitionId)).toBe(true);
  state.items.push({
    id: state.nextId++,
    definitionId,
    x: overrides.x ?? 30,
    y: overrides.y ?? 96,
    size: overrides.size ?? 36,
    speed: overrides.speed ?? 0,
    rotation: 0,
    spin: 0,
    wobble: 0,
    ageMs: 0,
  });
}
