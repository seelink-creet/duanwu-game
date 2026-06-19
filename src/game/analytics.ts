import type { BuffType, GameMode, LinkLetter } from "./types";

export type TrackEventName =
  | "link_letter_spawn"
  | "link_letter_collect"
  | "link_bonus_complete"
  | "link_bonus_start"
  | "link_bonus_end"
  | "link_bonus_clear_bad_items"
  | "link_easter_egg_view"
  | "buff_activated";

export interface TrackEventPayload {
  mode: GameMode;
  letter?: LinkLetter;
  buffType?: BuffType;
  spawnMultiplier?: number;
  finalScore?: number;
  currentScore?: number;
  health?: number;
  linkBonusCount?: number;
  duration?: number;
  clearedBadItemCount?: number;
  isNewRecord?: boolean;
}

export function trackEvent(name: TrackEventName, payload: TrackEventPayload): void {
  console.log("[trackEvent]", name, payload);
}
