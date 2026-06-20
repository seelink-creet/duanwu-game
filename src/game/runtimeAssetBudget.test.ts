import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { BACKGROUND_URLS, BOAT_CONFIG, CHARACTER_CONFIGS, ITEM_DEFINITIONS } from "./content";
import type { SheetJson } from "./types";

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
    for (const url of [BOAT_CONFIG.backImageUrl, BOAT_CONFIG.frontImageUrl]) {
      expect(url).toContain("assets_runtime/01_boat/");
      const dimensions = readImageDimensions(url);
      expect(dimensions.width).toBeLessThanOrEqual(512);
      expect(BOAT_CONFIG.source).toEqual({ x: 0, y: 0, w: dimensions.width, h: dimensions.height });
    }

    expect(BOAT_CONFIG.shieldImageUrl).toContain("assets_runtime/01_boat/");
    const shieldDimensions = readImageDimensions(BOAT_CONFIG.shieldImageUrl);
    expect(shieldDimensions.width).toBeLessThanOrEqual(512);
    expect(BOAT_CONFIG.shieldSource).toEqual({
      x: 0,
      y: 0,
      w: shieldDimensions.width,
      h: shieldDimensions.height,
    });
  });

  it("loads optimized runtime falling items with tight source rects", () => {
    for (const definition of ITEM_DEFINITIONS) {
      expect(definition.imageUrl).toContain("assets_runtime/03_items/");
      const dimensions = readImageDimensions(definition.imageUrl);
      const maxSize = definition.kind === "buff"
        ? 128
        : definition.kind === "linkLetter"
          ? 128
          : 96;
      expect(dimensions.width).toBeLessThanOrEqual(maxSize);
      expect(dimensions.height).toBeLessThanOrEqual(maxSize);
      expect(definition.source).toEqual({ x: 0, y: 0, w: dimensions.width, h: dimensions.height });
    }
  });

  it("loads optimized runtime character frames and sheets", () => {
    for (const config of CHARACTER_CONFIGS) {
      expect(config.sheetImageUrl).toContain("assets_runtime/02_characters/");
      expect(config.sheetJsonUrl).toContain("assets_runtime/02_characters/");
      const sheet = JSON.parse(readFileSync(fileURLToPath(config.sheetJsonUrl), "utf8")) as SheetJson;
      const sheetDimensions = readImageDimensions(config.sheetImageUrl);
      expect(sheetDimensions.width).toBeLessThanOrEqual(384);
      expect(sheetDimensions.height).toBeLessThanOrEqual(192);

      for (const frame of sheet.frames) {
        expect(frame.frame.w).toBeLessThanOrEqual(192);
        expect(frame.frame.h).toBeLessThanOrEqual(192);
      }

      for (const url of config.fallbackFrameUrls) {
        expect(url).toContain("assets_runtime/02_characters/");
        const dimensions = readImageDimensions(url);
        expect(dimensions.width).toBeLessThanOrEqual(192);
        expect(dimensions.height).toBeLessThanOrEqual(192);
      }
    }
  });
});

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
