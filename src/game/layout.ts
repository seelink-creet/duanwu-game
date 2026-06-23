import { BOAT_CONFIG, CHARACTER_CONFIGS } from "./content";
import type { CharacterConfig, ItemDefinition, SourceRect } from "./types";

export interface BoatMetrics {
  x: number;
  y: number;
  width: number;
  height: number;
  collision: Rect;
}

export interface DrawSize {
  width: number;
  height: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface MugwortSwingArc {
  centerX: number;
  centerY: number;
  radius: number;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function getBoatSize(width: number, scale = 1): DrawSize {
  const maxAllowed = Math.max(220, width - 22);
  const maxWidth = Math.max(80, BOAT_CONFIG.maxWidth);
  const minWidth = Math.min(BOAT_CONFIG.minWidth, maxWidth);
  const boatWidth = Math.min(
    clamp(width * BOAT_CONFIG.widthRatio, minWidth, maxWidth),
    maxAllowed,
  ) * clamp(scale, 0.05, 2);
  return {
    width: boatWidth,
    height: boatWidth * (BOAT_CONFIG.source.h / BOAT_CONFIG.source.w),
  };
}

export function getBoatHorizontalBounds(width: number): { min: number; max: number } {
  return { min: 0, max: width };
}

export function clampBoatX(width: number, x: number): number {
  const bounds = getBoatHorizontalBounds(width);
  return clamp(x, bounds.min, bounds.max);
}

export function getBoatMetrics(width: number, height: number, boatX: number, scale = 1): BoatMetrics {
  const size = getBoatSize(width, scale);
  const top = clamp(
    height * BOAT_CONFIG.centerYRatio - size.height / 2,
    height * 0.66,
    height - size.height - Math.max(40, height * 0.07),
  );
  const left = clampBoatX(width, boatX) - size.width / 2;
  const collision = createRect(
    left + size.width * BOAT_CONFIG.collision.xRatio,
    top + size.height * BOAT_CONFIG.collision.yRatio,
    size.width * BOAT_CONFIG.collision.widthRatio,
    size.height * BOAT_CONFIG.collision.heightRatio,
  );

  return {
    x: left,
    y: top,
    width: size.width,
    height: size.height,
    collision,
  };
}

export function getCharacterDrawRect(
  character: CharacterConfig,
  boatX: number,
  boatY: number,
  boatWidth: number,
  boatHeight: number,
  scale = 1,
): Rect {
  const drawSize = getRectDrawSize({ x: 0, y: 0, w: 314, h: 314 }, boatWidth * character.widthRatio);
  return createRect(
    boatX + boatWidth * character.anchorX - drawSize.width / 2 + character.offsetX * scale,
    boatY + boatHeight * character.anchorY - drawSize.height / 2 + character.offsetY * scale,
    drawSize.width,
    drawSize.height,
  );
}

export function getCharacterCollisionRect(
  character: CharacterConfig,
  boatX: number,
  boatY: number,
  boatWidth: number,
  boatHeight: number,
  scale = 1,
): Rect {
  const drawRect = getCharacterDrawRect(character, boatX, boatY, boatWidth, boatHeight, scale);
  const width = drawRect.width * character.collisionWidthRatio;
  const height = drawRect.height * character.collisionHeightRatio;
  return createRect(
    drawRect.x + (drawRect.width - width) / 2 + drawRect.width * character.collisionOffsetXRatio,
    drawRect.y + (drawRect.height - height) / 2 + drawRect.height * character.collisionOffsetYRatio,
    width,
    height,
  );
}

export function getCharacterCollisionRects(width: number, height: number, boatX: number, scale = 1): Rect[] {
  const boat = getBoatMetrics(width, height, boatX, scale);
  return CHARACTER_CONFIGS.map((character) =>
    getCharacterCollisionRect(character, boat.x, boat.y, boat.width, boat.height, scale),
  );
}

export function getShieldCollisionRect(width: number, height: number, boatX: number, scale = 1): Rect {
  const boat = getBoatMetrics(width, height, boatX, scale);
  const shieldWidth = boat.width * 0.9;
  const shieldHeight = shieldWidth * 0.34;
  return createRect(
    boat.x + (boat.width - shieldWidth) / 2,
    boat.y - shieldHeight * 0.18,
    shieldWidth,
    shieldHeight,
  );
}

export function getMugwortButtonRect(width: number, height: number, boatX: number, scale = 1): Rect {
  return getLeftActionButtonRect(width, height, boatX, scale, 0);
}

export function getRopeButtonRect(width: number, height: number, boatX: number, scale = 1): Rect {
  return getLeftActionButtonRect(width, height, boatX, scale, 1);
}

function getLeftActionButtonRect(width: number, height: number, boatX: number, scale: number, slotFromBottom: number): Rect {
  const boat = getBoatMetrics(width, height, boatX, scale);
  const size = clamp(width * 0.12, 42, 54);
  const left = 12;
  const gap = 8;
  const mugwortTop = clamp(boat.y + boat.height * 0.08, height * 0.42, height - size - 18);
  const top = mugwortTop - slotFromBottom * (size + gap);
  return createRect(left, clamp(top, 12, height - size - 18), size, size);
}

export function getMugwortSwingArc(width: number, height: number, boatX: number, scale = 1): MugwortSwingArc {
  const boat = getBoatMetrics(width, height, boatX, scale);
  return {
    centerX: boat.x + boat.width / 2,
    centerY: boat.y + boat.height * 0.5,
    radius: clamp(Math.max(boat.width * 1.05, width * 0.34), 118, width * 0.66),
  };
}

export function rectContainsPoint(rect: Rect, x: number, y: number): boolean {
  return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
}

export function getItemDrawSize(definition: Pick<ItemDefinition, "source">, maxSize: number): DrawSize {
  return getRectDrawSize(definition.source, maxSize);
}

export function getRectDrawSize(source: SourceRect, maxSize: number): DrawSize {
  const maxSide = Math.max(source.w, source.h);
  return {
    width: (maxSize * source.w) / maxSide,
    height: (maxSize * source.h) / maxSide,
  };
}

export function createRect(x: number, y: number, width: number, height: number): Rect {
  return {
    x,
    y,
    width,
    height,
    left: x,
    right: x + width,
    top: y,
    bottom: y + height,
  };
}

export function rectsIntersect(a: Rect, b: Rect): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}
