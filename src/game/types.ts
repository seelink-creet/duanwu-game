export type LinkLetter = "L" | "I" | "N" | "K";
export type BuffType = "x2" | "x3" | "speed" | "shield" | "shrink";
export type ItemKind = "good" | "bad" | "linkLetter" | "buff";
export type GameMode = "timed" | "endless";
export type EndlessDifficultyId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | "master";
export type PerformanceTier = "high" | "medium" | "low";
export type SettingsPreset = "default" | "easy" | "custom";

export interface BuffDurationSettings {
  x2: number;
  x3: number;
  speed: number;
  shield: number;
  shrink: number;
}

export interface GameSettings {
  preset: SettingsPreset;
  buffDurationsMs: BuffDurationSettings;
  shrinkScale: number;
  itemDensityMultiplier: number;
  negativeItemMultiplier: number;
}

export interface SourceRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ItemDefinition {
  id: string;
  label: string;
  points: number;
  kind: ItemKind;
  linkLetter?: LinkLetter;
  buffType?: BuffType;
  weight: number;
  imageUrl: string;
  source: SourceRect;
}

export interface CharacterConfig {
  id: "child_drummer" | "white_zongzi_row" | "green_zongzi_row";
  label: string;
  sheetImageUrl: string;
  sheetJsonUrl: string;
  fallbackFrameUrls: [string, string];
  anchorX: number;
  anchorY: number;
  widthRatio: number;
  offsetX: number;
  offsetY: number;
  collisionWidthRatio: number;
  collisionHeightRatio: number;
  collisionOffsetXRatio: number;
  collisionOffsetYRatio: number;
  fps: number;
  layer: number;
}

export interface SheetJsonFrame {
  index: number;
  name: string;
  duration_ms?: number;
  frame: SourceRect;
}

export interface SheetJson {
  image: string;
  frame_count: number;
  duration_ms?: number;
  frames: SheetJsonFrame[];
}

export interface SpriteFrameAsset {
  image: CanvasImageSource;
  source: SourceRect;
  durationMs: number;
}

export interface CharacterRuntimeAsset {
  config: CharacterConfig;
  frames: SpriteFrameAsset[];
  usedFallback: boolean;
}

export interface ImageRuntimeAsset {
  image: CanvasImageSource;
  source: SourceRect;
}

export interface VisualAssets {
  backgrounds: {
    home: HTMLImageElement;
    game: HTMLImageElement;
    result: HTMLImageElement;
    resultVariants: Record<string, HTMLImageElement>;
  };
  boat: {
    back: ImageRuntimeAsset;
    front: ImageRuntimeAsset;
    shield: ImageRuntimeAsset;
  };
  characters: CharacterRuntimeAsset[];
  items: Record<string, ImageRuntimeAsset>;
}

export interface FallingItem {
  id: number;
  definitionId: string;
  x: number;
  y: number;
  size: number;
  speed: number;
  rotation: number;
  spin: number;
  wobble: number;
  ageMs: number;
  isDissolving?: boolean;
  dissolveAgeMs?: number;
  dissolveDurationMs?: number;
}

export interface FloatText {
  id: number;
  text: string;
  x: number;
  y: number;
  ageMs: number;
  durationMs: number;
  kind: ItemKind;
}

export interface BurstEffect {
  id: number;
  x: number;
  y: number;
  ageMs: number;
  durationMs: number;
  kind: ItemKind;
}

export interface GameState {
  mode: GameMode;
  width: number;
  height: number;
  elapsedMs: number;
  remainingMs: number;
  score: number;
  health: number;
  maxHealth: number;
  difficultyLevel: number;
  endlessDifficultyId: EndlessDifficultyId;
  endlessDifficultyLabel: string;
  scoreMultiplier: number;
  settings: GameSettings;
  boatX: number;
  boatTargetX: number;
  performanceTier: PerformanceTier;
  items: FallingItem[];
  itemPool: FallingItem[];
  floatTexts: FloatText[];
  bursts: BurstEffect[];
  linkLettersCollected: Record<LinkLetter, boolean>;
  timedLinkLettersSpawned: Record<LinkLetter, boolean>;
  hasLinkBonus: boolean;
  linkBonusCount: number;
  linkBonusActive: boolean;
  linkBonusStartTime: number;
  linkBonusEndTime: number;
  linkBonusCooldownEndTime: number;
  lastLinkSpawnTime: number;
  nextLinkSpawnTime: number;
  spawnMultiplier: 1 | 2 | 3 | 5;
  spawnMultiplierEndTime: number;
  x5NoBadUntilTime: number;
  speedBuffActive: boolean;
  speedBuffEndTime: number;
  shieldActive: boolean;
  shieldEndTime: number;
  shrinkActive: boolean;
  shrinkEndTime: number;
  mugwortSwingCharges: number;
  mugwortSwingActive: boolean;
  mugwortSwingStartTime: number;
  mugwortSwingEndTime: number;
  mugwortSwingDirection: -1 | 1;
  ropeAbsorbCharges: number;
  ropeAbsorbActive: boolean;
  ropeAbsorbStartTime: number;
  ropeAbsorbEndTime: number;
  nextBuffSpawnTime: number;
  timedBuffSpawnCount: number;
  timedX3Spawned: boolean;
  timedSpeedSpawned: boolean;
  timedShieldSpawnCount: number;
  openingBurstSpawned: boolean;
  nextSpawnInMs: number;
  nextId: number;
  finished: boolean;
}

export type GameEvent =
  | {
      type: "link_letter_spawn";
      mode: GameMode;
      letter: LinkLetter;
      finalScore: number;
      linkBonusCount: number;
      duration: number;
    }
  | {
      type: "link_letter_collect";
      mode: GameMode;
      letter: LinkLetter;
      collectedCount: number;
      finalScore: number;
      linkBonusCount: number;
      duration: number;
    }
  | {
      type: "link_bonus_complete";
      mode: GameMode;
      scoreDelta: number;
      finalScore: number;
      linkBonusCount: number;
      duration: number;
    }
  | {
      type: "link_bonus_start";
      mode: "endless";
      finalScore: number;
      currentScore: number;
      health: number;
      linkBonusCount: number;
      duration: number;
      clearedBadItemCount: number;
    }
  | {
      type: "link_bonus_end";
      mode: "endless";
      finalScore: number;
      currentScore: number;
      health: number;
      linkBonusCount: number;
      duration: number;
    }
  | {
      type: "link_bonus_clear_bad_items";
      mode: "endless";
      finalScore: number;
      currentScore: number;
      health: number;
      linkBonusCount: number;
      duration: number;
      clearedBadItemCount: number;
    }
  | {
      type: "caught";
      definition: ItemDefinition;
      scoreDelta: number;
      x: number;
      y: number;
    }
  | {
      type: "mugwort_swing";
      mode: GameMode;
      remainingCharges: number;
      clearedBadItemCount: number;
      duration: number;
    }
  | {
      type: "rope_absorb";
      mode: GameMode;
      remainingCharges: number;
      absorbedItemCount: number;
      scoreDelta: number;
      duration: number;
    }
  | {
      type: "buff_activated";
      mode: GameMode;
      buffType: BuffType;
      spawnMultiplier: 1 | 2 | 3 | 5;
      durationMs: number;
      duration: number;
    }
  | { type: "countdown"; second: number }
  | {
      type: "finished";
      mode: GameMode;
      score: number;
      rawScore: number;
      elapsedMs: number;
      hasLinkBonus: boolean;
      linkBonusCount: number;
      endlessDifficultyId: EndlessDifficultyId;
      endlessDifficultyLabel: string;
      scoreMultiplier: number;
    };

export interface ResultData {
  mode: GameMode;
  score: number;
  title: string;
  blessing: string;
  hasLinkBonus: boolean;
  linkBonusCount: number;
  rawScore?: number;
  elapsedMs?: number;
  endlessDifficultyId?: EndlessDifficultyId;
  endlessDifficultyLabel?: string;
  scoreMultiplier?: number;
  record?: EndlessRecord;
  isNewRecord?: boolean;
}

export type RandomSource = () => number;

export interface EndlessRecord {
  bestScore: number;
  bestTimeMs: number;
}
