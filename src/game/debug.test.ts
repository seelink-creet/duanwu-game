import { afterEach, describe, expect, it } from "vitest";
import { isDebugMode } from "./debug";

const originalWindowDescriptor = Object.getOwnPropertyDescriptor(globalThis, "window");

afterEach(() => {
  if (originalWindowDescriptor) {
    Object.defineProperty(globalThis, "window", originalWindowDescriptor);
  } else {
    Reflect.deleteProperty(globalThis, "window");
  }
});

function setWindowLocation(search: string, hash: string): void {
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      location: { search, hash },
    },
  });
}

describe("debug mode", () => {
  it("is enabled by default for placement tuning", () => {
    setWindowLocation("", "");

    expect(isDebugMode()).toBe(true);
  });

  it("keeps former query and hash entry points enabled", () => {
    for (const location of [
      { search: "?debug=1", hash: "" },
      { search: "?debug", hash: "" },
      { search: "", hash: "#debug" },
    ]) {
      setWindowLocation(location.search, location.hash);

      expect(isDebugMode()).toBe(true);
    }
  });
});
