import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("timed mode copy", () => {
  it("uses 20 second wording on the home screen", () => {
    const html = readFileSync("index.html", "utf8");

    expect(html).toContain("20秒接住你的端午好运");
    expect(html).toContain("20秒接福");
    expect(html).toContain("LinkLiu制作");
    expect(html).not.toContain("15秒");
  });
});

describe("catalog copy", () => {
  it("keeps the catalog entry hidden on the initial home screen", () => {
    const html = readFileSync("index.html", "utf8");

    expect(html).toContain(
      '<button id="catalog-button" class="catalog-button" type="button" hidden>',
    );
    expect(html).toContain("端午图鉴");
    expect(html).toContain("已解锁");
    expect(html).toContain('id="catalog-unlock-tip"');
    expect(html).toContain("你已解锁端午图鉴");
    expect(html).toContain('id="catalog-screen"');
  });
});

describe("rules entry copy", () => {
  it("keeps home rules lightweight and provides a reusable rules modal", () => {
    const html = readFileSync("index.html", "utf8");

    expect(html).toContain('id="rules-button"');
    expect(html).toContain('id="settings-button"');
    expect(html).toContain("玩法说明");
    expect(html).toContain("设置");
    expect(html).toContain("缩小程度");
    expect(html).toContain('id="rules-modal"');
    expect(html).toContain('id="settings-modal"');
    expect(html).toContain('id="rules-groups"');
    expect(html).not.toContain('class="rule-strip"');
  });
});
