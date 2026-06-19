import { describe, expect, it } from "vitest";
import { BOAT_CONFIG, ITEM_DEFINITIONS, GAME_DURATION_MS } from "./content";
import { getBoatMetrics, getBoatSize } from "./layout";
import { getTitleForScore } from "./results";
import {
  createGameState,
  getEndlessDifficulty,
  getItemWeightStats,
  getTimeLeftSeconds,
  setBoatTarget,
  updateGameState,
} from "./simulation";
import type { GameEvent } from "./types";

describe("score titles", () => {
  it("maps configured score bands", () => {
    expect(getTitleForScore(0)).toBe("小福粽");
    expect(getTitleForScore(30)).toBe("小福粽");
    expect(getTitleForScore(31)).toBe("好运粽");
    expect(getTitleForScore(61)).toBe("满福龙舟手");
    expect(getTitleForScore(91)).toBe("端午福王");
    expect(getTitleForScore(121)).toBe("天选粽子王");
  });
});

describe("item weights", () => {
  it("keeps positive item weight higher than negative item weight", () => {
    const stats = getItemWeightStats();
    expect(stats.good).toBeGreaterThan(stats.bad);
  });
});

describe("game timer", () => {
  it("emits countdown events and finishes at 20 seconds", () => {
    const state = createGameState(390, 844, "timed");
    const emitted: number[] = [];
    let finished = false;

    expect(GAME_DURATION_MS).toBe(20_000);
    for (let elapsed = 0; elapsed < GAME_DURATION_MS; elapsed += 1000) {
      const events = updateGameState(state, 1000, () => 0.5);
      emitted.push(...events.filter((event) => event.type === "countdown").map((event) => event.second));
      finished = finished || events.some((event) => event.type === "finished");
    }

    expect(emitted).toEqual([3, 2, 1]);
    expect(finished).toBe(true);
    expect(getTimeLeftSeconds(state)).toBe(0);
  });

  it("does not finish endless mode on the timed-mode timer", () => {
    const state = createGameState(390, 844, "endless");

    const events = updateGameState(state, GAME_DURATION_MS + 1000, () => 0.5);

    expect(state.finished).toBe(false);
    expect(state.health).toBe(10);
    expect(events.some((event) => event.type === "finished")).toBe(false);
  });
});

describe("LINK letters", () => {
  it("marks a collected letter and tolerates duplicate catches", () => {
    const state = createGameState(390, 844, "timed");

    catchItem(state, "letter_l");
    expect(state.linkLettersCollected).toMatchObject({
      L: true,
      I: false,
      N: false,
      K: false,
    });
    expect(state.score).toBe(20);
    expect(state.hasLinkBonus).toBe(false);

    catchItem(state, "letter_l");
    expect(state.linkLettersCollected.L).toBe(true);
    expect(state.score).toBe(40);
    expect(state.linkBonusCount).toBe(0);
  });

  it("adds timed LINK letter points and the +88 completion bonus", () => {
    const state = createGameState(390, 844, "timed");

    catchItem(state, "letter_l");
    catchItem(state, "letter_i");
    catchItem(state, "letter_n");
    const events = catchItem(state, "letter_k");

    expect(state.score).toBe(20 * 4 + 88);
    expect(state.hasLinkBonus).toBe(true);
    expect(state.linkBonusCount).toBe(1);
    expect(state.linkLettersCollected).toEqual({ L: true, I: true, N: true, K: true });
    expect(events.some((event) => event.type === "link_bonus_complete")).toBe(true);
  });

  it("adds endless LINK bonus, heals one health, and keeps letters lit during the active bonus", () => {
    const state = createGameState(390, 844, "endless");
    state.health = 9;

    catchItem(state, "letter_l");
    catchItem(state, "letter_i");
    catchItem(state, "letter_n");
    const events = catchItem(state, "letter_k");

    expect(state.score).toBe(20 * 4 + 188);
    expect(state.health).toBe(10);
    expect(state.maxHealth).toBe(10);
    expect(state.hasLinkBonus).toBe(true);
    expect(state.linkBonusCount).toBe(1);
    expect(state.linkLettersCollected).toEqual({ L: true, I: true, N: true, K: true });
    expect((state as { linkBonusActive?: boolean }).linkBonusActive).toBe(true);
    expect(events.some((event) => event.type === "link_bonus_complete")).toBe(true);
  });

  it("does not spawn the first endless LINK letter before 10 seconds", () => {
    const state = createGameState(390, 844, "endless");
    state.nextSpawnInMs = Number.POSITIVE_INFINITY;

    let events = updateGameState(state, 9_999, () => 0);

    expect(events.some((event) => event.type === "link_letter_spawn")).toBe(false);
    expect(state.items.some((item) => item.definitionId.startsWith("letter_"))).toBe(false);

    events = updateGameState(state, 1, () => 0);

    expect(events.some((event) => event.type === "link_letter_spawn")).toBe(true);
    expect(state.items.some((item) => item.definitionId === "letter_l")).toBe(true);
  });

  it("spawns only missing endless LINK letters and reschedules a missed letter after 8 to 12 seconds", () => {
    const state = createGameState(390, 844, "endless");
    state.nextSpawnInMs = Number.POSITIVE_INFINITY;
    state.linkLettersCollected.L = true;
    state.nextLinkSpawnTime = 10_000;

    updateGameState(state, 9_999, () => 0);
    updateGameState(state, 1, () => 0);

    expect(state.items.some((item) => item.definitionId === "letter_l")).toBe(false);
    expect(state.items.some((item) => item.definitionId === "letter_i")).toBe(true);

    const missedLetter = state.items.find((item) => item.definitionId === "letter_i");
    expect(missedLetter).toBeDefined();
    if (!missedLetter) return;
    missedLetter.y = state.height + missedLetter.size + 8;
    const missStart = state.elapsedMs;

    updateGameState(state, 16, () => 0);

    expect(state.linkLettersCollected.I).toBe(false);
    expect(state.nextLinkSpawnTime).toBeGreaterThanOrEqual(state.elapsedMs + 8_000);
    expect(state.nextLinkSpawnTime).toBeLessThanOrEqual(state.elapsedMs + 12_000);
    expect(state.nextLinkSpawnTime).toBeLessThan(missStart + 15_000);
  });

  it("starts the endless LINK Bonus state when all four letters are collected", () => {
    const state = createGameState(390, 844, "endless");
    state.health = 9;

    catchItem(state, "letter_l");
    catchItem(state, "letter_i");
    catchItem(state, "letter_n");
    const events = catchItem(state, "letter_k");

    expect((state as { linkBonusActive?: boolean }).linkBonusActive).toBe(true);
    expect((state as { linkBonusStartTime?: number }).linkBonusStartTime).toBe(state.elapsedMs);
    expect((state as { linkBonusEndTime?: number }).linkBonusEndTime).toBe(state.elapsedMs + 5_000);
    expect((state as { linkBonusCooldownEndTime?: number }).linkBonusCooldownEndTime).toBe(state.elapsedMs + 20_000);
    expect(state.score).toBe(20 * 4 + 188);
    expect(state.health).toBe(10);
    expect(state.linkBonusCount).toBe(1);
    expect(events.some((event) => event.type === "link_bonus_complete")).toBe(true);
    expect(events.some((event) => (event as { type: string }).type === "link_bonus_start")).toBe(true);
  });

  it("dissolves bad items when endless LINK Bonus starts without changing score or health", () => {
    const state = createGameState(390, 844, "endless");
    state.health = 8;
    addLooseItem(state, "cloud");
    addLooseItem(state, "bug");

    catchItem(state, "letter_l");
    catchItem(state, "letter_i");
    catchItem(state, "letter_n");
    const events = catchItem(state, "letter_k");

    expect(state.health).toBe(9);
    expect(state.score).toBe(20 * 4 + 188);
    expect(state.items.filter((item) => item.definitionId === "cloud" || item.definitionId === "bug"))
      .toHaveLength(2);
    expect(state.items.every((item) =>
      item.definitionId === "cloud" || item.definitionId === "bug"
        ? (item as { isDissolving?: boolean }).isDissolving === true
        : true,
    )).toBe(true);
    expect(events.some((event) =>
      (event as { type: string; clearedBadItemCount?: number }).type === "link_bonus_clear_bad_items" &&
      (event as { clearedBadItemCount?: number }).clearedBadItemCount === 2,
    )).toBe(true);
  });

  it("spawns only positive items at roughly double frequency during endless LINK Bonus", () => {
    const state = createGameState(390, 844, "endless");
    state.nextSpawnInMs = 0;
    state.nextLinkSpawnTime = Number.POSITIVE_INFINITY;
    Object.assign(state, {
      linkBonusActive: true,
      linkBonusStartTime: 1_000,
      linkBonusEndTime: 6_000,
      linkBonusCooldownEndTime: 21_000,
    });

    updateGameState(state, 1_000, () => 0);

    const spawnedDefinitions = state.items.map((item) =>
      ITEM_DEFINITIONS.find((definition) => definition.id === item.definitionId),
    );
    expect(spawnedDefinitions.length).toBeGreaterThanOrEqual(3);
    expect(spawnedDefinitions.every((definition) => definition?.kind === "good")).toBe(true);
    expect(state.items).toHaveLength(Math.min(state.items.length, 20));
    expect(state.nextSpawnInMs).toBeGreaterThanOrEqual(0);
  });

  it("ends endless LINK Bonus after 5 seconds and restores bad spawns after the 0.5 second buffer", () => {
    const state = createGameState(390, 844, "endless");
    state.nextSpawnInMs = 0;
    state.nextLinkSpawnTime = Number.POSITIVE_INFINITY;
    state.linkLettersCollected = { L: true, I: true, N: true, K: true };
    Object.assign(state, {
      linkBonusActive: true,
      linkBonusStartTime: 0,
      linkBonusEndTime: 5_000,
      linkBonusCooldownEndTime: 20_000,
    });

    const endEvents = updateGameState(state, 5_001, () => 0);

    expect((state as { linkBonusActive?: boolean }).linkBonusActive).toBe(false);
    expect(state.linkLettersCollected).toEqual({ L: false, I: false, N: false, K: false });
    expect(endEvents.some((event) => (event as { type: string }).type === "link_bonus_end")).toBe(true);
    expect(state.items.every((item) =>
      ITEM_DEFINITIONS.find((definition) => definition.id === item.definitionId)?.kind !== "bad",
    )).toBe(true);

    state.items = [];
    state.nextSpawnInMs = 0;
    updateGameState(state, 500, () => 0);

    expect(state.items.some((item) =>
      ITEM_DEFINITIONS.find((definition) => definition.id === item.definitionId)?.kind === "bad",
    )).toBe(true);
  });
});

describe("catch collision", () => {
  it("lets items pass through the boat body when they do not overlap a character", () => {
    const state = createGameState(390, 844);
    const zongzi = ITEM_DEFINITIONS.find((item) => item.id === "zongzi");
    expect(zongzi).toBeDefined();
    if (!zongzi) return;

    const boat = getBoatMetrics(state.width, state.height, state.boatX);
    state.items.push({
      id: state.nextId++,
      definitionId: zongzi.id,
      x: boat.collision.x + 4,
      y: boat.collision.y + boat.collision.height / 2,
      size: 20,
      speed: 0,
      rotation: 0,
      spin: 0,
      wobble: 0,
      ageMs: 0,
    });

    const events = updateGameState(state, 16, () => 0.5);

    expect(state.score).toBe(0);
    expect(state.items).toHaveLength(1);
    expect(events.some((event) => event.type === "caught")).toBe(false);
  });

  it("adds score when a good item overlaps a character", () => {
    const state = createGameState(390, 844);
    const zongzi = ITEM_DEFINITIONS.find((item) => item.id === "zongzi");
    expect(zongzi).toBeDefined();
    if (!zongzi) return;

    const boat = getBoatMetrics(state.width, state.height, state.boatX);
    state.items.push({
      id: state.nextId++,
      definitionId: zongzi.id,
      x: boat.x + boat.width * 0.52,
      y: boat.y + boat.height * 0.54,
      size: 36,
      speed: 0,
      rotation: 0,
      spin: 0,
      wobble: 0,
      ageMs: 0,
    });

    const events = updateGameState(state, 16, () => 0.5);

    expect(state.score).toBe(10);
    expect(state.items).toHaveLength(0);
    expect(events.some((event) => event.type === "caught")).toBe(true);
  });

  it("never lets bad items caught by a character push luck below zero", () => {
    const state = createGameState(390, 844, "timed");
    const cloud = ITEM_DEFINITIONS.find((item) => item.id === "cloud");
    expect(cloud).toBeDefined();
    if (!cloud) return;

    const boat = getBoatMetrics(state.width, state.height, state.boatX);
    state.items.push({
      id: state.nextId++,
      definitionId: cloud.id,
      x: boat.x + boat.width * 0.39,
      y: boat.y + boat.height * 0.5,
      size: 36,
      speed: 0,
      rotation: 0,
      spin: 0,
      wobble: 0,
      ageMs: 0,
    });

    updateGameState(state, 16, () => 0.5);

    expect(state.score).toBe(0);
  });

  it("subtracts one health for endless negative items caught by a character", () => {
    const state = createGameState(390, 844, "endless");
    const bug = ITEM_DEFINITIONS.find((item) => item.id === "bug");
    expect(bug).toBeDefined();
    if (!bug) return;

    const boat = getBoatMetrics(state.width, state.height, state.boatX);
    state.items.push({
      id: state.nextId++,
      definitionId: bug.id,
      x: boat.x + boat.width * 0.39,
      y: boat.y + boat.height * 0.5,
      size: 36,
      speed: 0,
      rotation: 0,
      spin: 0,
      wobble: 0,
      ageMs: 0,
    });

    updateGameState(state, 16, () => 0.5);

    expect(state.score).toBe(0);
    expect(state.health).toBe(9);
    expect(state.finished).toBe(false);
  });

  it("finishes endless mode when health reaches zero", () => {
    const state = createGameState(390, 844, "endless");
    const cloud = ITEM_DEFINITIONS.find((item) => item.id === "cloud");
    expect(cloud).toBeDefined();
    if (!cloud) return;
    state.health = 1;

    const boat = getBoatMetrics(state.width, state.height, state.boatX);
    state.items.push({
      id: state.nextId++,
      definitionId: cloud.id,
      x: boat.x + boat.width * 0.52,
      y: boat.y + boat.height * 0.54,
      size: 36,
      speed: 0,
      rotation: 0,
      spin: 0,
      wobble: 0,
      ageMs: 0,
    });

    const events = updateGameState(state, 16, () => 0.5);

    expect(state.health).toBe(0);
    expect(state.finished).toBe(true);
    expect(events.some((event) => event.type === "finished")).toBe(true);
  });

  it("does not subtract health when endless positive items are missed", () => {
    const state = createGameState(390, 844, "endless");
    state.openingBurstSpawned = true;
    state.nextSpawnInMs = Number.POSITIVE_INFINITY;
    const zongzi = ITEM_DEFINITIONS.find((item) => item.id === "zongzi");
    expect(zongzi).toBeDefined();
    if (!zongzi) return;

    state.items.push({
      id: state.nextId++,
      definitionId: zongzi.id,
      x: state.width / 2,
      y: state.height + 80,
      size: 36,
      speed: 0,
      rotation: 0,
      spin: 0,
      wobble: 0,
      ageMs: 0,
    });

    updateGameState(state, 16, () => 0.5);

    expect(state.health).toBe(10);
    expect(state.items).toHaveLength(0);
  });
});

function catchItem(state: ReturnType<typeof createGameState>, definitionId: string): GameEvent[] {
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

function addLooseItem(state: ReturnType<typeof createGameState>, definitionId: string): void {
  state.items.push({
    id: state.nextId++,
    definitionId,
    x: 32 + state.items.length * 36,
    y: 96,
    size: 36,
    speed: 0,
    rotation: 0,
    spin: 0,
    wobble: 0,
    ageMs: 0,
  });
}

describe("endless difficulty", () => {
  it("applies the denser endless baseline and caps time pressure", () => {
    expect(getEndlessDifficulty(0)).toMatchObject({
      level: 1,
      speedMultiplier: 1.15,
      spawnIntervalMs: 450,
      negativeRatio: 0.2,
    });
    expect(getEndlessDifficulty(20_000)).toMatchObject({
      level: 1,
      speedMultiplier: 1.26,
      spawnIntervalMs: 423,
      negativeRatio: 0.215,
    });
    expect(getEndlessDifficulty(0, 7).level).toBe(7);
    expect(getEndlessDifficulty(0, "master").level).toBe(10);
    expect(getEndlessDifficulty(240_000, "master").negativeRatio).toBeLessThanOrEqual(0.45);
    expect(getEndlessDifficulty(240_000, "master").speedMultiplier).toBeLessThanOrEqual(2.8);
  });
});

describe("boat input", () => {
  it("lets the boat center move to the playfield edges", () => {
    const state = createGameState(390, 844);
    setBoatTarget(state, -999);
    expect(state.boatTargetX).toBe(0);
    setBoatTarget(state, 9999);
    expect(state.boatTargetX).toBe(390);
  });

  it("lets debug max width shrink below the default minimum width", () => {
    const previous = {
      widthRatio: BOAT_CONFIG.widthRatio,
      minWidth: BOAT_CONFIG.minWidth,
      maxWidth: BOAT_CONFIG.maxWidth,
    };

    try {
      BOAT_CONFIG.widthRatio = 0.76;
      BOAT_CONFIG.minWidth = 232;
      BOAT_CONFIG.maxWidth = 150;

      expect(getBoatSize(390).width).toBe(150);
    } finally {
      BOAT_CONFIG.widthRatio = previous.widthRatio;
      BOAT_CONFIG.minWidth = previous.minWidth;
      BOAT_CONFIG.maxWidth = previous.maxWidth;
    }
  });
});
