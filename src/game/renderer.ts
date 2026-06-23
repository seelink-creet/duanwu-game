import { BOAT_CONFIG, ITEM_DEFINITION_BY_ID } from "./content";
import {
  getBoatMetrics,
  getCharacterCollisionRect,
  getItemDrawSize,
  getMugwortButtonRect,
  getMugwortSwingArc,
  getRectDrawSize,
  getRopeButtonRect,
} from "./layout";
import { getEffectBudget, getRenderDpr, type EffectBudget } from "./performance";
import { getActiveBoatScale } from "./simulation";
import type {
  CharacterRuntimeAsset,
  FallingItem,
  GameState,
  ImageRuntimeAsset,
  PerformanceTier,
  SpriteFrameAsset,
  VisualAssets,
} from "./types";
import type { Rect } from "./layout";

interface BoatLayerTransform {
  offsetX: number;
  offsetY: number;
  scale: number;
}

interface DrawRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export class GameRenderer {
  private readonly context: CanvasRenderingContext2D;
  private width = 0;
  private height = 0;
  private dpr = 1;
  private debugGuides = false;
  private performanceTier: PerformanceTier = "high";
  private backgroundCache: HTMLCanvasElement | null = null;
  private backgroundCacheKey = "";

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly assets: VisualAssets,
  ) {
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("Canvas 2D context is not available.");
    }
    this.context = context;
  }

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.dpr = getRenderDpr(window.devicePixelRatio || 1, this.width, this.performanceTier);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.context.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.context.imageSmoothingEnabled = false;
    this.backgroundCache = null;
    this.backgroundCacheKey = "";
  }

  setDebugGuides(enabled: boolean): void {
    this.debugGuides = enabled;
  }

  setPerformanceTier(tier: PerformanceTier): void {
    if (this.performanceTier === tier) return;
    this.performanceTier = tier;
    if (this.width > 0 && this.height > 0) {
      this.resize(this.width, this.height);
    }
  }

  private drawGameBackground(ctx: CanvasRenderingContext2D): void {
    const cache = this.getGameBackgroundCache();
    ctx.drawImage(cache, 0, 0, this.width, this.height);
  }

  private getGameBackgroundCache(): HTMLCanvasElement {
    const backgroundDpr = getBackgroundCacheDpr(this.dpr, this.performanceTier);
    const key = `${this.width}x${this.height}@${backgroundDpr}`;
    if (this.backgroundCache && this.backgroundCacheKey === key) {
      return this.backgroundCache;
    }

    const cache = document.createElement("canvas");
    cache.width = Math.max(1, Math.round(this.width * backgroundDpr));
    cache.height = Math.max(1, Math.round(this.height * backgroundDpr));
    const cacheContext = cache.getContext("2d");
    if (!cacheContext) {
      throw new Error("Canvas 2D context is not available for background cache.");
    }
    cacheContext.setTransform(backgroundDpr, 0, 0, backgroundDpr, 0, 0);
    cacheContext.imageSmoothingEnabled = false;
    drawCoverImage(cacheContext, this.assets.backgrounds.game, this.width, this.height);
    this.backgroundCache = cache;
    this.backgroundCacheKey = key;
    return cache;
  }

  draw(state: GameState): void {
    const ctx = this.context;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.imageSmoothingEnabled = false;
    const effectBudget = getEffectBudget(this.width, state.performanceTier);

    this.drawGameBackground(ctx);
    if ((state.mode === "endless" && state.linkBonusActive) || isFrenzyActive(state)) {
      drawLinkBonusBackdrop(ctx, state, this.width, this.height, effectBudget);
    }
    this.drawFallingItems(state, effectBudget);
    this.drawCatchBursts(state);
    this.drawBoat(state, effectBudget);
    this.drawFloatTexts(state);
    if (state.mode === "endless" && state.elapsedMs - state.linkBonusStartTime < 220) {
      drawLinkBonusFlash(ctx, state, this.width, this.height);
    }

    ctx.restore();
  }

  private drawFallingItems(state: GameState, effectBudget: EffectBudget): void {
    for (const item of state.items) {
      const definition = ITEM_DEFINITION_BY_ID.get(item.definitionId);
      if (!definition) continue;
      const asset = this.assets.items[definition.id];
      if (!asset) continue;
      drawItem(this.context, item, definition, asset, state.linkBonusActive || isFrenzyActive(state), effectBudget);
    }
  }

  private drawCatchBursts(state: GameState): void {
    const ctx = this.context;
    for (const burst of state.bursts) {
      const progress = burst.ageMs / burst.durationMs;
      const size = 16 + progress * 34;
      ctx.save();
      ctx.globalAlpha = 1 - progress;
      ctx.strokeStyle = burst.kind === "linkLetter"
        ? "#ffd76a"
        : burst.kind === "good"
          ? "#f7d76a"
          : "#f05c50";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.rect(burst.x - size / 2, burst.y - size / 2, size, size);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawBoat(state: GameState, effectBudget: EffectBudget): void {
    const ctx = this.context;
    const shrinkScale = getActiveBoatScale(state);
    const boat = getBoatMetrics(state.width, state.height, state.boatX, shrinkScale);
    const bonusScale = getLinkBonusBoatScale(state);
    const boatX = boat.x + (boat.width * (1 - bonusScale)) / 2;
    const boatY = boat.y + (boat.height * (1 - bonusScale)) / 2;
    const boatWidth = boat.width * bonusScale;
    const boatHeight = boat.height * bonusScale;
    const offsetScale = shrinkScale * bonusScale;
    const bob = Math.sin(state.elapsedMs / 360) * 3;

    if (state.speedBuffActive) {
      drawSpeedTrail(ctx, state, boat.x, boat.y + bob, boat.width, boat.height, effectBudget.speedTrailCount);
    }

    ctx.save();
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = "#0a513f";
    ctx.beginPath();
    ctx.ellipse(
      boat.x + boat.width * 0.55,
      boat.y + boat.height * 0.91 + bob,
      boat.width * 0.32,
      boat.height * 0.08,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.restore();

    const drawables = [
      {
        layer: BOAT_CONFIG.backLayer,
        order: -100,
        draw: () => {
          const rect = getBoatLayerRect(boatX, boatY + bob, boatWidth, boatHeight, {
            offsetX: BOAT_CONFIG.backOffsetX,
            offsetY: BOAT_CONFIG.backOffsetY,
            scale: BOAT_CONFIG.backScale,
          });
          drawCropped(
            ctx,
            this.assets.boat.back.image,
            this.assets.boat.back.source,
            rect.x,
            rect.y,
            rect.width,
            rect.height,
          );
        },
      },
      ...this.assets.characters.map((character, index) => ({
        layer: character.config.layer,
        order: index,
        draw: () =>
          this.drawCharacter(character, state.elapsedMs, boatX, boatY + bob, boatWidth, boatHeight, offsetScale),
      })),
      {
        layer: BOAT_CONFIG.frontLayer,
        order: 100,
        draw: () => {
          const rect = getBoatLayerRect(boatX, boatY + bob, boatWidth, boatHeight, {
            offsetX: BOAT_CONFIG.frontOffsetX,
            offsetY: BOAT_CONFIG.frontOffsetY,
            scale: BOAT_CONFIG.frontScale,
          });
          drawCropped(
            ctx,
            this.assets.boat.front.image,
            this.assets.boat.front.source,
            rect.x,
            rect.y,
            rect.width,
            rect.height,
          );
        },
      },
    ].sort((a, b) => a.layer - b.layer || a.order - b.order);

    for (const drawable of drawables) {
      drawable.draw();
    }

    if (state.shieldActive) {
      this.drawShield(state, boatX, boatY + bob, boatWidth, boatHeight);
    }

    this.drawMugwortTools(state);

    if (this.debugGuides) {
      this.drawDebugGuides(state, boatX, boatY + bob, boatWidth, boatHeight, offsetScale);
    }
  }

  private drawCharacter(
    character: CharacterRuntimeAsset,
    elapsedMs: number,
    boatX: number,
    boatY: number,
    boatWidth: number,
    boatHeight: number,
    offsetScale: number,
  ): void {
    const frame = selectFrame(
      character.frames,
      getCharacterAnimationTime(elapsedMs, this.performanceTier),
      character.config.fps,
    );
    const drawSize = getRectDrawSize(frame.source, boatWidth * character.config.widthRatio);
    const x =
      boatX +
      boatWidth * character.config.anchorX -
      drawSize.width / 2 +
      character.config.offsetX * offsetScale;
    const y =
      boatY +
      boatHeight * character.config.anchorY -
      drawSize.height / 2 +
      character.config.offsetY * offsetScale;

    drawCropped(this.context, frame.image, frame.source, x, y, drawSize.width, drawSize.height);
  }

  private drawShield(
    state: GameState,
    boatX: number,
    boatY: number,
    boatWidth: number,
    boatHeight: number,
  ): void {
    const ctx = this.context;
    const shieldWidth = boatWidth * (0.86 + Math.sin(state.elapsedMs / 160) * 0.025);
    const shieldHeight = shieldWidth * (this.assets.boat.shield.source.h / this.assets.boat.shield.source.w);
    const x = boatX + (boatWidth - shieldWidth) / 2;
    const y = boatY - shieldHeight * 0.16 + Math.sin(state.elapsedMs / 260) * 2;
    ctx.save();
    ctx.globalAlpha = 0.78 + Math.sin(state.elapsedMs / 130) * 0.12;
    ctx.shadowColor = "rgba(255, 230, 122, 0.82)";
    ctx.shadowBlur = 12;
    drawCropped(ctx, this.assets.boat.shield.image, this.assets.boat.shield.source, x, y, shieldWidth, shieldHeight);
    ctx.restore();
  }

  private drawMugwortTools(state: GameState): void {
    if (state.mugwortSwingActive) {
      this.drawMugwortSwing(state);
    }
    if (state.ropeAbsorbActive) {
      this.drawRopeAbsorb(state);
    }
    if (state.ropeAbsorbCharges > 0) {
      this.drawRopeButton(state);
    }
    if (state.mugwortSwingCharges > 0) {
      this.drawMugwortButton(state);
    }
  }

  private drawMugwortButton(state: GameState): void {
    const asset = this.assets.items.mugwort;
    if (!asset) return;
    const rect = getMugwortButtonRect(state.width, state.height, state.boatX, getActiveBoatScale(state));
    drawActionBubble(this.context, rect, asset, state.mugwortSwingCharges, state.mugwortSwingActive);
  }

  private drawRopeButton(state: GameState): void {
    const asset = this.assets.items.rope;
    if (!asset) return;
    const rect = getRopeButtonRect(state.width, state.height, state.boatX, getActiveBoatScale(state));
    drawActionBubble(this.context, rect, asset, state.ropeAbsorbCharges, state.ropeAbsorbActive);
  }

  private drawMugwortSwing(state: GameState): void {
    const asset = this.assets.items.mugwort;
    if (!asset) return;
    const arc = getMugwortSwingArc(state.width, state.height, state.boatX, getActiveBoatScale(state));
    const progress = Math.min(1, Math.max(0, (state.elapsedMs - state.mugwortSwingStartTime) /
      Math.max(1, state.mugwortSwingEndTime - state.mugwortSwingStartTime)));
    const angle = state.mugwortSwingDirection === 1
      ? Math.PI + progress * Math.PI
      : Math.PI * 2 - progress * Math.PI;
    const x = arc.centerX + Math.cos(angle) * arc.radius;
    const y = arc.centerY + Math.sin(angle) * arc.radius;
    const ctx = this.context;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.38;
    ctx.strokeStyle = "rgba(186, 230, 105, 0.72)";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(arc.centerX, arc.centerY, arc.radius, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 0.78;
    ctx.strokeStyle = "rgba(255, 233, 128, 0.8)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(arc.centerX, arc.centerY, arc.radius * 0.92, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.translate(Math.round(x), Math.round(y));
    ctx.rotate(angle + Math.PI / 2);
    const size = Math.round(Math.max(42, Math.min(62, state.width * 0.15)));
    ctx.shadowColor = "rgba(255, 237, 128, 0.86)";
    ctx.shadowBlur = 10;
    drawCropped(ctx, asset.image, asset.source, -size / 2, -size / 2, size, size);
    ctx.restore();
  }

  private drawRopeAbsorb(state: GameState): void {
    const arc = getMugwortSwingArc(state.width, state.height, state.boatX, getActiveBoatScale(state));
    const progress = Math.min(1, Math.max(0, (state.elapsedMs - state.ropeAbsorbStartTime) /
      Math.max(1, state.ropeAbsorbEndTime - state.ropeAbsorbStartTime)));
    const ctx = this.context;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let index = 0; index < 4; index += 1) {
      const radius = arc.radius * (1.05 - progress * 0.78) - index * 14;
      if (radius <= 0) continue;
      ctx.globalAlpha = (1 - progress) * (0.36 - index * 0.05);
      ctx.strokeStyle = index % 2 === 0 ? "#ffd76a" : "#85f0d1";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(arc.centerX, arc.centerY, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let index = 0; index < 10; index += 1) {
      const angle = index * 0.92 + progress * Math.PI * 3;
      const distance = arc.radius * (1 - progress) * (0.35 + (index % 4) * 0.16);
      ctx.globalAlpha = 0.78 * (1 - progress);
      ctx.fillStyle = index % 2 === 0 ? "#fff1a6" : "#77f0c6";
      ctx.fillRect(
        arc.centerX + Math.cos(angle) * distance,
        arc.centerY + Math.sin(angle) * distance,
        4,
        4,
      );
    }
    ctx.restore();
  }

  private drawDebugGuides(
    state: GameState,
    boatX: number,
    boatY: number,
    boatWidth: number,
    boatHeight: number,
    offsetScale: number,
  ): void {
    const ctx = this.context;
    const boat = getBoatMetrics(state.width, state.height, state.boatX, getActiveBoatScale(state));
    ctx.save();
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = "rgba(198, 53, 37, 0.85)";
    ctx.strokeRect(boat.x, boat.y, boat.width, boat.height);
    ctx.setLineDash([]);
    const backRect = getBoatLayerRect(boatX, boatY, boatWidth, boatHeight, {
      offsetX: BOAT_CONFIG.backOffsetX,
      offsetY: BOAT_CONFIG.backOffsetY,
      scale: BOAT_CONFIG.backScale,
    });
    const frontRect = getBoatLayerRect(boatX, boatY, boatWidth, boatHeight, {
      offsetX: BOAT_CONFIG.frontOffsetX,
      offsetY: BOAT_CONFIG.frontOffsetY,
      scale: BOAT_CONFIG.frontScale,
    });
    ctx.strokeStyle = "rgba(45, 105, 225, 0.9)";
    ctx.strokeRect(backRect.x, backRect.y, backRect.width, backRect.height);
    ctx.strokeStyle = "rgba(214, 174, 94, 0.95)";
    ctx.strokeRect(frontRect.x, frontRect.y, frontRect.width, frontRect.height);
    for (const character of this.assets.characters) {
      const collisionRect = getCharacterCollisionRect(character.config, boatX, boatY, boatWidth, boatHeight, offsetScale);
      ctx.strokeStyle = "rgba(18, 106, 88, 0.92)";
      ctx.strokeRect(collisionRect.x, collisionRect.y, collisionRect.width, collisionRect.height);
      const anchorX = boatX + boatWidth * character.config.anchorX + character.config.offsetX * offsetScale;
      const anchorY = boatY + boatHeight * character.config.anchorY + character.config.offsetY * offsetScale;
      ctx.fillStyle = "#d63525";
      ctx.fillRect(anchorX - 3, anchorY - 3, 6, 6);
      ctx.strokeStyle = "#fff8df";
      ctx.strokeRect(anchorX - 5, anchorY - 5, 10, 10);
    }
    ctx.restore();
  }

  private drawFloatTexts(state: GameState): void {
    const ctx = this.context;
    for (const floatText of state.floatTexts) {
      const progress = floatText.ageMs / floatText.durationMs;
      ctx.save();
      ctx.globalAlpha = 1 - progress;
      ctx.font = "700 24px 'PingFang SC', 'Noto Sans SC', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 5;
      ctx.strokeStyle = "#ffffff";
      ctx.fillStyle = floatText.kind === "linkLetter"
        ? "#c98617"
        : floatText.kind === "good"
          ? "#d63c2e"
          : "#335d74";
      ctx.strokeText(floatText.text, floatText.x, floatText.y - progress * 42);
      ctx.fillText(floatText.text, floatText.x, floatText.y - progress * 42);
      ctx.restore();
    }
  }
}

function getBackgroundCacheDpr(dpr: number, tier: PerformanceTier): number {
  if (tier === "low") return Math.min(dpr, 0.66);
  if (tier === "medium") return Math.min(dpr, 0.85);
  return dpr;
}

function getCharacterAnimationTime(elapsedMs: number, tier: PerformanceTier): number {
  if (tier === "low") return 0;
  if (tier === "medium") return Math.floor(elapsedMs / 240) * 240;
  return elapsedMs;
}

function getBoatLayerRect(
  boatX: number,
  boatY: number,
  boatWidth: number,
  boatHeight: number,
  transform: BoatLayerTransform,
): DrawRect {
  const width = boatWidth * transform.scale;
  const height = boatHeight * transform.scale;
  return {
    x: boatX + (boatWidth - width) / 2 + transform.offsetX,
    y: boatY + (boatHeight - height) / 2 + transform.offsetY,
    width,
    height,
  };
}

function drawItem(
  ctx: CanvasRenderingContext2D,
  item: FallingItem,
  definition: { kind: string; source: { x: number; y: number; w: number; h: number } },
  asset: ImageRuntimeAsset,
  linkBonusActive: boolean,
  effectBudget: EffectBudget,
): void {
  const drawSize = getItemDrawSize(definition, item.size);
  const pixelWidth = Math.max(1, Math.round(drawSize.width));
  const pixelHeight = Math.max(1, Math.round(drawSize.height));
  const flash = Math.sin(item.ageMs / 90) > 0.82 ? 0.9 : 1;

  if (item.isDissolving) {
    drawDissolvingItem(ctx, item, asset, pixelWidth, pixelHeight, effectBudget.dissolveSparkCount);
    return;
  }

  ctx.save();
  ctx.translate(Math.round(item.x), Math.round(item.y + pixelHeight / 2));
  ctx.globalAlpha = flash;
  if (linkBonusActive && definition.kind === "good") {
    drawGoodItemBonusSparks(ctx, item.ageMs, pixelWidth, pixelHeight, effectBudget.goodSparkCount);
  }
  if (definition.kind === "buff") {
    drawBuffItemGlow(ctx, item.ageMs, pixelWidth, pixelHeight, effectBudget.buffSparkCount);
    ctx.shadowColor = "rgba(96, 214, 255, 0.72)";
    ctx.shadowBlur = Math.min(10, 4 + effectBudget.buffSparkCount);
  }
  if (definition.kind === "linkLetter") {
    drawLinkLetterGlow(ctx, item.ageMs, pixelWidth, pixelHeight, effectBudget.linkSparkCount);
    ctx.shadowColor = "rgba(255, 217, 106, 0.92)";
    ctx.shadowBlur = Math.min(13, 5 + effectBudget.linkSparkCount);
  }
  drawCropped(
    ctx,
    asset.image,
    asset.source,
    -Math.floor(pixelWidth / 2),
    -Math.floor(pixelHeight / 2),
    pixelWidth,
    pixelHeight,
  );
  ctx.restore();
}

function drawActionBubble(
  ctx: CanvasRenderingContext2D,
  rect: Rect,
  asset: ImageRuntimeAsset,
  charges: number,
  active: boolean,
): void {
  const radius = rect.width / 2;
  const cx = rect.x + radius;
  const cy = rect.y + radius;
  ctx.save();
  ctx.globalAlpha = active ? 0.76 : 0.96;
  ctx.fillStyle = "rgba(255, 248, 223, 0.48)";
  ctx.strokeStyle = "rgba(255, 230, 148, 0.88)";
  ctx.lineWidth = 3;
  ctx.shadowColor = "rgba(255, 236, 156, 0.52)";
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.globalAlpha = active ? 0.32 : 0.42;
  ctx.fillStyle = "rgba(255, 255, 255, 0.78)";
  ctx.beginPath();
  ctx.arc(cx - radius * 0.28, cy - radius * 0.3, radius * 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  const iconSize = Math.round(rect.width * 0.66);
  drawCropped(
    ctx,
    asset.image,
    asset.source,
    Math.round(cx - iconSize / 2),
    Math.round(cy - iconSize / 2),
    iconSize,
    iconSize,
  );
  ctx.fillStyle = "#c93525";
  ctx.strokeStyle = "#fff8df";
  ctx.lineWidth = 3;
  ctx.font = "900 15px 'PingFang SC', sans-serif";
  ctx.textAlign = "right";
  ctx.textBaseline = "bottom";
  const label = String(charges);
  ctx.strokeText(label, rect.right - 4, rect.bottom - 3);
  ctx.fillText(label, rect.right - 4, rect.bottom - 3);
  ctx.restore();
}

function drawDissolvingItem(
  ctx: CanvasRenderingContext2D,
  item: FallingItem,
  asset: ImageRuntimeAsset,
  width: number,
  height: number,
  sparkCount: number,
): void {
  const duration = item.dissolveDurationMs ?? 250;
  const progress = Math.min(1, (item.dissolveAgeMs ?? 0) / duration);
  const scale = 1 - progress * 0.46;
  ctx.save();
  ctx.translate(item.x, item.y + height / 2);
  ctx.rotate(item.rotation + progress * 0.45);
  ctx.globalAlpha = 1 - progress;
  drawCropped(
    ctx,
    asset.image,
    asset.source,
    (-width * scale) / 2,
    (-height * scale) / 2,
    width * scale,
    height * scale,
  );
  ctx.globalCompositeOperation = "lighter";
  for (let index = 0; index < sparkCount; index += 1) {
    const angle = progress * Math.PI * 2 + index * 1.07;
    const distance = 9 + progress * 24 + index;
    ctx.globalAlpha = (1 - progress) * 0.85;
    ctx.fillStyle = index % 2 === 0 ? "#fff1a6" : "#ffc94f";
    ctx.fillRect(Math.cos(angle) * distance, Math.sin(angle) * distance, 3, 3);
  }
  ctx.restore();
}

function drawGoodItemBonusSparks(
  ctx: CanvasRenderingContext2D,
  ageMs: number,
  width: number,
  height: number,
  sparkCount: number,
): void {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (let index = 0; index < sparkCount; index += 1) {
    const angle = ageMs / 300 + index * 1.6;
    const x = Math.cos(angle) * width * 0.44;
    const y = Math.sin(angle * 1.2) * height * 0.42;
    ctx.globalAlpha = 0.45 + Math.sin(ageMs / 120 + index) * 0.22;
    ctx.fillStyle = index % 2 === 0 ? "#fff3a6" : "#ffd15f";
    ctx.fillRect(x, y, 2.5, 2.5);
  }
  ctx.restore();
}

function drawBuffItemGlow(
  ctx: CanvasRenderingContext2D,
  ageMs: number,
  width: number,
  height: number,
  sparkCount: number,
): void {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.strokeStyle = "rgba(255, 234, 128, 0.7)";
  ctx.lineWidth = 2;
  const pulse = 0.72 + Math.sin(ageMs / 140) * 0.16;
  ctx.globalAlpha = pulse;
  ctx.beginPath();
  ctx.rect(-width * 0.42, -height * 0.42, width * 0.84, height * 0.84);
  ctx.stroke();
  for (let index = 0; index < sparkCount; index += 1) {
    const angle = ageMs / 260 + index * 1.25;
    ctx.fillStyle = index % 2 === 0 ? "#fff2a6" : "#8fe8ff";
    ctx.fillRect(Math.cos(angle) * width * 0.48, Math.sin(angle) * height * 0.48, 3, 3);
  }
  ctx.restore();
}

function drawSpeedTrail(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  boatX: number,
  boatY: number,
  boatWidth: number,
  boatHeight: number,
  trailCount: number,
): void {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.strokeStyle = "rgba(218, 249, 255, 0.42)";
  ctx.lineWidth = 2;
  for (let index = 0; index < trailCount; index += 1) {
    const y = boatY + boatHeight * (0.54 + index * 0.038);
    const length = boatWidth * (0.18 + (index % 3) * 0.04);
    const x = boatX + boatWidth * (0.24 + Math.sin(state.elapsedMs / 170 + index) * 0.05);
    ctx.globalAlpha = 0.26 + Math.sin(state.elapsedMs / 110 + index) * 0.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - length, y + 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawLinkLetterGlow(
  ctx: CanvasRenderingContext2D,
  ageMs: number,
  width: number,
  height: number,
  sparkCount: number,
): void {
  const pulse = 0.55 + Math.sin(ageMs / 130) * 0.18;
  const radiusX = width * 0.42;
  const radiusY = height * 0.42;

  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (let index = 0; index < sparkCount; index += 1) {
    const angle = ageMs / 420 + index * ((Math.PI * 2) / Math.max(1, sparkCount));
    const x = Math.cos(angle) * radiusX;
    const y = Math.sin(angle * 1.13) * radiusY;
    const dotSize = 1.4 + ((index + Math.floor(ageMs / 160)) % 3) * 0.8;
    ctx.globalAlpha = pulse * (index % 2 === 0 ? 0.72 : 0.42);
    ctx.fillStyle = index % 2 === 0 ? "#fff2a6" : "#ffbd38";
    ctx.shadowColor = "rgba(255, 220, 100, 0.82)";
    ctx.shadowBlur = 9;
    ctx.beginPath();
    ctx.arc(x, y, dotSize, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function getLinkBonusBoatScale(state: GameState): number {
  if (state.mode !== "endless" || !state.linkBonusActive) return 1;
  const ageMs = state.elapsedMs - state.linkBonusStartTime;
  if (ageMs < 0 || ageMs > 460) return 1;
  const progress = ageMs / 460;
  return 1 + Math.sin(progress * Math.PI) * 0.045;
}

function isFrenzyActive(state: GameState): boolean {
  return state.spawnMultiplier === 5 && state.elapsedMs < state.spawnMultiplierEndTime;
}

function drawLinkBonusBackdrop(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  width: number,
  height: number,
  effectBudget: EffectBudget,
): void {
  const pulse = 0.5 + Math.sin(state.elapsedMs / 220) * 0.18;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = `rgba(255, 210, 82, ${0.055 + pulse * 0.035})`;
  ctx.fillRect(0, 0, width, height);

  ctx.globalAlpha = 0.28 + pulse * 0.12;
  ctx.fillStyle = "#ffe79a";
  const waterY = height * 0.64;
  for (let index = 0; index < effectBudget.waterSparkCount; index += 1) {
    const x = ((state.elapsedMs / 18 + index * 67) % (width + 80)) - 40;
    const y = waterY + Math.sin(state.elapsedMs / 300 + index) * 28 + index * 15;
    ctx.fillRect(x, y, 26 + (index % 3) * 10, 3);
  }
  ctx.restore();
}

function drawLinkBonusFlash(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  width: number,
  height: number,
): void {
  const progress = Math.max(0, Math.min(1, (state.elapsedMs - state.linkBonusStartTime) / 220));
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = (1 - progress) * 0.32;
  ctx.fillStyle = "#fff0a6";
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

function selectFrame(frames: SpriteFrameAsset[], elapsedMs: number, fallbackFps: number): SpriteFrameAsset {
  if (frames.length === 1) return frames[0];
  const duration = frames.reduce((sum, frame) => sum + (frame.durationMs || 1000 / fallbackFps), 0);
  let cursor = elapsedMs % duration;
  for (const frame of frames) {
    cursor -= frame.durationMs || 1000 / fallbackFps;
    if (cursor <= 0) return frame;
  }
  return frames[0];
}

function drawCropped(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource,
  source: { x: number; y: number; w: number; h: number },
  x: number,
  y: number,
  width: number,
  height: number,
): void {
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, source.x, source.y, source.w, source.h, x, y, width, height);
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  width: number,
  height: number,
): void {
  const imageRatio = image.naturalWidth / image.naturalHeight;
  const canvasRatio = width / height;
  let sourceWidth = image.naturalWidth;
  let sourceHeight = image.naturalHeight;
  let sourceX = 0;
  let sourceY = 0;

  if (imageRatio > canvasRatio) {
    sourceWidth = image.naturalHeight * canvasRatio;
    sourceX = (image.naturalWidth - sourceWidth) / 2;
  } else {
    sourceHeight = image.naturalWidth / canvasRatio;
    sourceY = (image.naturalHeight - sourceHeight) / 2;
  }

  ctx.drawImage(image, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, width, height);
}
