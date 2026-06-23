import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  BACKGROUND_URLS,
  BOAT_CONFIG,
  CHARACTER_CONFIGS,
  ITEM_DEFINITIONS,
  getCatalogItemIconUrl,
  getItemIconUrl,
} from "./content";
import type { SheetJson, SourceRect } from "./types";

describe("runtime image asset budget", () => {
  it("loads optimized runtime backgrounds within mobile decode limits", () => {
    const backgroundUrls = [
      BACKGROUND_URLS.home,
      BACKGROUND_URLS.game,
      BACKGROUND_URLS.result,
      ...Object.values(BACKGROUND_URLS.resultVariants),
    ];

    for (const url of backgroundUrls) {
      expect(url).toContain("assets_runtime/04_backgrounds/");
      expect(url).toContain(".webp");
      expect(readImageDimensions(url)).toMatchObject({
        width: expect.any(Number),
        height: expect.any(Number),
      });
      const dimensions = readImageDimensions(url);
      expect(dimensions.width).toBeLessThanOrEqual(900);
      expect(dimensions.height).toBeLessThanOrEqual(1600);
    }
  });

  it("loads optimized runtime boat layers and shield", () => {
    const boatUrls = [BOAT_CONFIG.backImageUrl, BOAT_CONFIG.frontImageUrl, BOAT_CONFIG.shieldImageUrl];
    expect(new Set(boatUrls).size).toBe(1);
    expect(BOAT_CONFIG.backImageUrl).toContain("assets_runtime/01_boat/boat_atlas.png");

    const boatAtlasDimensions = readImageDimensions(BOAT_CONFIG.backImageUrl);
    expect(boatAtlasDimensions.width).toBeLessThanOrEqual(320);
    expect(boatAtlasDimensions.height).toBeLessThanOrEqual(64);
    expect(readBoatSource("backSource")).toMatchObject({ w: 100 });
    expect(readBoatSource("frontSource")).toMatchObject({ w: 100 });
    expect(BOAT_CONFIG.shieldSource).toEqual({
      x: expect.any(Number),
      y: expect.any(Number),
      w: 100,
      h: 27,
    });
    for (const source of [readBoatSource("backSource"), readBoatSource("frontSource"), BOAT_CONFIG.shieldSource]) {
      expect(source.x + source.w).toBeLessThanOrEqual(boatAtlasDimensions.width);
      expect(source.y + source.h).toBeLessThanOrEqual(boatAtlasDimensions.height);
    }
  });

  it("loads all falling item art from a single 32px runtime atlas", () => {
    const atlasUrls = new Set(ITEM_DEFINITIONS.map((definition) => definition.imageUrl));
    expect(atlasUrls.size).toBe(1);
    const [atlasUrl] = [...atlasUrls];
    expect(atlasUrl).toContain("assets_runtime/03_items/items_atlas.png");
    const atlasDimensions = readImageDimensions(atlasUrl);
    expect(atlasDimensions.width).toBeLessThanOrEqual(160);
    expect(atlasDimensions.height).toBeLessThanOrEqual(160);

    for (const definition of ITEM_DEFINITIONS) {
      expect(definition.source.w).toBeLessThanOrEqual(32);
      expect(definition.source.h).toBeLessThanOrEqual(32);
      expect(definition.source.x).toBeGreaterThanOrEqual(0);
      expect(definition.source.y).toBeGreaterThanOrEqual(0);
      expect(definition.source.x + definition.source.w).toBeLessThanOrEqual(atlasDimensions.width);
      expect(definition.source.y + definition.source.h).toBeLessThanOrEqual(atlasDimensions.height);
    }
  });

  it("uses the supplied little buff source art before runtime atlas downscaling", () => {
    const sourceUrl = new URL("../../assets/03_items/buff/buff_small.png", import.meta.url).href;
    expect(readImageDimensions(sourceUrl)).toEqual({ width: 64, height: 64 });
  });

  it("keeps rules item icons on 32px runtime files", () => {
    for (const definition of ITEM_DEFINITIONS) {
      const iconUrl = getItemIconUrl(definition.id);
      expect(iconUrl).not.toContain("items_atlas.png");
      const dimensions = readImageDimensions(iconUrl);
      expect(dimensions.width).toBeLessThanOrEqual(32);
      expect(dimensions.height).toBeLessThanOrEqual(32);
    }
  });

  it("keeps catalog icons on transparent cutout runtime files while gameplay uses the 32px atlas", () => {
    for (const itemId of ["zongzi", "mugwort", "sachet", "rope"]) {
      const iconUrl = getCatalogItemIconUrl(itemId);
      expect(iconUrl).toContain("assets_runtime/03_items/catalog/");
      expect(iconUrl).not.toContain("items_atlas.png");
      const dimensions = readImageDimensions(iconUrl);
      expect(dimensions.width).toBeGreaterThan(32);
      expect(dimensions.height).toBeGreaterThan(32);
      expect(dimensions.width).toBeLessThanOrEqual(512);
      expect(dimensions.height).toBeLessThanOrEqual(512);
      expect(readPngColorType(iconUrl)).toBe(6);
    }
  });

  it("loads optimized runtime character frames and sheets", () => {
    const characterAtlasUrls = new Set(CHARACTER_CONFIGS.map((config) => config.sheetImageUrl));
    expect(characterAtlasUrls.size).toBe(1);
    const [characterAtlasUrl] = [...characterAtlasUrls];
    expect(characterAtlasUrl).toContain("assets_runtime/02_characters/characters_atlas.png");
    const characterAtlasDimensions = readImageDimensions(characterAtlasUrl);
    expect(characterAtlasDimensions.width).toBeLessThanOrEqual(128);
    expect(characterAtlasDimensions.height).toBeLessThanOrEqual(192);

    for (const config of CHARACTER_CONFIGS) {
      expect(config.sheetImageUrl).toContain("assets_runtime/02_characters/");
      expect(config.sheetJsonUrl).toContain("assets_runtime/02_characters/");
      const sheet = JSON.parse(readFileSync(fileURLToPath(config.sheetJsonUrl), "utf8")) as SheetJson;

      for (const frame of sheet.frames) {
        expect(frame.frame.w).toBe(64);
        expect(frame.frame.h).toBe(64);
        expect(frame.frame.x + frame.frame.w).toBeLessThanOrEqual(characterAtlasDimensions.width);
        expect(frame.frame.y + frame.frame.h).toBeLessThanOrEqual(characterAtlasDimensions.height);
      }

      for (const url of config.fallbackFrameUrls) {
        expect(url).toContain("assets_runtime/02_characters/");
        const dimensions = readImageDimensions(url);
        expect(dimensions.width).toBeLessThanOrEqual(64);
        expect(dimensions.height).toBeLessThanOrEqual(64);
      }
    }
  });
});

function readBoatSource(key: "backSource" | "frontSource"): SourceRect {
  const boatConfig = BOAT_CONFIG as typeof BOAT_CONFIG & Partial<Record<"backSource" | "frontSource", SourceRect>>;
  return boatConfig[key] ?? BOAT_CONFIG.source;
}

interface ImageDimensions {
  width: number;
  height: number;
}

function readImageDimensions(url: string): ImageDimensions {
  const path = fileURLToPath(url);
  const buffer = readFileSync(path);
  if (isPng(buffer)) {
    return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
  }
  if (isWebp(buffer)) {
    return readWebpDimensions(buffer);
  }
  throw new Error(`Unsupported image format: ${path}`);
}

function isPng(buffer: Buffer): boolean {
  return buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
}

function isWebp(buffer: Buffer): boolean {
  return buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP";
}

function readPngColorType(url: string): number {
  const buffer = readFileSync(fileURLToPath(url));
  if (!isPng(buffer)) throw new Error(`Not a PNG: ${url}`);
  return buffer[25];
}

function readWebpDimensions(buffer: Buffer): ImageDimensions {
  let offset = 12;
  while (offset + 8 <= buffer.length) {
    const chunkType = buffer.toString("ascii", offset, offset + 4);
    const chunkSize = buffer.readUInt32LE(offset + 4);
    const payload = offset + 8;
    if (chunkType === "VP8X") {
      return {
        width: 1 + readUInt24LE(buffer, payload + 4),
        height: 1 + readUInt24LE(buffer, payload + 7),
      };
    }
    if (chunkType === "VP8L") {
      const b1 = buffer[payload + 1];
      const b2 = buffer[payload + 2];
      const b3 = buffer[payload + 3];
      const b4 = buffer[payload + 4];
      return {
        width: 1 + (((b2 & 0x3f) << 8) | b1),
        height: 1 + (((b4 & 0x0f) << 10) | (b3 << 2) | ((b2 & 0xc0) >> 6)),
      };
    }
    if (chunkType === "VP8 ") {
      return {
        width: buffer.readUInt16LE(payload + 6) & 0x3fff,
        height: buffer.readUInt16LE(payload + 8) & 0x3fff,
      };
    }
    offset = payload + chunkSize + (chunkSize % 2);
  }
  throw new Error("Could not read WebP dimensions.");
}

function readUInt24LE(buffer: Buffer, offset: number): number {
  return buffer[offset] | (buffer[offset + 1] << 8) | (buffer[offset + 2] << 16);
}
