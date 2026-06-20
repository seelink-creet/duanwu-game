import { describe, expect, it, vi } from "vitest";
import { syncViewportHeightVariable } from "./viewport";

describe("mobile viewport sizing", () => {
  it("syncs the app height CSS variable from the actual WebView innerHeight", () => {
    const setProperty = vi.fn();
    syncViewportHeightVariable(
      { innerHeight: 731 },
      { documentElement: { style: { setProperty } } },
    );

    expect(setProperty).toHaveBeenCalledWith("--app-height", "731px");
  });
});
