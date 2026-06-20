import { GAME_DURATION_MS, ITEM_DEFINITIONS, LINK_LETTERS } from "./content";
import {
  clamp,
  clampBoatX,
  createRect,
  getCharacterCollisionRects,
  getItemDrawSize,
  getShieldCollisionRect,
  rectsIntersect,
} from "./layout";
import { getEffectBudget, getMaxActiveFallingItems, getMinSpawnIntervalMs } from "./performance";
import type {
  BuffType,
  EndlessDifficultyId,
  FallingItem,
  FloatText,
  GameEvent,
  GameMode,
  GameState,
  ItemDefinition,
  LinkLetter,
  RandomSource,
} from "./types";

const INITIAL_SPAWN_MS = 420;
const LINK_LETTER_POINTS = 20;
const TIMED_LINK_BONUS_POINTS = 88;
const ENDLESS_LINK_BONUS_POINTS = 188;
const ENDLESS_FIRST_LINK_SPAWN_MS = 10_000;
const ENDLESS_LINK_MIN_SPAWN_MS = 10_000;
const ENDLESS_LINK_MAX_SPAWN_MS = 15_000;
const ENDLESS_MISSED_LINK_MIN_RESPAWN_MS = 8_000;
const ENDLESS_MISSED_LINK_MAX_RESPAWN_MS = 12_000;
const ENDLESS_LINK_BONUS_DURATION_MS = 5_000;
const ENDLESS_LINK_BONUS_COOLDOWN_MS = 15_000;
const ENDLESS_LINK_BONUS_BAD_BUFFER_MS = 500;
const BAD_ITEM_DISSOLVE_MS = 250;
const MULTIPLIER_BUFF_DURATION_MS = 5_000;
const SPEED_BUFF_DURATION_MS = 10_000;
const SHIELD_BUFF_DURATION_MS = 5_000;
const ENDLESS_BUFF_FIRST_SPAWN_MS = 6_000;
const TIMED_BUFF_FIRST_SPAWN_MS = 4_000;
const TIMED_LINK_SCHEDULE: Array<{ letter: LinkLetter; atMs: number }> = [
  { letter: "L", atMs: 4_000 },
  { letter: "I", atMs: 8_000 },
  { letter: "N", atMs: 12_000 },
  { letter: "K", atMs: 16_000 },
];

interface CatchResult {
  scoreDelta: number;
  linkLetter?: LinkLetter;
  buffType?: BuffType;
  linkCollectedCount?: number;
  linkBonusCompleted?: boolean;
  linkBonusStarted?: boolean;
  linkBonusDelta?: number;
}

export interface EndlessDifficulty {
  id: EndlessDifficultyId;
  level: number;
  label: string;
  speedMultiplier: number;
  spawnIntervalMs: number;
  negativeRatio: number;
  maxHealth: number;
  scoreMultiplier: number;
}

export const ENDLESS_DIFFICULTY_CONFIGS: EndlessDifficulty[] = [
  { id: 1, level: 1, label: "Lv.1", spawnIntervalMs: 450, speedMultiplier: 1.15, negativeRatio: 0.2, maxHealth: 10, scoreMultiplier: 1 },
  { id: 2, level: 2, label: "Lv.2", spawnIntervalMs: 420, speedMultiplier: 1.25, negativeRatio: 0.22, maxHealth: 10, scoreMultiplier: 1.1 },
  { id: 3, level: 3, label: "Lv.3", spawnIntervalMs: 390, speedMultiplier: 1.35, negativeRatio: 0.24, maxHealth: 10, scoreMultiplier: 1.2 },
  { id: 4, level: 4, label: "Lv.4", spawnIntervalMs: 360, speedMultiplier: 1.45, negativeRatio: 0.25, maxHealth: 10, scoreMultiplier: 1.3 },
  { id: 5, level: 5, label: "Lv.5", spawnIntervalMs: 330, speedMultiplier: 1.55, negativeRatio: 0.27, maxHealth: 10, scoreMultiplier: 1.4 },
  { id: 6, level: 6, label: "Lv.6", spawnIntervalMs: 300, speedMultiplier: 1.68, negativeRatio: 0.29, maxHealth: 10, scoreMultiplier: 1.5 },
  { id: 7, level: 7, label: "Lv.7", spawnIntervalMs: 270, speedMultiplier: 1.82, negativeRatio: 0.31, maxHealth: 10, scoreMultiplier: 1.6 },
  { id: 8, level: 8, label: "Lv.8", spawnIntervalMs: 245, speedMultiplier: 1.98, negativeRatio: 0.33, maxHealth: 10, scoreMultiplier: 1.7 },
  { id: 9, level: 9, label: "Lv.9", spawnIntervalMs: 220, speedMultiplier: 2.15, negativeRatio: 0.35, maxHealth: 10, scoreMultiplier: 1.8 },
  { id: "master", level: 10, label: "大师", spawnIntervalMs: 200, speedMultiplier: 2.35, negativeRatio: 0.38, maxHealth: 1, scoreMultiplier: 2 },
];

export interface CreateGameStateOptions {
  endlessDifficulty?: EndlessDifficultyId;
}

export function createGameState(
  width: number,
  height: number,
  mode: GameMode = "timed",
  options: CreateGameStateOptions = {},
): GameState {
  const boatX = clampBoatX(width, width / 2);
  const isEndless = mode === "endless";
  const endlessDifficulty = isEndless
    ? getEndlessDifficulty(0, options.endlessDifficulty ?? 1)
    : getEndlessDifficulty(0, 1);
  return {
    mode,
    width,
    height,
    elapsedMs: 0,
    remainingMs: isEndless ? 0 : GAME_DURATION_MS,
    score: 0,
    health: isEndless ? endlessDifficulty.maxHealth : 0,
    maxHealth: isEndless ? endlessDifficulty.maxHealth : 0,
    difficultyLevel: endlessDifficulty.level,
    endlessDifficultyId: endlessDifficulty.id,
    endlessDifficultyLabel: endlessDifficulty.label,
    scoreMultiplier: endlessDifficulty.scoreMultiplier,
    boatX,
    boatTargetX: boatX,
    performanceTier: "high",
    items: [],
    floatTexts: [],
    bursts: [],
    linkLettersCollected: createEmptyLinkCollection(),
    timedLinkLettersSpawned: createEmptyLinkCollection(),
    hasLinkBonus: false,
    linkBonusCount: 0,
    linkBonusActive: false,
    linkBonusStartTime: 0,
    linkBonusEndTime: 0,
    linkBonusCooldownEndTime: 0,
    lastLinkSpawnTime: -Infinity,
    nextLinkSpawnTime: isEndless ? ENDLESS_FIRST_LINK_SPAWN_MS : TIMED_LINK_SCHEDULE[0].atMs,
    spawnMultiplier: 1,
    spawnMultiplierEndTime: 0,
    x5NoBadUntilTime: 0,
    speedBuffActive: false,
    speedBuffEndTime: 0,
    shieldActive: false,
    shieldEndTime: 0,
    nextBuffSpawnTime: isEndless ? ENDLESS_BUFF_FIRST_SPAWN_MS : TIMED_BUFF_FIRST_SPAWN_MS,
    timedBuffSpawnCount: 0,
    timedX3Spawned: false,
    timedSpeedSpawned: false,
    timedShieldSpawnCount: 0,
    openingBurstSpawned: false,
    nextSpawnInMs: isEndless ? endlessDifficulty.spawnIntervalMs : INITIAL_SPAWN_MS,
    nextId: 1,
    finished: false,
  };
}

export function resizeGameState(state: GameState, width: number, height: number): void {
  const xRatio = state.width > 0 ? width / state.width : 1;
  state.width = width;
  state.height = height;
  state.boatX = clampBoatX(width, state.boatX * xRatio);
  state.boatTargetX = clampBoatX(width, state.boatTargetX * xRatio);
  for (const item of state.items) {
    item.x *= xRatio;
  }
}

export function setBoatTarget(state: GameState, x: number): void {
  state.boatTargetX = clampBoatX(state.width, x);
}

export function getTimeLeftSeconds(state: GameState): number {
  if (state.mode !== "timed") return 0;
  return Math.max(0, Math.ceil(state.remainingMs / 1000));
}

export function getProgress(state: GameState): number {
  return clamp(state.elapsedMs / GAME_DURATION_MS, 0, 1);
}

export function updateGameState(
  state: GameState,
  dtMs: number,
  rng: RandomSource = Math.random,
): GameEvent[] {
  if (state.finished) return [];

  const events: GameEvent[] = [];
  const prevElapsed = state.elapsedMs;
  const dtSeconds = Math.min(dtMs, 50) / 1000;
  const progressBefore = getProgress(state);

  state.elapsedMs = state.mode === "timed"
    ? Math.min(GAME_DURATION_MS, state.elapsedMs + dtMs)
    : state.elapsedMs + dtMs;
  state.remainingMs = state.mode === "timed" ? Math.max(0, GAME_DURATION_MS - state.elapsedMs) : 0;
  if (state.mode === "endless") {
    const difficulty = getEndlessDifficulty(state.elapsedMs, state.endlessDifficultyId);
    state.difficultyLevel = difficulty.level;
    state.endlessDifficultyLabel = difficulty.label;
    state.scoreMultiplier = difficulty.scoreMultiplier;
  }

  updateBuffLifecycle(state);
  const boatSensitivity = state.speedBuffActive ? 1.15 : 1;
  const boatEase = 1 - Math.pow(0.0008, dtSeconds * boatSensitivity);
  state.boatX = clampBoatX(state.width, state.boatX + (state.boatTargetX - state.boatX) * boatEase);

  updateLinkBonusLifecycle(state, prevElapsed, events);
  updateOpeningBurst(state, rng);
  updateLinkSpawns(state, prevElapsed, rng, events);
  updateBuffSpawns(state, rng);
  updateSpawns(state, dtMs, progressBefore, rng);
  updateItems(state, dtMs, rng, events);
  updateTransientEffects(state, dtMs);
  if (state.mode === "timed") {
    emitCountdownEvents(prevElapsed, state.elapsedMs, events);
  }

  if (state.mode === "timed" && prevElapsed < GAME_DURATION_MS && state.elapsedMs >= GAME_DURATION_MS) {
    state.finished = true;
    events.push(createFinishedEvent(state));
  }

  return events;
}

export function normalizeEndlessDifficultyId(value: unknown): EndlessDifficultyId {
  if (value === "master") return "master";
  const parsed = typeof value === "number" ? value : Number(value);
  if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 9) {
    return parsed as EndlessDifficultyId;
  }
  return 1;
}

export function getEndlessDifficulty(
  elapsedMs: number,
  difficultyId: EndlessDifficultyId = 1,
): EndlessDifficulty {
  const id = normalizeEndlessDifficultyId(difficultyId);
  const base = ENDLESS_DIFFICULTY_CONFIGS.find((config) => config.id === id) ?? ENDLESS_DIFFICULTY_CONFIGS[0];
  const pressureSteps = Math.max(0, Math.floor(elapsedMs / 20_000));
  return {
    ...base,
    spawnIntervalMs: Math.round(clamp(base.spawnIntervalMs * Math.pow(0.94, pressureSteps), 150, base.spawnIntervalMs)),
    speedMultiplier: roundTo(clamp(base.speedMultiplier * Math.pow(1.1, pressureSteps), base.speedMultiplier, 2.8), 2),
    negativeRatio: roundTo(clamp(base.negativeRatio + pressureSteps * 0.015, base.negativeRatio, 0.45), 3),
  };
}

export function getEffectiveScore(state: Pick<GameState, "mode" | "score" | "scoreMultiplier">): number {
  if (state.mode !== "endless") return Math.max(0, Math.floor(state.score));
  return Math.max(0, Math.floor(state.score * state.scoreMultiplier));
}

export function getActiveSpawnMultiplier(state: GameState): 1 | 2 | 3 | 5 {
  const explicit = state.elapsedMs < state.spawnMultiplierEndTime ? state.spawnMultiplier : 1;
  if (explicit === 5) return 5;
  if (state.linkBonusActive && explicit > 1) return 5;
  if (state.linkBonusActive) return 2;
  return explicit;
}

export function getActiveStatusLabels(state: GameState): string[] {
  const labels: string[] = [];
  const explicit = state.elapsedMs < state.spawnMultiplierEndTime ? state.spawnMultiplier : 1;
  if (explicit === 5) {
    labels.push(`福气爆发 X5 ${formatRemainingSeconds(state.spawnMultiplierEndTime - state.elapsedMs)}s`);
  } else if (explicit === 3) {
    labels.push(`福气 X3 ${formatRemainingSeconds(state.spawnMultiplierEndTime - state.elapsedMs)}s`);
  } else if (explicit === 2) {
    labels.push(`福气 X2 ${formatRemainingSeconds(state.spawnMultiplierEndTime - state.elapsedMs)}s`);
  }
  if (state.speedBuffActive) {
    labels.push(`疾风接福 ${formatRemainingSeconds(state.speedBuffEndTime - state.elapsedMs)}s`);
  }
  if (state.shieldActive) {
    labels.push(`艾草护盾 ${formatRemainingSeconds(state.shieldEndTime - state.elapsedMs)}s`);
  }
  if (state.linkBonusActive) {
    labels.push(`LINK 福气加成 ${formatRemainingSeconds(state.linkBonusEndTime - state.elapsedMs)}s`);
  }
  return labels;
}

function updateLinkBonusLifecycle(
  state: GameState,
  prevElapsed: number,
  events: GameEvent[],
): void {
  if (state.mode !== "endless" || !state.linkBonusActive) return;
  if (prevElapsed < state.linkBonusEndTime && state.elapsedMs >= state.linkBonusEndTime) {
    state.linkBonusActive = false;
    state.linkLettersCollected = createEmptyLinkCollection();
    state.nextLinkSpawnTime = Math.max(state.nextLinkSpawnTime, state.linkBonusCooldownEndTime);
    events.push({
      type: "link_bonus_end",
      mode: "endless",
      finalScore: state.score,
      currentScore: state.score,
      health: state.health,
      linkBonusCount: state.linkBonusCount,
      duration: state.elapsedMs,
    });
  }
}

function updateBuffLifecycle(state: GameState): void {
  if (state.spawnMultiplier !== 1 && state.elapsedMs >= state.spawnMultiplierEndTime) {
    state.spawnMultiplier = 1;
    state.spawnMultiplierEndTime = 0;
  }
  if (state.speedBuffActive && state.elapsedMs >= state.speedBuffEndTime) {
    state.speedBuffActive = false;
    state.speedBuffEndTime = 0;
  }
  if (state.shieldActive && state.elapsedMs >= state.shieldEndTime) {
    state.shieldActive = false;
    state.shieldEndTime = 0;
  }
}

function updateOpeningBurst(state: GameState, rng: RandomSource): void {
  if (state.mode !== "endless" || state.openingBurstSpawned) return;
  state.openingBurstSpawned = true;
  const count = 2 + Math.floor(rng() * 2);
  for (let index = 0; index < count && canSpawnMoreItems(state); index += 1) {
    const definition = selectWeightedFrom(getPositiveItemDefinitions(), rng);
    spawnDefinition(state, definition, getProgress(state), rng, getEndlessDifficulty(state.elapsedMs, state.endlessDifficultyId).speedMultiplier);
  }
}

function updateBuffSpawns(state: GameState, rng: RandomSource): void {
  if (!canSpawnMoreItems(state) || hasActiveBuffItem(state)) return;
  if (state.mode === "timed") {
    if (
      state.elapsedMs < TIMED_BUFF_FIRST_SPAWN_MS ||
      state.elapsedMs > GAME_DURATION_MS - 900 ||
      state.timedBuffSpawnCount >= 4 ||
      state.elapsedMs < state.nextBuffSpawnTime
    ) {
      return;
    }
    const definition = selectTimedBuffDefinition(state, rng);
    spawnDefinition(state, definition, getProgress(state), rng, 1.03);
    state.timedBuffSpawnCount += 1;
    if (definition.buffType === "x3") state.timedX3Spawned = true;
    if (definition.buffType === "speed") state.timedSpeedSpawned = true;
    if (definition.buffType === "shield") state.timedShieldSpawnCount += 1;
    state.nextBuffSpawnTime = state.elapsedMs + 3_200 + rng() * 2_200;
    return;
  }

  if (state.elapsedMs < ENDLESS_BUFF_FIRST_SPAWN_MS || state.elapsedMs < state.nextBuffSpawnTime) return;
  const difficulty = getEndlessDifficulty(state.elapsedMs, state.endlessDifficultyId);
  const definition = selectEndlessBuffDefinition(state, rng);
  spawnDefinition(state, definition, getProgress(state), rng, difficulty.speedMultiplier);
  const highDifficulty = state.endlessDifficultyId === "master" || difficulty.level >= 7;
  state.nextBuffSpawnTime = state.elapsedMs + (highDifficulty ? 4_000 + rng() * 3_000 : 6_000 + rng() * 4_000);
}

export function selectWeightedItem(rng: RandomSource = Math.random): ItemDefinition {
  return selectWeightedFrom(getNormalItemDefinitions(), rng);
}

export function getItemWeightStats(): { good: number; bad: number } {
  return getNormalItemDefinitions().reduce(
    (stats, item) => {
      if (item.kind === "good" || item.kind === "bad") {
        stats[item.kind] += item.weight;
      }
      return stats;
    },
    { good: 0, bad: 0 },
  );
}

function updateSpawns(
  state: GameState,
  dtMs: number,
  progress: number,
  rng: RandomSource,
): void {
  state.nextSpawnInMs -= dtMs;
  while (state.nextSpawnInMs <= 0 && canSpawnMoreItems(state)) {
    spawnItem(state, progress, rng);
    state.nextSpawnInMs += getNextSpawnIntervalMs(state, progress, rng);
  }
}

function updateLinkSpawns(
  state: GameState,
  prevElapsed: number,
  rng: RandomSource,
  events: GameEvent[],
): void {
  if (!canSpawnMoreItems(state)) return;

  if (state.mode === "timed") {
    updateTimedLinkSpawns(state, prevElapsed, rng, events);
    return;
  }

  if (state.linkBonusActive || state.elapsedMs < state.linkBonusCooldownEndTime || hasActiveLinkLetter(state)) {
    return;
  }

  if (state.elapsedMs >= state.nextLinkSpawnTime) {
    const missingLetters = getMissingLinkLetters(state);
    if (!missingLetters.length) return;
    const letter = missingLetters[Math.floor(rng() * missingLetters.length) % missingLetters.length];
    spawnLinkLetter(state, letter, rng);
    state.lastLinkSpawnTime = state.elapsedMs;
    state.nextLinkSpawnTime = state.elapsedMs + getNextEndlessLinkSpawnDelay(rng);
    events.push(createLinkSpawnEvent(state, letter));
  }
}

function updateTimedLinkSpawns(
  state: GameState,
  prevElapsed: number,
  rng: RandomSource,
  events: GameEvent[],
): void {
  for (const [index, scheduled] of TIMED_LINK_SCHEDULE.entries()) {
    if (state.timedLinkLettersSpawned[scheduled.letter]) continue;
    if (prevElapsed < scheduled.atMs && state.elapsedMs >= scheduled.atMs) {
      spawnLinkLetter(state, scheduled.letter, rng);
      state.timedLinkLettersSpawned[scheduled.letter] = true;
      state.lastLinkSpawnTime = state.elapsedMs;
      state.nextLinkSpawnTime = TIMED_LINK_SCHEDULE[index + 1]?.atMs ?? 17_000;
      events.push(createLinkSpawnEvent(state, scheduled.letter));
    }
  }

  const missingLetters = getMissingLinkLetters(state);
  if (
    missingLetters.length > 0 &&
    state.elapsedMs >= 17_000 &&
    state.elapsedMs < GAME_DURATION_MS - 650 &&
    state.elapsedMs >= state.nextLinkSpawnTime
  ) {
    if (rng() < 0.28) {
      const letter = missingLetters[Math.floor(rng() * missingLetters.length) % missingLetters.length];
      spawnLinkLetter(state, letter, rng);
      state.lastLinkSpawnTime = state.elapsedMs;
      events.push(createLinkSpawnEvent(state, letter));
    }
    state.nextLinkSpawnTime = state.elapsedMs + 1_200 + rng() * 1_200;
  }
}

function canSpawnMoreItems(state: GameState): boolean {
  const maxActiveItems = getMaxActiveFallingItems(state.width, state.performanceTier, state.linkBonusActive);
  if (getActiveFallingItemCount(state) >= maxActiveItems) return false;
  if (state.mode === "timed") return state.elapsedMs < GAME_DURATION_MS - 250;
  return getActiveFallingItemCount(state) < maxActiveItems;
}

function getActiveFallingItemCount(state: GameState): number {
  return state.items.filter((item) => !item.isDissolving).length;
}

function canSpawnNegativeItems(state: GameState): boolean {
  if (state.elapsedMs < state.x5NoBadUntilTime) return false;
  if (state.mode !== "endless") return true;
  if (state.elapsedMs < 3_000) return false;
  if (state.linkBonusActive) return false;
  if (state.linkBonusEndTime > 0 && state.elapsedMs < state.linkBonusEndTime + ENDLESS_LINK_BONUS_BAD_BUFFER_MS) {
    return false;
  }
  return true;
}

function spawnItem(state: GameState, progress: number, rng: RandomSource): void {
  const difficulty = state.mode === "endless" ? getEndlessDifficulty(state.elapsedMs, state.endlessDifficultyId) : null;
  const definition = difficulty
    ? !canSpawnNegativeItems(state)
      ? selectEndlessBonusItem(rng)
      : selectEndlessItem(state, difficulty, rng)
    : selectWeightedItem(rng);
  spawnDefinition(state, definition, progress, rng, difficulty?.speedMultiplier ?? 1);
}

function spawnLinkLetter(state: GameState, letter: LinkLetter, rng: RandomSource): void {
  const definition = ITEM_DEFINITIONS.find((item) => item.linkLetter === letter);
  if (!definition) return;
  spawnDefinition(state, definition, getProgress(state), rng, state.mode === "endless"
    ? getEndlessDifficulty(state.elapsedMs, state.endlessDifficultyId).speedMultiplier
    : 1.05);
}

function spawnDefinition(
  state: GameState,
  definition: ItemDefinition,
  progress: number,
  rng: RandomSource,
  speedMultiplier: number,
): void {
  const maxSize = clamp(state.width * (0.13 + rng() * 0.035), 44, 70);
  const drawSize = getItemDrawSize(definition, maxSize);
  const margin = Math.max(28, drawSize.width / 2 + 8);
  const baseSpeed = state.height * (0.16 + progress * 0.085) + rng() * state.height * 0.055;
  const speed = baseSpeed * speedMultiplier;

  state.items.push({
    id: state.nextId++,
    definitionId: definition.id,
    x: margin + rng() * Math.max(1, state.width - margin * 2),
    y: -drawSize.height - rng() * 80,
    size: maxSize,
    speed,
    rotation: (rng() - 0.5) * 0.18,
    spin: (rng() - 0.5) * 0.34,
    wobble: rng() * Math.PI * 2,
    ageMs: 0,
  });
}

function getNextSpawnIntervalMs(state: GameState, progress: number, rng: RandomSource): number {
  const spawnMultiplier = getActiveSpawnMultiplier(state);
  if (state.mode === "endless") {
    const difficulty = getEndlessDifficulty(state.elapsedMs, state.endlessDifficultyId);
    return clamp(
      (difficulty.spawnIntervalMs + rng() * 70 - 35) / spawnMultiplier,
      getMinSpawnIntervalMs(state.width, state.performanceTier, state.linkBonusActive),
      900,
    );
  }
  const base = 680 - progress * 240;
  return clamp(
    (base + rng() * 170 - 60) / spawnMultiplier,
    getMinSpawnIntervalMs(state.width, state.performanceTier, false),
    760,
  );
}

function updateItems(state: GameState, dtMs: number, rng: RandomSource, events: GameEvent[]): void {
  const catchRects = getCharacterCollisionRects(state.width, state.height, state.boatX);
  const remaining: FallingItem[] = [];
  let pendingEndlessBonusStart = false;

  for (const item of state.items) {
    const definition = ITEM_DEFINITIONS.find((candidate) => candidate.id === item.definitionId);
    if (!definition) continue;

    item.ageMs += dtMs;
    if (item.isDissolving) {
      item.dissolveAgeMs = (item.dissolveAgeMs ?? 0) + dtMs;
      item.rotation += (item.spin * dtMs) / 1000;
      if (item.dissolveAgeMs <= (item.dissolveDurationMs ?? BAD_ITEM_DISSOLVE_MS)) {
        remaining.push(item);
      }
      continue;
    }

    const movementSpeedMultiplier = state.speedBuffActive ? 2 : 1;
    item.y += (item.speed * movementSpeedMultiplier * dtMs) / 1000;
    item.rotation += (item.spin * dtMs) / 1000;
    item.x += Math.sin(item.ageMs / 240 + item.wobble) * 0.22;

    const itemRect = getFallingItemRect(item, definition);
    if (definition.kind === "bad" && state.shieldActive && rectsIntersect(itemRect, getShieldCollisionRect(state.width, state.height, state.boatX))) {
      dissolveItem(state, item, "linkLetter");
      remaining.push(item);
      continue;
    }
    if (catchRects.some((rect) => rectsIntersect(itemRect, rect))) {
      const catchResult = applyCaughtItem(state, definition);
      pushFloatText(state, createFloatText(state, definition, catchResult, item.x, item.y));
      if (catchResult.linkBonusCompleted && catchResult.linkBonusDelta) {
        pushFloatText(state, createLinkBonusFloatText(state, catchResult.linkBonusDelta, item.x, item.y - 26));
      }
      pushBurst(state, {
        id: state.nextId++,
        x: item.x,
        y: item.y + itemRect.height / 2,
        ageMs: 0,
        durationMs: 260,
        kind: definition.kind,
      });
      events.push({
        type: "caught",
        definition,
        scoreDelta: catchResult.scoreDelta,
        x: item.x,
        y: item.y,
      });
      if (catchResult.linkLetter) {
        events.push({
          type: "link_letter_collect",
          mode: state.mode,
          letter: catchResult.linkLetter,
          collectedCount: catchResult.linkCollectedCount ?? getCollectedLinkCount(state),
          finalScore: state.score,
          linkBonusCount: state.linkBonusCount,
          duration: state.elapsedMs,
        });
      }
      if (catchResult.linkBonusStarted) {
        pendingEndlessBonusStart = true;
      } else if (catchResult.linkBonusCompleted) {
        events.push({
          type: "link_bonus_complete",
          mode: state.mode,
          scoreDelta: catchResult.linkBonusDelta ?? 0,
          finalScore: state.score,
          linkBonusCount: state.linkBonusCount,
          duration: state.elapsedMs,
        });
      }
      if (catchResult.buffType) {
        events.push({
          type: "buff_activated",
          mode: state.mode,
          buffType: catchResult.buffType,
          spawnMultiplier: getActiveSpawnMultiplier(state),
          durationMs: getBuffDurationMs(catchResult.buffType),
          duration: state.elapsedMs,
        });
      }
      if (state.mode === "endless" && state.health <= 0) {
        state.finished = true;
        events.push(createFinishedEvent(state));
      }
      continue;
    }

    if (item.y < state.height + item.size) {
      remaining.push(item);
    } else if (
      definition.kind === "linkLetter" &&
      definition.linkLetter &&
      state.mode === "endless" &&
      !state.linkLettersCollected[definition.linkLetter]
    ) {
      scheduleMissedEndlessLinkLetter(state, rng);
    }
  }

  if (pendingEndlessBonusStart) {
    const clearedBadItemCount = dissolveBadItemsForLinkBonus(state, remaining);
    if (clearedBadItemCount > 0) {
      events.push(createLinkBonusClearBadItemsEvent(state, clearedBadItemCount));
    }
    events.push(createLinkBonusStartEvent(state, clearedBadItemCount));
    events.push({
      type: "link_bonus_complete",
      mode: state.mode,
      scoreDelta: ENDLESS_LINK_BONUS_POINTS,
      finalScore: state.score,
      linkBonusCount: state.linkBonusCount,
      duration: state.elapsedMs,
    });
  }

  state.items = remaining;
}

function selectEndlessItem(state: GameState, difficulty: EndlessDifficulty, rng: RandomSource): ItemDefinition {
  const wantsNegative = canSpawnNegativeItems(state) && rng() < difficulty.negativeRatio;
  const candidates = getNormalItemDefinitions().filter((item) =>
    wantsNegative ? item.kind === "bad" : item.kind === "good",
  );
  return selectWeightedFrom(candidates, rng);
}

function selectTimedBuffDefinition(state: GameState, rng: RandomSource): ItemDefinition {
  let candidates = getBuffItemDefinitions();
  candidates = candidates.filter((item) => {
    if (item.buffType === "x3" && state.timedX3Spawned) return false;
    if (item.buffType === "speed" && state.timedSpeedSpawned) return false;
    if (item.buffType === "shield" && state.timedShieldSpawnCount >= 2) return false;
    return true;
  });
  if (!candidates.length) {
    candidates = getBuffItemDefinitions().filter((item) => item.buffType === "x2");
  }
  const weights: Record<BuffType, number> = {
    x2: 35,
    x3: 15,
    shield: 25,
    speed: 25,
  };
  return selectWeightedFrom(candidates.map((item) => ({ ...item, weight: weights[item.buffType ?? "x2"] })), rng);
}

function selectEndlessBuffDefinition(state: GameState, rng: RandomSource): ItemDefinition {
  const masterWeights: Record<BuffType, number> = {
    x2: 25,
    x3: 12,
    shield: 38,
    speed: 25,
  };
  const normalWeights: Record<BuffType, number> = {
    x2: 30,
    x3: 15,
    shield: 25,
    speed: 30,
  };
  const weights = state.endlessDifficultyId === "master" ? masterWeights : normalWeights;
  return selectWeightedFrom(
    getBuffItemDefinitions().map((item) => ({ ...item, weight: weights[item.buffType ?? "x2"] })),
    rng,
  );
}

function selectEndlessBonusItem(rng: RandomSource): ItemDefinition {
  const bonusWeights: Record<string, number> = {
    zongzi: 35,
    mugwort: 30,
    sachet: 22,
    rope: 13,
  };
  const candidates = getNormalItemDefinitions()
    .filter((item) => item.kind === "good")
    .map((item) => ({ ...item, weight: bonusWeights[item.id] ?? item.weight }));
  return selectWeightedFrom(candidates, rng);
}

function selectWeightedFrom(items: ItemDefinition[], rng: RandomSource): ItemDefinition {
  const totalWeight = items.reduce((sum, item) => sum + item.weight, 0);
  let cursor = rng() * totalWeight;
  for (const item of items) {
    cursor -= item.weight;
    if (cursor <= 0) return item;
  }
  return items[items.length - 1];
}

function applyCaughtItem(state: GameState, definition: ItemDefinition): CatchResult {
  if (definition.kind === "linkLetter" && definition.linkLetter) {
    return applyCaughtLinkLetter(state, definition.linkLetter);
  }

  if (definition.kind === "buff" && definition.buffType) {
    return applyCaughtBuff(state, definition.buffType);
  }

  if (state.mode === "endless" && definition.kind === "bad") {
    state.health = Math.max(0, state.health - 1);
    return { scoreDelta: -1 };
  }

  const nextScore = Math.max(0, state.score + definition.points);
  const delta = nextScore - state.score;
  state.score = nextScore;
  return { scoreDelta: delta };
}

function applyCaughtBuff(state: GameState, buffType: BuffType): CatchResult {
  if (buffType === "x2" || buffType === "x3") {
    activateSpawnMultiplierBuff(state, buffType === "x3" ? 3 : 2);
  }
  if (buffType === "speed") {
    state.speedBuffActive = true;
    state.speedBuffEndTime = state.elapsedMs + SPEED_BUFF_DURATION_MS;
  }
  if (buffType === "shield") {
    state.shieldActive = true;
    state.shieldEndTime = state.elapsedMs + SHIELD_BUFF_DURATION_MS;
  }
  return { scoreDelta: 0, buffType };
}

function activateSpawnMultiplierBuff(state: GameState, requestedMultiplier: 2 | 3 | 5): void {
  let nextMultiplier: 1 | 2 | 3 | 5 = requestedMultiplier;
  if (state.linkBonusActive || state.spawnMultiplier === 5) {
    nextMultiplier = 5;
  } else if (state.spawnMultiplier === 3 && requestedMultiplier === 2) {
    nextMultiplier = 3;
  } else if (state.spawnMultiplier === 2 && requestedMultiplier === 3) {
    nextMultiplier = 3;
  }
  state.spawnMultiplier = nextMultiplier;
  state.spawnMultiplierEndTime = state.elapsedMs + MULTIPLIER_BUFF_DURATION_MS;
  if (nextMultiplier === 5 && state.linkBonusActive) {
    state.x5NoBadUntilTime = Math.max(state.x5NoBadUntilTime, state.spawnMultiplierEndTime);
  }
}

function upgradeActiveMultiplierForLinkBonus(state: GameState): void {
  if (state.spawnMultiplier > 1 && state.elapsedMs < state.spawnMultiplierEndTime) {
    state.spawnMultiplier = 5;
    state.spawnMultiplierEndTime = state.elapsedMs + MULTIPLIER_BUFF_DURATION_MS;
    state.x5NoBadUntilTime = Math.max(state.x5NoBadUntilTime, state.spawnMultiplierEndTime);
  }
}

function applyCaughtLinkLetter(state: GameState, letter: LinkLetter): CatchResult {
  state.score += LINK_LETTER_POINTS;
  state.linkLettersCollected[letter] = true;

  const collectedCount = getCollectedLinkCount(state);
  const shouldCompleteBonus = collectedCount === LINK_LETTERS.length &&
    (state.mode === "endless" ? !state.linkBonusActive : !state.hasLinkBonus);
  if (!shouldCompleteBonus) {
    return {
      scoreDelta: LINK_LETTER_POINTS,
      linkLetter: letter,
      linkCollectedCount: collectedCount,
    };
  }

  const bonusDelta = state.mode === "endless" ? ENDLESS_LINK_BONUS_POINTS : TIMED_LINK_BONUS_POINTS;
  state.score += bonusDelta;
  state.hasLinkBonus = true;
  state.linkBonusCount += 1;

  if (state.mode === "endless") {
    state.health = Math.min(state.maxHealth, state.health + 1);
    state.linkBonusActive = true;
    state.linkBonusStartTime = state.elapsedMs;
    state.linkBonusEndTime = state.elapsedMs + ENDLESS_LINK_BONUS_DURATION_MS;
    state.linkBonusCooldownEndTime = state.linkBonusEndTime + ENDLESS_LINK_BONUS_COOLDOWN_MS;
    state.nextLinkSpawnTime = state.linkBonusCooldownEndTime;
    upgradeActiveMultiplierForLinkBonus(state);
  } else if (state.spawnMultiplier > 1 && state.elapsedMs < state.spawnMultiplierEndTime) {
    state.spawnMultiplier = 5;
    state.spawnMultiplierEndTime = state.elapsedMs + MULTIPLIER_BUFF_DURATION_MS;
  }

  return {
    scoreDelta: LINK_LETTER_POINTS + bonusDelta,
    linkLetter: letter,
    linkCollectedCount: collectedCount,
    linkBonusCompleted: true,
    linkBonusStarted: state.mode === "endless",
    linkBonusDelta: bonusDelta,
  };
}

function getFallingItemRect(item: FallingItem, definition: ItemDefinition) {
  const drawSize = getItemDrawSize(definition, item.size);
  return createRect(
    item.x - drawSize.width / 2,
    item.y,
    drawSize.width,
    drawSize.height,
  );
}

function createFloatText(
  state: GameState,
  definition: ItemDefinition,
  catchResult: CatchResult,
  x: number,
  y: number,
): FloatText {
  if (definition.kind === "linkLetter" && definition.linkLetter) {
    return {
      id: state.nextId++,
      text: catchResult.linkBonusCompleted
        ? `LINK ${LINK_LETTERS.length}/4`
        : `${definition.linkLetter} 已点亮`,
      x,
      y,
      ageMs: 0,
      durationMs: 900,
      kind: "linkLetter",
    };
  }

  if (definition.kind === "buff" && definition.buffType) {
    return {
      id: state.nextId++,
      text: getBuffLabel(definition.buffType),
      x,
      y,
      ageMs: 0,
      durationMs: 950,
      kind: "buff",
    };
  }

  const value = state.mode === "endless" && definition.kind === "bad"
    ? catchResult.scoreDelta
    : definition.points < 0
      ? definition.points
      : catchResult.scoreDelta || definition.points;
  return {
    id: state.nextId++,
    text: value > 0 ? `+${value}` : `${value}`,
    x,
    y,
    ageMs: 0,
    durationMs: 850,
    kind: definition.kind,
  };
}

function createLinkBonusFloatText(state: GameState, bonusDelta: number, x: number, y: number): FloatText {
  return {
    id: state.nextId++,
    text: `LINK +${bonusDelta}`,
    x,
    y,
    ageMs: 0,
    durationMs: 1_150,
    kind: "linkLetter",
  };
}

function updateTransientEffects(state: GameState, dtMs: number): void {
  const budget = getEffectBudget(state.width, state.performanceTier);
  state.floatTexts = state.floatTexts
    .map((text) => ({ ...text, ageMs: text.ageMs + dtMs }))
    .filter((text) => text.ageMs <= text.durationMs)
    .slice(-budget.floatTextCap);
  state.bursts = state.bursts
    .map((burst) => ({ ...burst, ageMs: burst.ageMs + dtMs }))
    .filter((burst) => burst.ageMs <= burst.durationMs)
    .slice(-budget.burstCap);
}

function getNormalItemDefinitions(): ItemDefinition[] {
  return ITEM_DEFINITIONS.filter((item) => item.kind === "good" || item.kind === "bad");
}

function getPositiveItemDefinitions(): ItemDefinition[] {
  return ITEM_DEFINITIONS.filter((item) => item.kind === "good");
}

function getBuffItemDefinitions(): ItemDefinition[] {
  return ITEM_DEFINITIONS.filter((item): item is ItemDefinition & { buffType: BuffType } =>
    item.kind === "buff" && item.buffType !== undefined,
  );
}

function hasActiveBuffItem(state: GameState): boolean {
  return state.items.some((item) => {
    if (item.isDissolving) return false;
    const definition = ITEM_DEFINITIONS.find((candidate) => candidate.id === item.definitionId);
    return definition?.kind === "buff";
  });
}

function createEmptyLinkCollection(): Record<LinkLetter, boolean> {
  return { L: false, I: false, N: false, K: false };
}

function getMissingLinkLetters(state: GameState): LinkLetter[] {
  return LINK_LETTERS.filter((letter) => !state.linkLettersCollected[letter]);
}

function hasActiveLinkLetter(state: GameState): boolean {
  return state.items.some((item) => {
    if (item.isDissolving) return false;
    const definition = ITEM_DEFINITIONS.find((candidate) => candidate.id === item.definitionId);
    return definition?.kind === "linkLetter";
  });
}

function getCollectedLinkCount(state: GameState): number {
  return LINK_LETTERS.filter((letter) => state.linkLettersCollected[letter]).length;
}

function getNextEndlessLinkSpawnDelay(rng: RandomSource): number {
  return ENDLESS_LINK_MIN_SPAWN_MS +
    rng() * (ENDLESS_LINK_MAX_SPAWN_MS - ENDLESS_LINK_MIN_SPAWN_MS);
}

function getMissedEndlessLinkRespawnDelay(rng: RandomSource): number {
  return ENDLESS_MISSED_LINK_MIN_RESPAWN_MS +
    rng() * (ENDLESS_MISSED_LINK_MAX_RESPAWN_MS - ENDLESS_MISSED_LINK_MIN_RESPAWN_MS);
}

function scheduleMissedEndlessLinkLetter(state: GameState, rng: RandomSource): void {
  if (state.linkBonusActive || state.elapsedMs < state.linkBonusCooldownEndTime) return;
  state.nextLinkSpawnTime = state.elapsedMs + getMissedEndlessLinkRespawnDelay(rng);
}

function dissolveBadItemsForLinkBonus(state: GameState, items: FallingItem[]): number {
  let clearedBadItemCount = 0;
  for (const item of items) {
    const definition = ITEM_DEFINITIONS.find((candidate) => candidate.id === item.definitionId);
    if (definition?.kind !== "bad" || item.isDissolving) continue;
    dissolveItem(state, item, "linkLetter");
    clearedBadItemCount += 1;
  }
  return clearedBadItemCount;
}

function dissolveItem(state: GameState, item: FallingItem, kind: FloatText["kind"]): void {
  item.isDissolving = true;
  item.dissolveAgeMs = 0;
  item.dissolveDurationMs = BAD_ITEM_DISSOLVE_MS;
  item.speed = 0;
  pushBurst(state, {
    id: state.nextId++,
    x: item.x,
    y: item.y + item.size / 2,
    ageMs: 0,
    durationMs: BAD_ITEM_DISSOLVE_MS,
    kind,
  });
}

function pushFloatText(state: GameState, text: FloatText): void {
  const max = getEffectBudget(state.width, state.performanceTier).floatTextCap;
  state.floatTexts.push(text);
  if (state.floatTexts.length > max) {
    state.floatTexts.splice(0, state.floatTexts.length - max);
  }
}

function pushBurst(state: GameState, burst: GameState["bursts"][number]): void {
  const max = getEffectBudget(state.width, state.performanceTier).burstCap;
  state.bursts.push(burst);
  if (state.bursts.length > max) {
    state.bursts.splice(0, state.bursts.length - max);
  }
}

function getBuffLabel(buffType: BuffType): string {
  if (buffType === "x2") return "福气 X2";
  if (buffType === "x3") return "福气 X3";
  if (buffType === "speed") return "疾风接福";
  return "艾草护盾";
}

function getBuffDurationMs(buffType: BuffType): number {
  if (buffType === "speed") return SPEED_BUFF_DURATION_MS;
  if (buffType === "shield") return SHIELD_BUFF_DURATION_MS;
  return MULTIPLIER_BUFF_DURATION_MS;
}

function formatRemainingSeconds(ms: number): number {
  return Math.max(0, Math.ceil(ms / 1000));
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function createLinkSpawnEvent(state: GameState, letter: LinkLetter): GameEvent {
  return {
    type: "link_letter_spawn",
    mode: state.mode,
    letter,
    finalScore: state.score,
    linkBonusCount: state.linkBonusCount,
    duration: state.elapsedMs,
  };
}

function createLinkBonusStartEvent(
  state: GameState,
  clearedBadItemCount: number,
): Extract<GameEvent, { type: "link_bonus_start" }> {
  return {
    type: "link_bonus_start",
    mode: "endless",
    finalScore: state.score,
    currentScore: state.score,
    health: state.health,
    linkBonusCount: state.linkBonusCount,
    duration: state.elapsedMs,
    clearedBadItemCount,
  };
}

function createLinkBonusClearBadItemsEvent(
  state: GameState,
  clearedBadItemCount: number,
): Extract<GameEvent, { type: "link_bonus_clear_bad_items" }> {
  return {
    type: "link_bonus_clear_bad_items",
    mode: "endless",
    finalScore: state.score,
    currentScore: state.score,
    health: state.health,
    linkBonusCount: state.linkBonusCount,
    duration: state.elapsedMs,
    clearedBadItemCount,
  };
}

function createFinishedEvent(state: GameState): Extract<GameEvent, { type: "finished" }> {
  return {
    type: "finished",
    mode: state.mode,
    score: getEffectiveScore(state),
    rawScore: state.score,
    elapsedMs: state.elapsedMs,
    hasLinkBonus: state.hasLinkBonus,
    linkBonusCount: state.linkBonusCount,
    endlessDifficultyId: state.endlessDifficultyId,
    endlessDifficultyLabel: state.endlessDifficultyLabel,
    scoreMultiplier: state.scoreMultiplier,
  };
}

function emitCountdownEvents(prevElapsed: number, elapsed: number, events: GameEvent[]): void {
  for (let second = 3; second >= 1; second -= 1) {
    const threshold = GAME_DURATION_MS - second * 1000;
    if (prevElapsed < threshold && elapsed >= threshold) {
      events.push({ type: "countdown", second });
    }
  }
}
