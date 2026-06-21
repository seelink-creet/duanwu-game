import { describe, expect, it } from "vitest";
import { ITEM_DEFINITIONS } from "./content";
import { loadItemAssetEntries } from "./assets";

describe("item atlas loading", () => {
  it("loads a shared item atlas image once and reuses it for every item source", async () => {
    const loadedUrls: string[] = [];
    const fakeImage = {} as HTMLImageElement;

    const entries = await loadItemAssetEntries(ITEM_DEFINITIONS, async (url) => {
      loadedUrls.push(url);
      return fakeImage;
    });

    expect(new Set(ITEM_DEFINITIONS.map((definition) => definition.imageUrl)).size).toBe(1);
    expect(loadedUrls).toEqual([ITEM_DEFINITIONS[0].imageUrl]);
    expect(entries).toHaveLength(ITEM_DEFINITIONS.length);
    expect(entries.every(([, asset]) => asset.image === fakeImage)).toBe(true);
  });
});
