import {
  BUFF_ITEM_DEFINITIONS,
  GAME_DURATION_MS,
  ITEM_DEFINITION_BY_ID,
  LINK_LETTER_DEFINITION_BY_LETTER,
  LINK_LETTERS,
  NORMAL_ITEM_DEFINITIONS,
  POSITIVE_ITEM_DEFINITIONS,
} from "./content";
import {
  clamp,
  clampBoatX,
  createRect,
  getBoatMetrics,
  getCharacterCollisionRects,
  getItemDrawSize,
  getMugwortSwingArc,
  getShieldCollisionRect,
  rectsIntersect,
} from "./layout";
import { getEffectBudget, getMaxActiveFallingItems, getMinSpawnIntervalMs } from "./performance";
import { normalizeGameSettings } from "./settings";
import type { BoatMetrics, Rect } from "./layout";
import type {
  BuffType,
  EndlessDifficultyId,
  FallingItem,
  FloatText,
  GameEvent,
  GameMode,
  GameState,
  GameSettings,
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
const SHIELD_BUFF_DURATION_MS = 10_000;
const SHRINK_BUFF_DURATION_MS = 8_000;
const DEFAULT_SHRINK_BOAT_SCALE = 0.2;
const MUGWORT_SWINGS_PER_ITEM = 3;
const MAX_MUGWORT_SWING_CHARGES = 15;
const MUGWORT_SWING_DURATION_MS = 500;
const ROPE_ABSORB_CHARGES_PER_ITEM = 1;
const MAX_ROPE_ABSORB_CHARGES = 5;
const ROPE_ABSORB_DURATION_MS = 650;
const ENDLESS_BUFF_FIRST_SPAWN_MS = 6_000;
const TIMED_BUFF_FIRST_SPAWN_MS = 4_000;
const MAX_POOLED_FALLING_ITEMS = 32;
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
  settings?: GameSettings;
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
  const settings = normalizeGameSettings(options.settings);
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
    settings,
    boatX,
    boatTargetX: boatX,
    performanceTier: "high",
    items: [],
    itemPool: [],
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
    shrinkActive: false,
    shrinkEndTime: 0,
    mugwortSwingCharges: 0,
    mugwortSwingActive: false,
    mugwortSwingStartTime: 0,
    mugwortSwingEndTime: 0,
    mugwortSwingDirection: 1,
    ropeAbsorbCharges: 0,
    ropeAbsorbActive: false,
    ropeAbsorbStartTime: 0,
    ropeAbsorbEndTime: 0,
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
  updateMugwortSwingLifecycle(state);
  updateRopeAbsorbLifecycle(state);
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
  if (state.shrinkActive) {
    labels.push(`福舟变小 ${formatRemainingSeconds(state.shrinkEndTime - state.elapsedMs)}s`);
  }
  if (state.linkBonusActive) {
    labels.push(`LINK 福气加成 ${formatRemainingSeconds(state.linkBonusEndTime - state.elapsedMs)}s`);
  }
  return labels;
}

export function getActiveBoatScale(state: Pick<GameState, "shrinkActive" | "settings">): number {
  return state.shrinkActive ? (state.settings.shrinkScale ?? DEFAULT_SHRINK_BOAT_SCALE) : 1;
}

export function triggerMugwortSwing(state: GameState): GameEvent[] {
  if (state.finished) return [];
  if (state.mugwortSwingActive && state.elapsedMs >= state.mugwortSwingEndTime) {
    updateMugwortSwingLifecycle(state);
  }
  if (state.mugwortSwingActive || state.mugwortSwingCharges <= 0) return [];

  state.mugwortSwingCharges -= 1;
  state.mugwortSwingActive = true;
  state.mugwortSwingStartTime = state.elapsedMs;
  state.mugwortSwingEndTime = state.elapsedMs + MUGWORT_SWING_DURATION_MS;
  const clearedBadItemCount = dissolveBadItemsInMugwortArc(state);
  return [
    {
      type: "mugwort_swing",
      mode: state.mode,
      remainingCharges: state.mugwortSwingCharges,
      clearedBadItemCount,
      duration: state.elapsedMs,
    },
  ];
}

export function triggerRopeAbsorb(state: GameState): GameEvent[] {
  if (state.finished) return [];
  if (state.ropeAbsorbActive && state.elapsedMs >= state.ropeAbsorbEndTime) {
    updateRopeAbsorbLifecycle(state);
  }
  if (state.ropeAbsorbActive || state.ropeAbsorbCharges <= 0) return [];

  state.ropeAbsorbCharges -= 1;
  state.ropeAbsorbActive = true;
  state.ropeAbsorbStartTime = state.elapsedMs;
  state.ropeAbsorbEndTime = state.elapsedMs + ROPE_ABSORB_DURATION_MS;
  const absorbResult = absorbPositiveItemsOnScreen(state);
  return [
    {
      type: "rope_absorb",
      mode: state.mode,
      remainingCharges: state.ropeAbsorbCharges,
      absorbedItemCount: absorbResult.absorbedItemCount,
      scoreDelta: absorbResult.scoreDelta,
      duration: state.elapsedMs,
    },
  ];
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
  if (state.shrinkActive && state.elapsedMs >= state.shrinkEndTime) {
    state.shrinkActive = false;
    state.shrinkEndTime = 0;
  }
}

function updateMugwortSwingLifecycle(state: GameState): void {
  if (!state.mugwortSwingActive || state.elapsedMs < state.mugwortSwingEndTime) return;
  state.mugwortSwingActive = false;
  state.mugwortSwingStartTime = 0;
  state.mugwortSwingEndTime = 0;
  state.mugwortSwingDirection = state.mugwortSwingDirection === 1 ? -1 : 1;
}

function updateRopeAbsorbLifecycle(state: GameState): void {
  if (!state.ropeAbsorbActive || state.elapsedMs < state.ropeAbsorbEndTime) return;
  state.ropeAbsorbActive = false;
  state.ropeAbsorbStartTime = 0;
  state.ropeAbsorbEndTime = 0;
}

function updateOpeningBurst(state: GameState, rng: RandomSource): void {
  if (state.mode !== "endless" || state.openingBurstSpawned) return;
  state.openingBurstSpawned = true;
  const count = 2 + Math.floor(rng() * 2);
  for (let index = 0; index < count && canSpawnMoreItems(state); index += 1) {
    const definition = selectWeightedFrom(POSITIVE_ITEM_DEFINITIONS, rng);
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
  return selectWeightedFrom(NORMAL_ITEM_DEFINITIONS, rng);
}

export function getItemWeightStats(): { good: number; bad: number } {
  const stats = { good: 0, bad: 0 };
  for (const item of NORMAL_ITEM_DEFINITIONS) {
    if (item.kind === "good" || item.kind === "bad") {
      stats[item.kind] += item.weight;
    }
  }
  return stats;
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
  const maxActiveItems = Math.max(
    1,
    Math.round(
      getMaxActiveFallingItems(state.width, state.performanceTier, state.linkBonusActive) *
        state.settings.itemDensityMultiplier,
    ),
  );
  const activeItemCount = getActiveFallingItemCount(state);
  if (activeItemCount >= maxActiveItems) return false;
  if (state.mode === "timed") return state.elapsedMs < GAME_DURATION_MS - 250;
  return activeItemCount < maxActiveItems;
}

function getActiveFallingItemCount(state: GameState): number {
  let count = 0;
  for (const item of state.items) {
    if (!item.isDissolving) count += 1;
  }
  return count;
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
    : selectTimedItem(state, rng);
  spawnDefinition(state, definition, progress, rng, difficulty?.speedMultiplier ?? 1);
}

function spawnLinkLetter(state: GameState, letter: LinkLetter, rng: RandomSource): void {
  const definition = LINK_LETTER_DEFINITION_BY_LETTER.get(letter);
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

  const item = acquireFallingItem(state);
  item.id = state.nextId++;
  item.definitionId = definition.id;
  item.x = margin + rng() * Math.max(1, state.width - margin * 2);
  item.y = -drawSize.height - rng() * 80;
  item.size = maxSize;
  item.speed = speed;
  item.rotation = (rng() - 0.5) * 0.18;
  item.spin = (rng() - 0.5) * 0.34;
  item.wobble = rng() * Math.PI * 2;
  item.ageMs = 0;
  item.isDissolving = undefined;
  item.dissolveAgeMs = undefined;
  item.dissolveDurationMs = undefined;
  state.items.push(item);
}

function getNextSpawnIntervalMs(state: GameState, progress: number, rng: RandomSource): number {
  const spawnMultiplier = getActiveSpawnMultiplier(state);
  const densityMultiplier = state.settings.itemDensityMultiplier;
  if (state.mode === "endless") {
    const difficulty = getEndlessDifficulty(state.elapsedMs, state.endlessDifficultyId);
    return clamp(
      (difficulty.spawnIntervalMs + rng() * 70 - 35) / spawnMultiplier / densityMultiplier,
      getMinSpawnIntervalMs(state.width, state.performanceTier, state.linkBonusActive),
      900,
    );
  }
  const base = 680 - progress * 240;
  return clamp(
    (base + rng() * 170 - 60) / spawnMultiplier / densityMultiplier,
    getMinSpawnIntervalMs(state.width, state.performanceTier, false),
    760,
  );
}

function updateItems(state: GameState, dtMs: number, rng: RandomSource, events: GameEvent[]): void {
  const boatScale = getActiveBoatScale(state);
  const boat = getBoatMetrics(state.width, state.height, state.boatX, boatScale);
  let catchRects: Rect[] | null = null;
  let shieldRect: Rect | null = null;
  let pendingEndlessBonusStart = false;

  for (let index = state.items.length - 1; index >= 0; index -= 1) {
    const item = state.items[index];
    const definition = ITEM_DEFINITION_BY_ID.get(item.definitionId);
    if (!definition) {
      releaseFallingItemAt(state, index);
      continue;
    }

    item.ageMs += dtMs;
    if (item.isDissolving) {
      item.dissolveAgeMs = (item.dissolveAgeMs ?? 0) + dtMs;
      item.rotation += (item.spin * dtMs) / 1000;
      if (item.dissolveAgeMs > (item.dissolveDurationMs ?? BAD_ITEM_DISSOLVE_MS)) {
        releaseFallingItemAt(state, index);
      }
      continue;
    }

    const movementSpeedMultiplier = state.speedBuffActive ? 2 : 1;
    item.y += (item.speed * movementSpeedMultiplier * dtMs) / 1000;
    item.rotation += (item.spin * dtMs) / 1000;
    item.x += Math.sin(item.ageMs / 240 + item.wobble) * 0.22;

    const itemRect = getFallingItemRect(item, definition);
    if (isItemNearBoatCatchZone(itemRect, boat)) {
      if (definition.kind === "bad" && state.shieldActive) {
        shieldRect ??= getShieldCollisionRect(state.width, state.height, state.boatX, boatScale);
        if (rectsIntersect(itemRect, shieldRect)) {
          dissolveItem(state, item, "linkLetter");
          continue;
        }
      }

      catchRects ??= getCharacterCollisionRects(state.width, state.height, state.boatX, boatScale);
      if (intersectsAny(itemRect, catchRects)) {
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
            durationMs: getConfiguredBuffDurationMs(state, catchResult.buffType),
            duration: state.elapsedMs,
          });
        }
        if (state.mode === "endless" && state.health <= 0) {
          state.finished = true;
          events.push(createFinishedEvent(state));
        }
        releaseFallingItemAt(state, index);
        continue;
      }
    }

    if (item.y >= state.height + item.size) {
      if (
      definition.kind === "linkLetter" &&
      definition.linkLetter &&
      state.mode === "endless" &&
      !state.linkLettersCollected[definition.linkLetter]
      ) {
        scheduleMissedEndlessLinkLetter(state, rng);
      }
      releaseFallingItemAt(state, index);
    }
  }

  if (pendingEndlessBonusStart) {
    const clearedBadItemCount = dissolveBadItemsForLinkBonus(state, state.items);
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
}

function selectEndlessItem(state: GameState, difficulty: EndlessDifficulty, rng: RandomSource): ItemDefinition {
  const negativeRatio = clamp(difficulty.negativeRatio * state.settings.negativeItemMultiplier, 0, 0.5);
  const wantsNegative = canSpawnNegativeItems(state) && rng() < negativeRatio;
  return selectWeightedFrom(
    NORMAL_ITEM_DEFINITIONS,
    rng,
    undefined,
    (item) => item.kind === (wantsNegative ? "bad" : "good"),
  );
}

function selectTimedItem(state: GameState, rng: RandomSource): ItemDefinition {
  return selectWeightedFrom(
    NORMAL_ITEM_DEFINITIONS,
    rng,
    (item) => item.kind === "bad" ? item.weight * state.settings.negativeItemMultiplier : item.weight,
    (item) => item.kind !== "bad" || canSpawnNegativeItems(state),
  );
}

function selectTimedBuffDefinition(state: GameState, rng: RandomSource): ItemDefinition {
  const hasFreshBuff = hasWeightedCandidate(BUFF_ITEM_DEFINITIONS, (item) => {
    if (item.buffType === "x3" && state.timedX3Spawned) return false;
    if (item.buffType === "speed" && state.timedSpeedSpawned) return false;
    if (item.buffType === "shield" && state.timedShieldSpawnCount >= 2) return false;
    return true;
  });
  const weights: Record<BuffType, number> = {
    x2: 30,
    x3: 14,
    shield: 22,
    speed: 22,
    shrink: 12,
  };
  return selectWeightedFrom(
    BUFF_ITEM_DEFINITIONS,
    rng,
    (item) => weights[item.buffType ?? "x2"],
    hasFreshBuff
      ? (item) => {
        if (item.buffType === "x3" && state.timedX3Spawned) return false;
        if (item.buffType === "speed" && state.timedSpeedSpawned) return false;
        if (item.buffType === "shield" && state.timedShieldSpawnCount >= 2) return false;
        return true;
      }
      : (item) => item.buffType === "x2",
  );
}

function selectEndlessBuffDefinition(state: GameState, rng: RandomSource): ItemDefinition {
  const masterWeights: Record<BuffType, number> = {
    x2: 22,
    x3: 10,
    shield: 34,
    speed: 20,
    shrink: 14,
  };
  const normalWeights: Record<BuffType, number> = {
    x2: 26,
    x3: 13,
    shield: 23,
    speed: 26,
    shrink: 12,
  };
  const weights = state.endlessDifficultyId === "master" ? masterWeights : normalWeights;
  return selectWeightedFrom(
    BUFF_ITEM_DEFINITIONS,
    rng,
    (item) => weights[item.buffType ?? "x2"],
  );
}

function selectEndlessBonusItem(rng: RandomSource): ItemDefinition {
  const bonusWeights: Record<string, number> = {
    zongzi: 35,
    mugwort: 30,
    sachet: 22,
    rope: 13,
  };
  return selectWeightedFrom(
    POSITIVE_ITEM_DEFINITIONS,
    rng,
    (item) => bonusWeights[item.id] ?? item.weight,
  );
}

function selectWeightedFrom(
  items: readonly ItemDefinition[],
  rng: RandomSource,
  weightFor: (item: ItemDefinition) => number = (item) => item.weight,
  include: (item: ItemDefinition) => boolean = () => true,
): ItemDefinition {
  let totalWeight = 0;
  let fallback: ItemDefinition | null = null;
  for (const item of items) {
    if (!include(item)) continue;
    fallback ??= item;
    const weight = weightFor(item);
    if (weight > 0) totalWeight += weight;
  }
  if (!fallback) return items[0];
  if (totalWeight <= 0) return fallback;
  let cursor = rng() * totalWeight;
  for (const item of items) {
    if (!include(item)) continue;
    const weight = weightFor(item);
    if (weight <= 0) continue;
    cursor -= weight;
    if (cursor <= 0) return item;
  }
  return fallback;
}

function hasWeightedCandidate(
  items: readonly ItemDefinition[],
  include: (item: ItemDefinition) => boolean,
): boolean {
  for (const item of items) {
    if (include(item)) return true;
  }
  return false;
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
  if (definition.id === "mugwort") {
    addMugwortSwingCharges(state);
  }
  if (definition.id === "rope") {
    addRopeAbsorbCharges(state);
  }
  return { scoreDelta: delta };
}

function addMugwortSwingCharges(state: GameState): void {
  state.mugwortSwingCharges = Math.min(
    MAX_MUGWORT_SWING_CHARGES,
    state.mugwortSwingCharges + MUGWORT_SWINGS_PER_ITEM,
  );
}

function addRopeAbsorbCharges(state: GameState): void {
  state.ropeAbsorbCharges = Math.min(
    MAX_ROPE_ABSORB_CHARGES,
    state.ropeAbsorbCharges + ROPE_ABSORB_CHARGES_PER_ITEM,
  );
}

function applyCaughtBuff(state: GameState, buffType: BuffType): CatchResult {
  if (buffType === "x2" || buffType === "x3") {
    activateSpawnMultiplierBuff(state, buffType === "x3" ? 3 : 2);
  }
  if (buffType === "speed") {
    state.speedBuffActive = true;
    state.speedBuffEndTime = state.elapsedMs + getConfiguredBuffDurationMs(state, "speed");
  }
  if (buffType === "shield") {
    state.shieldActive = true;
    state.shieldEndTime = state.elapsedMs + getConfiguredBuffDurationMs(state, "shield");
  }
  if (buffType === "shrink") {
    state.shrinkActive = true;
    state.shrinkEndTime = state.elapsedMs + getConfiguredBuffDurationMs(state, "shrink");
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
  const durationType = requestedMultiplier === 3 ? "x3" : requestedMultiplier === 2 ? "x2" : "x3";
  state.spawnMultiplierEndTime = state.elapsedMs + getConfiguredBuffDurationMs(state, durationType);
  if (nextMultiplier === 5 && state.linkBonusActive) {
    state.x5NoBadUntilTime = Math.max(state.x5NoBadUntilTime, state.spawnMultiplierEndTime);
  }
}

function upgradeActiveMultiplierForLinkBonus(state: GameState): void {
  if (state.spawnMultiplier > 1 && state.elapsedMs < state.spawnMultiplierEndTime) {
    state.spawnMultiplier = 5;
    state.spawnMultiplierEndTime = state.elapsedMs + getConfiguredMultiplierBonusDurationMs(state);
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
    state.spawnMultiplierEndTime = state.elapsedMs + getConfiguredMultiplierBonusDurationMs(state);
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

export function isItemNearBoatCatchZone(itemRect: Rect, boat: Pick<BoatMetrics, "y" | "height">): boolean {
  const verticalPadding = Math.max(48, boat.height * 1.2);
  return itemRect.bottom >= boat.y - verticalPadding && itemRect.top <= boat.y + boat.height + verticalPadding;
}

function intersectsAny(rect: Rect, candidates: readonly Rect[]): boolean {
  for (const candidate of candidates) {
    if (rectsIntersect(rect, candidate)) return true;
  }
  return false;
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
  for (let index = state.floatTexts.length - 1; index >= 0; index -= 1) {
    const text = state.floatTexts[index];
    text.ageMs += dtMs;
    if (text.ageMs > text.durationMs) {
      removeArrayItemUnordered(state.floatTexts, index);
    }
  }
  if (state.floatTexts.length > budget.floatTextCap) {
    state.floatTexts.splice(0, state.floatTexts.length - budget.floatTextCap);
  }

  for (let index = state.bursts.length - 1; index >= 0; index -= 1) {
    const burst = state.bursts[index];
    burst.ageMs += dtMs;
    if (burst.ageMs > burst.durationMs) {
      removeArrayItemUnordered(state.bursts, index);
    }
  }
  if (state.bursts.length > budget.burstCap) {
    state.bursts.splice(0, state.bursts.length - budget.burstCap);
  }
}

function hasActiveBuffItem(state: GameState): boolean {
  for (const item of state.items) {
    if (item.isDissolving) continue;
    if (ITEM_DEFINITION_BY_ID.get(item.definitionId)?.kind === "buff") return true;
  }
  return false;
}

function createEmptyLinkCollection(): Record<LinkLetter, boolean> {
  return { L: false, I: false, N: false, K: false };
}

function getMissingLinkLetters(state: GameState): LinkLetter[] {
  const letters: LinkLetter[] = [];
  for (const letter of LINK_LETTERS) {
    if (!state.linkLettersCollected[letter]) letters.push(letter);
  }
  return letters;
}

function hasActiveLinkLetter(state: GameState): boolean {
  for (const item of state.items) {
    if (item.isDissolving) continue;
    if (ITEM_DEFINITION_BY_ID.get(item.definitionId)?.kind === "linkLetter") return true;
  }
  return false;
}

function getCollectedLinkCount(state: GameState): number {
  let count = 0;
  for (const letter of LINK_LETTERS) {
    if (state.linkLettersCollected[letter]) count += 1;
  }
  return count;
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
    const definition = ITEM_DEFINITION_BY_ID.get(item.definitionId);
    if (definition?.kind !== "bad" || item.isDissolving) continue;
    dissolveItem(state, item, "linkLetter");
    clearedBadItemCount += 1;
  }
  return clearedBadItemCount;
}

function dissolveBadItemsInMugwortArc(state: GameState): number {
  const arc = getMugwortSwingArc(state.width, state.height, state.boatX, getActiveBoatScale(state));
  let clearedBadItemCount = 0;
  for (const item of state.items) {
    const definition = ITEM_DEFINITION_BY_ID.get(item.definitionId);
    if (definition?.kind !== "bad" || item.isDissolving) continue;
    const itemRect = getFallingItemRect(item, definition);
    const itemCenterX = itemRect.x + itemRect.width / 2;
    const itemCenterY = itemRect.y + itemRect.height / 2;
    const dx = itemCenterX - arc.centerX;
    const dy = itemCenterY - arc.centerY;
    if (itemCenterY > arc.centerY || dx * dx + dy * dy > arc.radius * arc.radius) continue;
    dissolveItem(state, item, "good");
    clearedBadItemCount += 1;
  }
  return clearedBadItemCount;
}

function absorbPositiveItemsOnScreen(state: GameState): { absorbedItemCount: number; scoreDelta: number } {
  let absorbedItemCount = 0;
  let scoreDelta = 0;
  for (const item of state.items) {
    const definition = ITEM_DEFINITION_BY_ID.get(item.definitionId);
    if (definition?.kind !== "good" || item.isDissolving) continue;
    const itemRect = getFallingItemRect(item, definition);
    if (itemRect.bottom < 0 || itemRect.top > state.height) continue;
    const catchResult = applyCaughtItem(state, definition);
    scoreDelta += catchResult.scoreDelta;
    dissolveItem(state, item, "good");
    pushFloatText(state, createFloatText(state, definition, catchResult, item.x, item.y));
    absorbedItemCount += 1;
  }
  return { absorbedItemCount, scoreDelta };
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

function acquireFallingItem(state: GameState): FallingItem {
  return state.itemPool.pop() ?? {
    id: 0,
    definitionId: "",
    x: 0,
    y: 0,
    size: 0,
    speed: 0,
    rotation: 0,
    spin: 0,
    wobble: 0,
    ageMs: 0,
  };
}

function releaseFallingItemAt(state: GameState, index: number): void {
  const item = state.items[index];
  const last = state.items.pop();
  if (index < state.items.length && last) {
    state.items[index] = last;
  }
  if (state.itemPool.length >= MAX_POOLED_FALLING_ITEMS) return;
  item.isDissolving = undefined;
  item.dissolveAgeMs = undefined;
  item.dissolveDurationMs = undefined;
  state.itemPool.push(item);
}

function removeArrayItemUnordered<T>(items: T[], index: number): void {
  const last = items.pop();
  if (index < items.length && last !== undefined) {
    items[index] = last;
  }
}

function getBuffLabel(buffType: BuffType): string {
  if (buffType === "x2") return "福气 X2";
  if (buffType === "x3") return "福气 X3";
  if (buffType === "speed") return "疾风接福";
  if (buffType === "shield") return "艾草护盾";
  return "福舟变小";
}

function getConfiguredBuffDurationMs(state: GameState, buffType: BuffType): number {
  return state.settings.buffDurationsMs[buffType] ?? getDefaultBuffDurationMs(buffType);
}

function getConfiguredMultiplierBonusDurationMs(state: GameState): number {
  return Math.max(
    getConfiguredBuffDurationMs(state, "x2"),
    getConfiguredBuffDurationMs(state, "x3"),
  );
}

function getDefaultBuffDurationMs(buffType: BuffType): number {
  if (buffType === "speed") return SPEED_BUFF_DURATION_MS;
  if (buffType === "shield") return SHIELD_BUFF_DURATION_MS;
  if (buffType === "shrink") return SHRINK_BUFF_DURATION_MS;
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
