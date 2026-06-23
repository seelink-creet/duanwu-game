import { describe, expect, it } from "vitest";
import { getMugwortButtonRect, getRopeButtonRect } from "./layout";

describe("action button layout", () => {
  it("keeps mugwort and rope action buttons on the left side above the dragon head area", () => {
    const mugwort = getMugwortButtonRect(390, 844, 195);
    const rope = getRopeButtonRect(390, 844, 195);

    expect(mugwort.width).toBe(mugwort.height);
    expect(rope.width).toBe(rope.height);
    expect(mugwort.left).toBeLessThanOrEqual(18);
    expect(rope.left).toBeLessThanOrEqual(18);
    expect(rope.bottom).toBeLessThan(mugwort.top);
    expect(mugwort.top).toBeLessThan(620);
  });
});
