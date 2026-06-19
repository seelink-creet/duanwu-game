import { normalizeEndlessDifficultyId } from "./simulation";
import type { EndlessDifficultyId, EndlessRecord } from "./types";

const ENDLESS_RECORD_KEY = "duanwu-endless-record";
const ENDLESS_DIFFICULTY_KEY = "duanwu_endless_difficulty";
const EMPTY_RECORD: EndlessRecord = { bestScore: 0, bestTimeMs: 0 };

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function readEndlessRecord(
  storage: StorageLike = localStorage,
  difficultyId: EndlessDifficultyId = 1,
): EndlessRecord {
  try {
    const raw = storage.getItem(getEndlessRecordKey(difficultyId));
    if (!raw) return { ...EMPTY_RECORD };
    const parsed = JSON.parse(raw) as Partial<EndlessRecord>;
    return {
      bestScore: normalizeRecordValue(parsed.bestScore),
      bestTimeMs: normalizeRecordValue(parsed.bestTimeMs),
    };
  } catch {
    return { ...EMPTY_RECORD };
  }
}

export function updateEndlessRecord(
  score: number,
  timeMs: number,
  storage: StorageLike = localStorage,
  difficultyId: EndlessDifficultyId = 1,
): { record: EndlessRecord; isNewRecord: boolean } {
  const previous = readEndlessRecord(storage, difficultyId);
  const record = {
    bestScore: Math.max(previous.bestScore, normalizeRecordValue(score)),
    bestTimeMs: Math.max(previous.bestTimeMs, normalizeRecordValue(timeMs)),
  };
  const isNewRecord = record.bestScore > previous.bestScore || record.bestTimeMs > previous.bestTimeMs;
  if (isNewRecord) {
    try {
      storage.setItem(getEndlessRecordKey(difficultyId), JSON.stringify(record));
    } catch {
      // Ignore storage errors in private browsing modes.
    }
  }
  return { record, isNewRecord };
}

export function readEndlessDifficultySelection(storage: StorageLike = localStorage): EndlessDifficultyId {
  try {
    return normalizeEndlessDifficultyId(storage.getItem(ENDLESS_DIFFICULTY_KEY));
  } catch {
    return 1;
  }
}

export function writeEndlessDifficultySelection(
  difficultyId: EndlessDifficultyId,
  storage: StorageLike = localStorage,
): void {
  try {
    storage.setItem(ENDLESS_DIFFICULTY_KEY, String(difficultyId));
  } catch {
    // Ignore storage errors in private browsing modes.
  }
}

function getEndlessRecordKey(difficultyId: EndlessDifficultyId): string {
  const normalized = normalizeEndlessDifficultyId(difficultyId);
  return normalized === 1 ? ENDLESS_RECORD_KEY : `${ENDLESS_RECORD_KEY}-${normalized}`;
}

function normalizeRecordValue(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}
