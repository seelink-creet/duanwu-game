import { afterEach, describe, expect, it, vi } from "vitest";
import { GameRenderer } from "./renderer";
import { createGameState } from "./simulation";
import type { VisualAssets } from "./types";

class FakeCanvasContext {
  imageSmoothingEnabled = true;
  globalAlpha = 1;
  globalCompositeOperation = "source-over";
  fillStyle = "";
  strokeStyle = "";
  shadowBlur = 0;
  shadowColor = "";
  lineWidth = 1;
  font = "";
  textAlign = "";
  textBaseline = "";

  readonly drawImageSources: unknown[] = [];
  save = vi.fn();
  restore = vi.fn();
  setTransform = vi.fn();
  clearRect = vi.fn();
  fillRect = vi.fn();
  strokeRect = vi.fn();
  beginPath = vi.fn();
  ellipse = vi.fn();
  fill = vi.fn();
  stroke = vi.fn();
  translate = vi.fn();
  rotate = vi.fn();
  rect = vi.fn();
  arc = vi.fn();
  moveTo = vi.fn();
  lineTo = vi.fn();
  setLineDash = vi.fn();
  strokeText = vi.fn();
  fillText = vi.fn();
  drawImage = vi.fn((source: unknown) => {
    this.drawImageSources.push(source);
  });
}

describe("renderer mobile performance", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("limits canvas backing-store DPR on mobile-sized screens", () => {
    vi.stubGlobal("window", { devicePixelRatio: 3 });
    const { renderer, canvas } = createRendererHarness();

    renderer.resize(390, 844);

    expect(canvas.width).toBe(488);
    expect(canvas.height).toBe(1055);
  });

  it("renders the game background through a reusable cache", () => {
    vi.stubGlobal("window", { devicePixelRatio: 1 });
    const { renderer, mainContext, cacheContext, background } = createRendererHarness();
    renderer.resize(390, 844);

    renderer.draw(createGameState(390, 844, "timed"));
    renderer.draw(createGameState(390, 844, "timed"));

    expect(cacheContext.drawImageSources.filter((source) => source === background)).toHaveLength(1);
    expect(mainContext.drawImageSources.filter((source) => source === background)).toHaveLength(0);
  });

  it("uses a lower-resolution background cache in low performance mode", () => {
    vi.stubGlobal("window", { devicePixelRatio: 3 });
    const { renderer, canvas, cacheCanvas } = createRendererHarness();
    renderer.setPerformanceTier("low");
    renderer.resize(390, 844);

    renderer.draw(createGameState(390, 844, "timed"));

    expect(canvas.width).toBe(390);
    expect(cacheCanvas.width).toBeLessThan(canvas.width);
  });
});

function createRendererHarness(): {
  renderer: GameRenderer;
  canvas: HTMLCanvasElement;
  mainContext: FakeCanvasContext;
  cacheContext: FakeCanvasContext;
  cacheCanvas: HTMLCanvasElement;
  background: HTMLImageElement;
} {
  const mainContext = new FakeCanvasContext();
  const cacheContext = new FakeCanvasContext();
  const canvas = {
    width: 0,
    height: 0,
    style: {},
    getContext: () => mainContext,
  } as unknown as HTMLCanvasElement;
  const cacheCanvas = {
    width: 0,
    height: 0,
    getContext: () => cacheContext,
  } as unknown as HTMLCanvasElement;
  vi.stubGlobal("document", {
    createElement: (tagName: string) => {
      if (tagName !== "canvas") throw new Error(`Unexpected element: ${tagName}`);
      return cacheCanvas;
    },
  });

  const background = createImage(1024, 1792);
  const assets: VisualAssets = {
    backgrounds: {
      home: createImage(1024, 1792),
      game: background,
      result: createImage(1024, 1792),
      resultVariants: {},
    },
    boat: {
      back: { image: createImage(640, 640), source: { x: 0, y: 0, w: 640, h: 640 } },
      front: { image: createImage(640, 640), source: { x: 0, y: 0, w: 640, h: 640 } },
      shield: { image: createImage(314, 314), source: { x: 0, y: 0, w: 314, h: 314 } },
    },
    characters: [],
    items: {},
  };

  return {
    renderer: new GameRenderer(canvas, assets),
    canvas,
    mainContext,
    cacheContext,
    cacheCanvas: cacheCanvas as HTMLCanvasElement,
    background,
  };
}

function createImage(naturalWidth: number, naturalHeight: number): HTMLImageElement {
  return { naturalWidth, naturalHeight } as HTMLImageElement;
}
