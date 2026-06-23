import { describe, expect, it } from "vitest";
import {
  AdaptivePerformanceController,
  HUD_UPDATE_INTERVAL_MS,
  getInitialPerformanceTier,
  getMaxActiveFallingItems,
  getRenderDpr,
} from "./performance";

describe("mobile performance profile", () => {
  it("caps render DPR conservatively on narrow mobile screens", () => {
    expect(getRenderDpr(3, 390, "high")).toBe(1.25);
    expect(getRenderDpr(3, 1024, "high")).toBe(2);
    expect(getRenderDpr(3, 390, "low")).toBe(1);
  });

  it("keeps active falling item budgets low for WeChat-sized screens", () => {
    expect(getMaxActiveFallingItems(390, "high", false)).toBe(12);
    expect(getMaxActiveFallingItems(390, "high", true)).toBe(14);
    expect(getMaxActiveFallingItems(390, "low", false)).toBe(6);
    expect(getMaxActiveFallingItems(390, "low", true)).toBe(8);
  });

  it("starts constrained inside mobile and WeChat WebViews", () => {
    expect(getInitialPerformanceTier(390, "Mozilla/5.0 iPhone MicroMessenger")).toBe("low");
    expect(getInitialPerformanceTier(390, "Mozilla/5.0 iPhone Safari")).toBe("medium");
    expect(getInitialPerformanceTier(1024, "Mozilla/5.0 Desktop Safari")).toBe("high");
  });

  it("downgrades visual quality after sustained slow frames", () => {
    const controller = new AdaptivePerformanceController();

    for (let index = 0; index < 18; index += 1) {
      controller.recordFrame(68);
    }

    expect(controller.tier).toBe("low");
    expect(controller.frameIntervalMs).toBe(1000 / 30);
  });

  it("throttles HUD refreshes to five times per second", () => {
    expect(HUD_UPDATE_INTERVAL_MS).toBe(200);
  });
});
