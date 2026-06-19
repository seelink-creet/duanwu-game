import type { ResultData } from "./types";
import { BRUSH_FONT_FAMILY, formatResultTitleLines } from "./typography";

const POSTER_WIDTH = 941;
const POSTER_HEIGHT = 1672;
const BODY_FONT_FAMILY = "'PingFang SC', 'Noto Sans SC', 'Microsoft YaHei', sans-serif";
export type PosterBackgroundMap = Record<string, HTMLImageElement>;

export interface PosterTextPlan {
  isLinkBonus: boolean;
  titleLines: string[];
  lines: string[];
}

export async function createResultPoster(
  background: HTMLImageElement,
  result: ResultData,
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = POSTER_WIDTH;
  canvas.height = POSTER_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Cannot create poster canvas.");
  }

  await ensurePosterFonts();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(background, 0, 0, POSTER_WIDTH, POSTER_HEIGHT);
  drawPosterText(ctx, result);

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, "image/png", 1);
  });
  if (!blob) {
    throw new Error("Cannot export poster image.");
  }
  return blob;
}

export function selectPosterBackgroundKey(
  variants: PosterBackgroundMap,
  rng: () => number = Math.random,
): string {
  const keys = Object.keys(variants);
  if (!keys.length) return "result";
  const index = Math.min(keys.length - 1, Math.floor(rng() * keys.length));
  return keys[index];
}

function drawPosterText(ctx: CanvasRenderingContext2D, result: ResultData): void {
  if (result.mode === "endless") {
    drawEndlessPosterText(ctx, result);
    return;
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  drawPixelPanel(ctx, 112, 382, 717, 678);

  ctx.fillStyle = "#bd2f22";
  ctx.font = `400 74px ${BRUSH_FONT_FAMILY}`;
  ctx.fillText("端午接福龙舟赛", POSTER_WIDTH / 2, 480);

  ctx.fillStyle = "#126a58";
  ctx.font = `700 42px ${BODY_FONT_FAMILY}`;
  ctx.fillText("我的福气值", POSTER_WIDTH / 2, 600);

  ctx.fillStyle = "#d93c27";
  ctx.font = `800 154px ${BODY_FONT_FAMILY}`;
  ctx.strokeStyle = "#fff4cf";
  ctx.lineWidth = 14;
  ctx.strokeText(String(result.score), POSTER_WIDTH / 2, 745);
  ctx.fillText(String(result.score), POSTER_WIDTH / 2, 745);

  ctx.fillStyle = "#0f604e";
  ctx.font = `400 82px ${BRUSH_FONT_FAMILY}`;
  drawCenteredLines(ctx, createPosterTextPlan(result).titleLines, POSTER_WIDTH / 2, 890, 80);

  ctx.fillStyle = "#8d3a22";
  ctx.font = `400 58px ${BRUSH_FONT_FAMILY}`;
  wrapCenteredText(ctx, result.blessing, POSTER_WIDTH / 2, 988, 560, 64);
}

function drawEndlessPosterText(ctx: CanvasRenderingContext2D, result: ResultData): void {
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  drawPixelPanel(ctx, 112, 334, 717, 794);

  ctx.fillStyle = "#bd2f22";
  ctx.font = `400 74px ${BRUSH_FONT_FAMILY}`;
  ctx.fillText("端午无尽挑战", POSTER_WIDTH / 2, 430);

  ctx.fillStyle = "#126a58";
  ctx.font = `700 38px ${BODY_FONT_FAMILY}`;
  ctx.fillText("本局福气值", POSTER_WIDTH / 2, 540);

  ctx.fillStyle = "#d93c27";
  ctx.font = `800 138px ${BODY_FONT_FAMILY}`;
  ctx.strokeStyle = "#fff4cf";
  ctx.lineWidth = 14;
  ctx.strokeText(String(result.score), POSTER_WIDTH / 2, 670);
  ctx.fillText(String(result.score), POSTER_WIDTH / 2, 670);

  ctx.fillStyle = "#0f604e";
  ctx.font = `400 76px ${BRUSH_FONT_FAMILY}`;
  drawCenteredLines(ctx, createPosterTextPlan(result).titleLines, POSTER_WIDTH / 2, 804, 74);

  ctx.fillStyle = "#126a58";
  ctx.font = `800 36px ${BODY_FONT_FAMILY}`;
  ctx.fillText(`坚持时间 ${formatDuration(result.elapsedMs ?? 0)}`, POSTER_WIDTH / 2, 890);

  const record = result.record ?? { bestScore: 0, bestTimeMs: 0 };
  ctx.fillStyle = result.isNewRecord ? "#bd2f22" : "#8d3a22";
  ctx.font = `700 34px ${BODY_FONT_FAMILY}`;
  ctx.fillText(
    `${result.isNewRecord ? "新纪录 " : "历史最高 "}${record.bestScore}分 / ${formatDuration(record.bestTimeMs)}`,
    POSTER_WIDTH / 2,
    950,
  );

  ctx.fillStyle = "#8d3a22";
  ctx.font = `400 56px ${BRUSH_FONT_FAMILY}`;
  wrapCenteredText(ctx, result.blessing, POSTER_WIDTH / 2, 1030, 560, 62);
}

export function createPosterTextPlan(result: ResultData): PosterTextPlan {
  return {
    isLinkBonus: false,
    titleLines: formatResultTitleLines(result.title),
    lines: [],
  };
}

function drawPixelPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
): void {
  ctx.save();
  ctx.fillStyle = "rgba(255, 251, 234, 0.88)";
  ctx.strokeStyle = "#d6ae5e";
  ctx.lineWidth = 8;
  ctx.fillRect(x, y, width, height);
  ctx.strokeRect(x, y, width, height);
  ctx.strokeStyle = "#bd2f22";
  ctx.lineWidth = 4;
  ctx.strokeRect(x + 22, y + 22, width - 44, height - 44);
  ctx.restore();
}

function wrapCenteredText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
): void {
  const chars = [...text];
  const lines: string[] = [];
  let current = "";
  for (const char of chars) {
    const next = current + char;
    if (ctx.measureText(next).width > maxWidth && current) {
      lines.push(current);
      current = char;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  const startY = y - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((line, index) => ctx.fillText(line, x, startY + index * lineHeight));
}

function drawCenteredLines(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  x: number,
  y: number,
  lineHeight: number,
): void {
  const startY = y - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((line, index) => ctx.fillText(line, x, startY + index * lineHeight));
}

async function ensurePosterFonts(): Promise<void> {
  if (!("fonts" in document)) return;
  await Promise.all([
    document.fonts.load(`400 74px ${BRUSH_FONT_FAMILY}`),
    document.fonts.ready,
  ]);
}

function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}
