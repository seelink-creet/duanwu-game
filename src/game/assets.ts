import { BACKGROUND_URLS, BOAT_CONFIG, CHARACTER_CONFIGS, ITEM_DEFINITIONS } from "./content";
import type {
  CharacterConfig,
  CharacterRuntimeAsset,
  ImageRuntimeAsset,
  SheetJson,
  SpriteFrameAsset,
  VisualAssets,
} from "./types";

export async function loadVisualAssets(): Promise<VisualAssets> {
  const [home, game, result, resultVariants, boatBack, boatFront, boatShield, characters, itemEntries] = await Promise.all([
    loadImage(BACKGROUND_URLS.home),
    loadImage(BACKGROUND_URLS.game),
    loadImage(BACKGROUND_URLS.result),
    Promise.all(
      Object.entries(BACKGROUND_URLS.resultVariants).map(async ([key, url]) => {
        const image = await loadImage(url);
        return [key, image] as const;
      }),
    ),
    loadImage(BOAT_CONFIG.backImageUrl).then((image) => ({
      image,
      source: BOAT_CONFIG.source,
    })),
    loadImage(BOAT_CONFIG.frontImageUrl).then((image) => ({
      image,
      source: BOAT_CONFIG.source,
    })),
    loadImage(BOAT_CONFIG.shieldImageUrl).then((image) => ({
      image,
      source: BOAT_CONFIG.shieldSource,
    })),
    Promise.all(CHARACTER_CONFIGS.map(loadCharacterAsset)),
    Promise.all(
      ITEM_DEFINITIONS.map(async (definition) => {
        const image = await loadImage(definition.imageUrl);
        return [
          definition.id,
          {
            image,
            source: definition.source,
          } satisfies ImageRuntimeAsset,
        ] as const;
      }),
    ),
  ]);

  return {
    backgrounds: { home, game, result, resultVariants: Object.fromEntries(resultVariants) },
    boat: {
      back: boatBack,
      front: boatFront,
      shield: boatShield,
    },
    characters: characters.sort((a, b) => a.config.layer - b.config.layer),
    items: Object.fromEntries(itemEntries),
  };
}

export function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Failed to load image: ${url}`));
    image.src = url;
  });
}

async function loadCharacterAsset(config: CharacterConfig): Promise<CharacterRuntimeAsset> {
  try {
    const [image, sheet] = await Promise.all([
      loadImage(config.sheetImageUrl),
      fetchJson<SheetJson>(config.sheetJsonUrl),
    ]);
    const frames: SpriteFrameAsset[] = sheet.frames.map((frame) => ({
      image,
      source: frame.frame,
      durationMs: frame.duration_ms ?? sheet.duration_ms ?? Math.round(1000 / config.fps),
    }));
    if (frames.length >= 2) {
      return { config, frames, usedFallback: false };
    }
  } catch (error) {
    console.warn(`Sprite sheet failed for ${config.id}, falling back to frames.`, error);
  }

  const frameImages = await Promise.all(config.fallbackFrameUrls.map(loadImage));
  const frames: SpriteFrameAsset[] = frameImages.map((image) => ({
    image,
    source: { x: 0, y: 0, w: image.naturalWidth, h: image.naturalHeight },
    durationMs: Math.round(1000 / config.fps),
  }));
  return { config, frames, usedFallback: true };
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to load JSON: ${url}`);
  }
  return response.json() as Promise<T>;
}
