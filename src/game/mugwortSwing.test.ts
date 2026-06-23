import { describe, expect, it } from "vitest";
import { ITEM_DEFINITIONS } from "./content";
import { getBoatMetrics } from "./layout";
import { createGameState, triggerMugwortSwing, updateGameState } from "./simulation";
import type { GameState } from "./types";

describe("mugwort swing", () => {
  it("adds three swing charges per caught mugwort and caps at five mugworts", () => {
    const state = createGameState(390, 844, "timed");
    state.nextSpawnInMs = Number.POSITIVE_INFINITY;

    catchItem(state, "mugwort");
    expect(state.mugwortSwingCharges).toBe(3);

    for (let index = 0; index < 6; index += 1) {
      catchItem(state, "mugwort");
    }

    expect(state.mugwortSwingCharges).toBe(15);
  });

  it("spends one charge, runs for 0.5s, and does not stack while already swinging", () => {
    const state = createGameState(390, 844, "timed");
    state.nextSpawnInMs = Number.POSITIVE_INFINITY;
    catchItem(state, "mugwort");

    const events = triggerMugwortSwing(state);

    expect(state.mugwortSwingCharges).toBe(2);
    expect(state.mugwortSwingActive).toBe(true);
    expect(state.mugwortSwingEndTime - state.mugwortSwingStartTime).toBe(500);
    expect(events).toEqual([
      expect.objectContaining({
        type: "mugwort_swing",
        remainingCharges: 2,
      }),
    ]);

    expect(triggerMugwortSwing(state)).toEqual([]);
    expect(state.mugwortSwingCharges).toBe(2);

    updateGameState(state, 501, () => 0.5);
    expect(state.mugwortSwingActive).toBe(false);
  });

  it("dissolves clouds and bugs in the upper 180 degree arc without touching other items", () => {
    const state = createGameState(390, 844, "endless");
    state.nextSpawnInMs = Number.POSITIVE_INFINITY;
    catchItem(state, "mugwort");
    const boat = getBoatMetrics(state.width, state.height, state.boatX);
    const centerX = boat.x + boat.width / 2;
    const centerY = boat.y + boat.height * 0.5;

    addLooseItem(state, "cloud", { x: centerX - 58, y: centerY - 82 });
    addLooseItem(state, "bug", { x: centerX + 48, y: centerY - 70 });
    addLooseItem(state, "zongzi", { x: centerX, y: centerY - 76 });
    addLooseItem(state, "cloud", { x: centerX, y: centerY + 95 });

    const events = triggerMugwortSwing(state);

    expect(events).toContainEqual(expect.objectContaining({ type: "mugwort_swing", clearedBadItemCount: 2 }));
    expect(state.items.find((item) => item.definitionId === "cloud" && item.y < centerY)?.isDissolving).toBe(true);
    expect(state.items.find((item) => item.definitionId === "bug")?.isDissolving).toBe(true);
    expect(state.items.find((item) => item.definitionId === "zongzi")?.isDissolving).toBeFalsy();
    expect(state.items.find((item) => item.definitionId === "cloud" && item.y > centerY)?.isDissolving).toBeFalsy();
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
