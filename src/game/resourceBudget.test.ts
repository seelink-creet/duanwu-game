import { existsSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BACKGROUND_URLS } from "./content";

describe("mobile resource budget", () => {
  it("uses WebP backgrounds for runtime loading", () => {
    expect(BACKGROUND_URLS.home).toContain("home_bg.webp");
    expect(BACKGROUND_URLS.game).toContain("game_bg.webp");
    expect(BACKGROUND_URLS.result).toContain("result_bg.webp");
    expect(BACKGROUND_URLS.home).toContain("assets_runtime/04_backgrounds/");
    expect(Object.values(BACKGROUND_URLS.resultVariants).every((url) => url.includes(".webp"))).toBe(true);
  });

  it("keeps optimized background files available and smaller than the PNG sources", () => {
    for (const name of ["home_bg", "game_bg", "result_bg"] as const) {
      const webp = `assets_runtime/04_backgrounds/${name}.webp`;
      const png = `assets/04_backgrounds/${name}.png`;

      expect(existsSync(webp)).toBe(true);
      expect(statSync(webp).size).toBeLessThan(statSync(png).size);
    }
  });

  it("loads the brush font from a subset WOFF2", () => {
    const subset = "assets/fonts/ma-shan-zheng-subset.woff2";

    expect(existsSync(subset)).toBe(true);
    expect(statSync(subset).size).toBeLessThan(statSync("assets/fonts/ma-shan-zheng.ttf").size);
  });
});
