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
  readonly drawImageCalls: unknown[][] = [];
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
  drawImage = vi.fn((...args: unknown[]) => {
    const [source] = args;
    this.drawImageSources.push(source);
    this.drawImageCalls.push(args);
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

  it("draws enlarged falling item art on integer pixels without rotation blur", () => {
    vi.stubGlobal("window", { devicePixelRatio: 1 });
    const { renderer, mainContext, itemAtlas } = createRendererHarness();
    const state = createGameState(390, 844, "timed");
    state.items.push({
      id: state.nextId++,
      definitionId: "zongzi",
      x: 123.4,
      y: 210.6,
      size: 57.8,
      speed: 0,
      rotation: 0.16,
      spin: 0,
      wobble: 0,
      ageMs: 0,
    });

    renderer.resize(390, 844);
    renderer.draw(state);

    const itemDraw = mainContext.drawImageCalls.find((args) => args[0] === itemAtlas);
    expect(itemDraw).toBeDefined();
    expect(itemDraw?.slice(5, 9).every((value) => Number.isInteger(value))).toBe(true);
    expect(mainContext.rotate).not.toHaveBeenCalled();
  });
});

function createRendererHarness(): {
  renderer: GameRenderer;
  canvas: HTMLCanvasElement;
  mainContext: FakeCanvasContext;
  cacheContext: FakeCanvasContext;
  cacheCanvas: HTMLCanvasElement;
  background: HTMLImageElement;
  itemAtlas: HTMLImageElement;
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
  const itemAtlas = createImage(128, 128);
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
    items: {
      zongzi: { image: itemAtlas, source: { x: 0, y: 0, w: 32, h: 32 } },
    },
  };

  return {
    renderer: new GameRenderer(canvas, assets),
    canvas,
    mainContext,
    cacheContext,
    cacheCanvas: cacheCanvas as HTMLCanvasElement,
    background,
    itemAtlas,
  };
}

function createImage(naturalWidth: number, naturalHeight: number): HTMLImageElement {
  return { naturalWidth, naturalHeight } as HTMLImageElement;
}
