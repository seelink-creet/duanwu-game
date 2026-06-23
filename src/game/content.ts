import type { BuffType, CharacterConfig, ItemDefinition, LinkLetter, SourceRect } from "./types";
import boatAtlas from "../../assets_runtime/01_boat/boat_atlas.json";
import itemAtlas from "../../assets_runtime/03_items/items_atlas.json";

export const DESIGN_WIDTH = 390;
export const DESIGN_HEIGHT = 844;
export const GAME_DURATION_MS = 20_000;
export const LINK_LETTERS = ["L", "I", "N", "K"] as const satisfies readonly LinkLetter[];

const ITEM_ATLAS_URL = new URL("../../assets_runtime/03_items/items_atlas.png", import.meta.url).href;
const BOAT_ATLAS_URL = new URL("../../assets_runtime/01_boat/boat_atlas.png", import.meta.url).href;
const CHARACTER_ATLAS_URL = new URL("../../assets_runtime/02_characters/characters_atlas.png", import.meta.url)
  .href;
type BoatAtlasLayer = keyof typeof boatAtlas.layers;
type ItemAtlasId = keyof typeof itemAtlas.items;

function getBoatAtlasSource(layer: BoatAtlasLayer): SourceRect {
  const source = boatAtlas.layers[layer];
  return { x: source.x, y: source.y, w: source.w, h: source.h };
}

function getItemAtlasSource(id: ItemAtlasId): SourceRect {
  const source = itemAtlas.items[id].source;
  return { x: source.x, y: source.y, w: source.w, h: source.h };
}

const ITEM_ICON_URLS: Record<string, string> = {
  zongzi: new URL("../../assets_runtime/03_items/frames/item_zongzi.png", import.meta.url).href,
  mugwort: new URL("../../assets_runtime/03_items/frames/item_mugwort.png", import.meta.url).href,
  sachet: new URL("../../assets_runtime/03_items/frames/item_sachet.png", import.meta.url).href,
  rope: new URL("../../assets_runtime/03_items/frames/item_rope.png", import.meta.url).href,
  cloud: new URL("../../assets_runtime/03_items/frames/item_cloud.png", import.meta.url).href,
  bug: new URL("../../assets_runtime/03_items/frames/item_bug.png", import.meta.url).href,
  letter_l: new URL("../../assets_runtime/03_items/frames/link_letters/item_letter_l.png", import.meta.url)
    .href,
  letter_i: new URL("../../assets_runtime/03_items/frames/link_letters/item_letter_i.png", import.meta.url)
    .href,
  letter_n: new URL("../../assets_runtime/03_items/frames/link_letters/item_letter_n.png", import.meta.url)
    .href,
  letter_k: new URL("../../assets_runtime/03_items/frames/link_letters/item_letter_k.png", import.meta.url)
    .href,
  buff_x2: new URL("../../assets_runtime/03_items/buff/buff_x2.png", import.meta.url).href,
  buff_x3: new URL("../../assets_runtime/03_items/buff/buff_x3.png", import.meta.url).href,
  buff_speed: new URL("../../assets_runtime/03_items/buff/buff_speed.png", import.meta.url).href,
  buff_hudun: new URL("../../assets_runtime/03_items/buff/buff_hudun.png", import.meta.url).href,
  buff_small: new URL("../../assets_runtime/03_items/buff/buff_small.png", import.meta.url).href,
};

export function getItemIconUrl(itemId: string): string {
  return ITEM_ICON_URLS[itemId] ?? ITEM_ATLAS_URL;
}

const CATALOG_ITEM_ICON_URLS: Record<string, string> = {
  zongzi: new URL("../../assets_runtime/03_items/catalog/item_zongzi.png", import.meta.url).href,
  mugwort: new URL("../../assets_runtime/03_items/catalog/item_mugwort.png", import.meta.url).href,
  sachet: new URL("../../assets_runtime/03_items/catalog/item_sachet.png", import.meta.url).href,
  rope: new URL("../../assets_runtime/03_items/catalog/item_rope.png", import.meta.url).href,
};

export function getCatalogItemIconUrl(itemId: string): string {
  return CATALOG_ITEM_ICON_URLS[itemId] ?? getItemIconUrl(itemId);
}

export const BACKGROUND_URLS = {
  home: new URL("../../assets_runtime/04_backgrounds/home_bg.webp", import.meta.url).href,
  game: new URL("../../assets_runtime/04_backgrounds/game_bg.webp", import.meta.url).href,
  result: new URL("../../assets_runtime/04_backgrounds/result_bg.webp", import.meta.url).href,
  resultVariants: {
    result_bg_01: new URL("../../assets_runtime/04_backgrounds/result_bg_01.webp", import.meta.url).href,
    result_bg_02: new URL("../../assets_runtime/04_backgrounds/result_bg_02.webp", import.meta.url).href,
    result_bg_03: new URL("../../assets_runtime/04_backgrounds/result_bg_03.webp", import.meta.url).href,
    result_bg_04: new URL("../../assets_runtime/04_backgrounds/result_bg_04.webp", import.meta.url).href,
  },
} as const;

export const BOAT_CONFIG = {
  backImageUrl: BOAT_ATLAS_URL,
  frontImageUrl: BOAT_ATLAS_URL,
  shieldImageUrl: BOAT_ATLAS_URL,
  source: getBoatAtlasSource("back"),
  backSource: getBoatAtlasSource("back"),
  frontSource: getBoatAtlasSource("front"),
  shieldSource: getBoatAtlasSource("shield"),
  widthRatio: 0.32,
  minWidth: 232,
  maxWidth: 320,
  centerYRatio: 0.77,
  backLayer: 0,
  backOffsetX: 0,
  backOffsetY: 0,
  backScale: 1,
  frontLayer: 10,
  frontOffsetX: 0,
  frontOffsetY: -8,
  frontScale: 1,
  collision: {
    xRatio: 0.16,
    yRatio: 0.48,
    widthRatio: 0.72,
    heightRatio: 0.28,
  },
};

export const CHARACTER_CONFIGS: CharacterConfig[] = [
  {
    id: "white_zongzi_row",
    label: "白粽子划手",
    sheetImageUrl: CHARACTER_ATLAS_URL,
    sheetJsonUrl: new URL(
      "../../assets_runtime/02_characters/white_zongzi_row/sprite-sheet/sheet.json",
      import.meta.url,
    ).href,
    fallbackFrameUrls: [
      new URL("../../assets_runtime/02_characters/white_zongzi_row/frames/frame_001.png", import.meta.url)
        .href,
      new URL("../../assets_runtime/02_characters/white_zongzi_row/frames/frame_002.png", import.meta.url)
        .href,
    ],
    anchorX: 0.605,
    anchorY: 0.54,
    widthRatio: 0.36,
    offsetX: -3,
    offsetY: 8,
    collisionWidthRatio: 0.52,
    collisionHeightRatio: 0.58,
    collisionOffsetXRatio: 0.02,
    collisionOffsetYRatio: 0.14,
    fps: 7,
    layer: 1,
  },
  {
    id: "green_zongzi_row",
    label: "绿粽子划手",
    sheetImageUrl: CHARACTER_ATLAS_URL,
    sheetJsonUrl: new URL(
      "../../assets_runtime/02_characters/green_zongzi_row/sprite-sheet/sheet.json",
      import.meta.url,
    ).href,
    fallbackFrameUrls: [
      new URL("../../assets_runtime/02_characters/green_zongzi_row/frames/frame_001.png", import.meta.url)
        .href,
      new URL("../../assets_runtime/02_characters/green_zongzi_row/frames/frame_002.png", import.meta.url)
        .href,
    ],
    anchorX: 0.72,
    anchorY: 0.55,
    widthRatio: 0.36,
    offsetX: 4,
    offsetY: 8,
    collisionWidthRatio: 0.58,
    collisionHeightRatio: 0.58,
    collisionOffsetXRatio: -0.02,
    collisionOffsetYRatio: 0.12,
    fps: 7,
    layer: 2,
  },
  {
    id: "child_drummer",
    label: "小鼓手",
    sheetImageUrl: CHARACTER_ATLAS_URL,
    sheetJsonUrl: new URL(
      "../../assets_runtime/02_characters/child_drummer/sprite-sheet/sheet.json",
      import.meta.url,
    ).href,
    fallbackFrameUrls: [
      new URL("../../assets_runtime/02_characters/child_drummer/frames/frame_001.png", import.meta.url)
        .href,
      new URL("../../assets_runtime/02_characters/child_drummer/frames/frame_002.png", import.meta.url)
        .href,
    ],
    anchorX: 0.435,
    anchorY: 0.5,
    widthRatio: 0.36,
    offsetX: 2,
    offsetY: 8,
    collisionWidthRatio: 0.46,
    collisionHeightRatio: 0.58,
    collisionOffsetXRatio: 0,
    collisionOffsetYRatio: 0.12,
    fps: 7,
    layer: 3,
  },
];

export const ITEM_DEFINITIONS: ItemDefinition[] = [
  {
    id: "zongzi",
    label: "粽子",
    points: 10,
    kind: "good",
    weight: 26,
    imageUrl: ITEM_ATLAS_URL,
    source: getItemAtlasSource("zongzi"),
  },
  {
    id: "mugwort",
    label: "艾草",
    points: 15,
    kind: "good",
    weight: 22,
    imageUrl: ITEM_ATLAS_URL,
    source: getItemAtlasSource("mugwort"),
  },
  {
    id: "sachet",
    label: "香囊",
    points: 20,
    kind: "good",
    weight: 18,
    imageUrl: ITEM_ATLAS_URL,
    source: getItemAtlasSource("sachet"),
  },
  {
    id: "rope",
    label: "五彩绳",
    points: 25,
    kind: "good",
    weight: 16,
    imageUrl: ITEM_ATLAS_URL,
    source: getItemAtlasSource("rope"),
  },
  {
    id: "letter_l",
    label: "L",
    points: 20,
    kind: "linkLetter",
    linkLetter: "L",
    weight: 0,
    imageUrl: ITEM_ATLAS_URL,
    source: getItemAtlasSource("letter_l"),
  },
  {
    id: "letter_i",
    label: "I",
    points: 20,
    kind: "linkLetter",
    linkLetter: "I",
    weight: 0,
    imageUrl: ITEM_ATLAS_URL,
    source: getItemAtlasSource("letter_i"),
  },
  {
    id: "letter_n",
    label: "N",
    points: 20,
    kind: "linkLetter",
    linkLetter: "N",
    weight: 0,
    imageUrl: ITEM_ATLAS_URL,
    source: getItemAtlasSource("letter_n"),
  },
  {
    id: "letter_k",
    label: "K",
    points: 20,
    kind: "linkLetter",
    linkLetter: "K",
    weight: 0,
    imageUrl: ITEM_ATLAS_URL,
    source: getItemAtlasSource("letter_k"),
  },
  {
    id: "buff_x2",
    label: "福气 X2",
    points: 0,
    kind: "buff",
    buffType: "x2",
    weight: 0,
    imageUrl: ITEM_ATLAS_URL,
    source: getItemAtlasSource("buff_x2"),
  },
  {
    id: "buff_x3",
    label: "福气 X3",
    points: 0,
    kind: "buff",
    buffType: "x3",
    weight: 0,
    imageUrl: ITEM_ATLAS_URL,
    source: getItemAtlasSource("buff_x3"),
  },
  {
    id: "buff_speed",
    label: "疾风接福",
    points: 0,
    kind: "buff",
    buffType: "speed",
    weight: 0,
    imageUrl: ITEM_ATLAS_URL,
    source: getItemAtlasSource("buff_speed"),
  },
  {
    id: "buff_hudun",
    label: "艾草护盾",
    points: 0,
    kind: "buff",
    buffType: "shield",
    weight: 0,
    imageUrl: ITEM_ATLAS_URL,
    source: getItemAtlasSource("buff_hudun"),
  },
  {
    id: "buff_small",
    label: "福舟变小",
    points: 0,
    kind: "buff",
    buffType: "shrink",
    weight: 0,
    imageUrl: ITEM_ATLAS_URL,
    source: getItemAtlasSource("buff_small"),
  },
  {
    id: "cloud",
    label: "乌云",
    points: -10,
    kind: "bad",
    weight: 12,
    imageUrl: ITEM_ATLAS_URL,
    source: getItemAtlasSource("cloud"),
  },
  {
    id: "bug",
    label: "小病虫",
    points: -15,
    kind: "bad",
    weight: 8,
    imageUrl: ITEM_ATLAS_URL,
    source: getItemAtlasSource("bug"),
  },
];

export const ITEM_DEFINITION_BY_ID: ReadonlyMap<string, ItemDefinition> = new Map(
  ITEM_DEFINITIONS.map((item) => [item.id, item]),
);

export const NORMAL_ITEM_DEFINITIONS: readonly ItemDefinition[] = ITEM_DEFINITIONS.filter((item) =>
  item.kind === "good" || item.kind === "bad"
);

export const POSITIVE_ITEM_DEFINITIONS: readonly ItemDefinition[] = ITEM_DEFINITIONS.filter((item) =>
  item.kind === "good"
);

export const BUFF_ITEM_DEFINITIONS: readonly (ItemDefinition & { buffType: BuffType })[] = ITEM_DEFINITIONS.filter(
  (item): item is ItemDefinition & { buffType: BuffType } => item.kind === "buff" && item.buffType !== undefined,
);

export const LINK_LETTER_DEFINITION_BY_LETTER: ReadonlyMap<LinkLetter, ItemDefinition> = new Map(
  ITEM_DEFINITIONS
    .filter((item): item is ItemDefinition & { linkLetter: LinkLetter } =>
      item.kind === "linkLetter" && item.linkLetter !== undefined
    )
    .map((item) => [item.linkLetter, item]),
);

export const BLESSINGS = [
  "粽有好运，舟到福来",
  "端午安康，百事顺遂",
  "艾香入户，福气满屋",
  "五彩绕腕，好运常伴",
  "一舟接福，全年不堵",
  "龙舟破浪，好事成双",
  "好运上岸，福气进门",
] as const;

export const AUDIO_MANIFEST = {
  bgm: {
    home: new URL("../../assets/06_audio/bgm/home_bgm.m4a", import.meta.url).href,
    game: new URL("../../assets/06_audio/bgm/game_bgm.m4a", import.meta.url).href,
    result: new URL("../../assets/06_audio/bgm/result_jingle.m4a", import.meta.url).href,
  },
  sfx: {
    uiClick: new URL("../../assets/06_audio/sfx/ui_click.m4a", import.meta.url).href,
    start: new URL("../../assets/06_audio/sfx/start.m4a", import.meta.url).href,
    readyGo: new URL("../../assets/06_audio/sfx/readygo.m4a", import.meta.url).href,
    catchGood01: new URL("../../assets/06_audio/sfx/catch_good_01.m4a", import.meta.url).href,
    catchGood02: new URL("../../assets/06_audio/sfx/catch_good_02.m4a", import.meta.url).href,
    catchBad: new URL("../../assets/06_audio/sfx/catch_bad.m4a", import.meta.url).href,
    countdownTick: new URL("../../assets/06_audio/sfx/countdown_tick.m4a", import.meta.url).href,
    gameFinish: new URL("../../assets/06_audio/sfx/game_finish.m4a", import.meta.url).href,
    linkBonus: new URL("../../assets/06_audio/sfx/link_bonus.m4a", import.meta.url).href,
    mugwortSwing: new URL("../../assets/06_audio/sfx/aicao_through.m4a", import.meta.url).href,
    ropeAbsorb: new URL("../../assets/06_audio/sfx/wcs_xishou.m4a", import.meta.url).href,
  },
  voice: {
    gameStart: new URL(
      "../../assets/06_audio/voice/intro/voice_game_start_01.m4a",
      import.meta.url,
    ).href,
    countdown3s: new URL(
      "../../assets/06_audio/voice/intro/voice_countdown_3s.m4a",
      import.meta.url,
    ).href,
    results: [
      new URL("../../assets/06_audio/voice/result/voice_result_01.m4a", import.meta.url).href,
      new URL("../../assets/06_audio/voice/result/voice_result_02.m4a", import.meta.url).href,
      new URL("../../assets/06_audio/voice/result/voice_result_03.m4a", import.meta.url).href,
      new URL("../../assets/06_audio/voice/result/voice_result_04.m4a", import.meta.url).href,
      new URL("../../assets/06_audio/voice/result/voice_result_05.m4a", import.meta.url).href,
      new URL("../../assets/06_audio/voice/result/voice_result_06.m4a", import.meta.url).href,
      new URL("../../assets/06_audio/voice/result/voice_result_07.m4a", import.meta.url).href,
      new URL("../../assets/06_audio/voice/result/voice_result_08.m4a", import.meta.url).href,
      new URL("../../assets/06_audio/voice/result/voice_result_09.m4a", import.meta.url).href,
      new URL("../../assets/06_audio/voice/result/voice_result_10.m4a", import.meta.url).href,
      new URL("../../assets/06_audio/voice/result/voice_result_11.m4a", import.meta.url).href,
    ],
  },
} as const;
