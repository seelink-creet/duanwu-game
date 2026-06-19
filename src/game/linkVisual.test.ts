import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("LINK visual treatment", () => {
  it("keeps HUD letters unboxed and uses glow animation", () => {
    const css = readFileSync("src/styles.css", "utf8");

    expect(cssBlock(css, ".link-meter")).not.toMatch(/\bborder\s*:/);
    expect(cssBlock(css, ".link-meter")).not.toMatch(/\bbackground\s*:/);
    expect(cssBlock(css, ".link-meter span")).not.toMatch(/\bborder(?:-color|-radius)?\s*:/);
    expect(cssBlock(css, ".link-meter span")).not.toMatch(/\bbackground\s*:/);
    expect(cssBlock(css, ".link-meter span.is-collected")).toContain("animation: link-letter-neon");
    expect(css).toContain(".link-meter span.is-collected::before");
  });

  it("does not draw square backing behind falling LINK letters", () => {
    const renderer = readFileSync("src/game/renderer.ts", "utf8");

    expect(renderer).not.toContain("fillRect(-drawSize.width * 0.45");
    expect(renderer).toContain("drawLinkLetterGlow");
    expect(renderer).toContain("ctx.arc(");
  });
});

function cssBlock(source: string, selector: string): string {
  const start = source.indexOf(`${selector} {`);
  if (start === -1) return "";
  const bodyStart = source.indexOf("{", start);
  const bodyEnd = source.indexOf("}", bodyStart);
  return source.slice(bodyStart + 1, bodyEnd);
}
