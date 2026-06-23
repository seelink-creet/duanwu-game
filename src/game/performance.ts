import type { PerformanceTier } from "./types";

const MOBILE_WIDTH_BREAKPOINT = 520;
export const HUD_UPDATE_INTERVAL_MS = 200;

export interface EffectBudget {
  floatTextCap: number;
  burstCap: number;
  dissolveSparkCount: number;
  goodSparkCount: number;
  buffSparkCount: number;
  linkSparkCount: number;
  speedTrailCount: number;
  waterSparkCount: number;
}

export function getRenderDpr(
  devicePixelRatio: number,
  viewportWidth: number,
  tier: PerformanceTier,
): number {
  const dpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  const mobile = viewportWidth <= MOBILE_WIDTH_BREAKPOINT;
  let cap = mobile ? 1.25 : 2;
  if (tier === "medium") cap = mobile ? 1.15 : 1.75;
  if (tier === "low") cap = mobile ? 1 : 1.5;
  return Math.max(1, Math.min(dpr, cap));
}

export function getInitialPerformanceTier(
  viewportWidth: number,
  userAgent = "",
): PerformanceTier {
  const mobile = viewportWidth <= MOBILE_WIDTH_BREAKPOINT;
  if (!mobile) return "high";
  if (/micromessenger|android/i.test(userAgent)) return "low";
  return "medium";
}

export function getMaxActiveFallingItems(
  viewportWidth: number,
  tier: PerformanceTier,
  linkBonusActive: boolean,
): number {
  const mobile = viewportWidth <= MOBILE_WIDTH_BREAKPOINT;
  if (tier === "low") return mobile ? (linkBonusActive ? 8 : 6) : 16;
  if (tier === "medium") return mobile ? (linkBonusActive ? 12 : 10) : 20;
  return mobile ? (linkBonusActive ? 14 : 12) : 22;
}

export function getMinSpawnIntervalMs(
  viewportWidth: number,
  tier: PerformanceTier,
  linkBonusActive: boolean,
): number {
  const mobile = viewportWidth <= MOBILE_WIDTH_BREAKPOINT;
  if (tier === "low") return mobile ? 440 : 300;
  if (tier === "medium") return mobile ? 380 : 260;
  if (linkBonusActive) return mobile ? 320 : 250;
  return mobile ? 340 : 220;
}

export function getEffectBudget(
  viewportWidth: number,
  tier: PerformanceTier,
): EffectBudget {
  const mobile = viewportWidth <= MOBILE_WIDTH_BREAKPOINT;
  if (tier === "low") {
    return {
      floatTextCap: mobile ? 3 : 6,
      burstCap: mobile ? 4 : 8,
      dissolveSparkCount: mobile ? 1 : 2,
      goodSparkCount: mobile ? 0 : 1,
      buffSparkCount: mobile ? 1 : 2,
      linkSparkCount: mobile ? 2 : 3,
      speedTrailCount: mobile ? 2 : 3,
      waterSparkCount: mobile ? 2 : 3,
    };
  }
  if (tier === "medium") {
    return {
      floatTextCap: mobile ? 4 : 8,
      burstCap: mobile ? 5 : 10,
      dissolveSparkCount: mobile ? 2 : 3,
      goodSparkCount: mobile ? 1 : 2,
      buffSparkCount: mobile ? 2 : 3,
      linkSparkCount: mobile ? 3 : 4,
      speedTrailCount: mobile ? 3 : 4,
      waterSparkCount: mobile ? 3 : 4,
    };
  }
  return {
    floatTextCap: mobile ? 5 : 10,
    burstCap: mobile ? 6 : 12,
    dissolveSparkCount: mobile ? 2 : 4,
    goodSparkCount: mobile ? 1 : 3,
    buffSparkCount: mobile ? 2 : 4,
    linkSparkCount: mobile ? 3 : 5,
    speedTrailCount: mobile ? 3 : 5,
    waterSparkCount: mobile ? 3 : 5,
  };
}

export class AdaptivePerformanceController {
  private slowScore = 0;
  private readonly minimumTier: PerformanceTier;
  private tierInternal: PerformanceTier;

  constructor(initialTier: PerformanceTier = "high") {
    this.minimumTier = initialTier;
    this.tierInternal = initialTier;
  }

  get tier(): PerformanceTier {
    return this.tierInternal;
  }

  get frameIntervalMs(): number {
    if (this.tierInternal === "low") return 1000 / 30;
    if (this.tierInternal === "medium") return 1000 / 45;
    return 1000 / 60;
  }

  recordFrame(dtMs: number): void {
    if (dtMs >= 58) {
      this.slowScore += 2;
    } else if (dtMs >= 42) {
      this.slowScore += 1;
    } else {
      this.slowScore = Math.max(0, this.slowScore - 0.25);
    }

    if (this.slowScore >= 18) {
      this.tierInternal = "low";
    } else if (this.slowScore >= 8) {
      this.tierInternal = moreConstrainedTier("medium", this.minimumTier);
    } else if (this.slowScore <= 2) {
      this.tierInternal = moreConstrainedTier("high", this.minimumTier);
    }
  }
}

function moreConstrainedTier(a: PerformanceTier, b: PerformanceTier): PerformanceTier {
  const rank: Record<PerformanceTier, number> = { high: 0, medium: 1, low: 2 };
  return rank[a] >= rank[b] ? a : b;
}
