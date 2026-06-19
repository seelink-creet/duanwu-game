const PUNCTUATION_BREAKS = new Set(["，", ",", "。", "！", "!", "？", "?", "；", ";", "：", ":"]);
const MIN_TITLE_LINE_CHARS = 3;

export const BRUSH_FONT_FAMILY =
  "'Ma Shan Zheng', 'PingFang SC', 'Noto Sans SC', 'Microsoft YaHei', sans-serif";

export function formatResultTitleLines(text: string): string[] {
  const normalized = text.trim();
  if (!normalized) return [""];

  const chars = [...normalized];
  const candidates = chars
    .map((char, index) => ({ char, index }))
    .filter(({ char }) => PUNCTUATION_BREAKS.has(char))
    .map(({ index }) => ({
      index,
      left: chars.slice(0, index + 1).join(""),
      right: chars.slice(index + 1).join(""),
      distanceFromMiddle: Math.abs(index + 1 - chars.length / 2),
    }))
    .filter(({ left, right }) => left.length >= MIN_TITLE_LINE_CHARS && right.length >= MIN_TITLE_LINE_CHARS)
    .sort((a, b) => a.distanceFromMiddle - b.distanceFromMiddle);

  const split = candidates[0];
  return split ? [split.left, split.right] : [normalized];
}
