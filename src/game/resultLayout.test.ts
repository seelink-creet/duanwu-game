import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("mobile result layout", () => {
  it("keeps result actions visible without depending on scrolling in browser WebViews", () => {
    const css = readFileSync("src/styles.css", "utf8");

    expect(css).toMatch(/\.result-screen\s*\{[^}]*overflow:\s*hidden/s);
    expect(css).toMatch(/\.result-screen\s*\{[^}]*justify-content:\s*center/s);
    expect(css).toMatch(/\.result-actions\s*\{[^}]*position:\s*relative/s);
    expect(css).toMatch(/\.result-actions\s*\{[^}]*flex-shrink:\s*0/s);
    expect(css).toMatch(/\.result-copy\s*\{[^}]*margin-top:\s*0/s);
    expect(css).toMatch(/@media\s*\(max-height:\s*760px\)/);
    expect(css).toMatch(/@media\s*\(max-height:\s*760px\)\s*\{[^}]*\.result-screen\s*\{[^}]*justify-content:\s*flex-start/s);
  });
});
