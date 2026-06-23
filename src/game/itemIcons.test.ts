import { describe, expect, it } from "vitest";
import { CATALOG_ITEMS } from "./catalog";
import { ITEM_DEFINITIONS, getCatalogItemIconUrl, getItemIconUrl } from "./content";

describe("DOM item icons", () => {
  it("uses individual icon files instead of the gameplay atlas for catalog items", () => {
    for (const item of CATALOG_ITEMS) {
      const iconUrl = getCatalogItemIconUrl(item.itemId);

      expect(iconUrl).toContain("assets_runtime/03_items/catalog/");
      expect(iconUrl).not.toContain("items_atlas.png");
    }
  });

  it("provides individual icon files for every item shown outside canvas", () => {
    for (const definition of ITEM_DEFINITIONS) {
      const iconUrl = getItemIconUrl(definition.id);

      expect(iconUrl).toContain("assets_runtime/03_items/");
      expect(iconUrl).not.toContain("items_atlas.png");
      if (definition.kind === "buff") {
        expect(iconUrl).toContain("/buff/");
      }
      if (definition.kind === "linkLetter") {
        expect(iconUrl).toContain("/link_letters/");
      }
    }
  });
});
