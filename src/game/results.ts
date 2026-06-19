import { BLESSINGS } from "./content";
import type { RandomSource } from "./types";

export function getTitleForScore(score: number): string {
  if (score <= 30) return "小福粽";
  if (score <= 60) return "好运粽";
  if (score <= 90) return "满福龙舟手";
  if (score <= 120) return "端午福王";
  return "天选粽子王";
}

export function getEndlessTitleForTime(elapsedMs: number): string {
  if (elapsedMs <= 30_000) return "初试龙舟手";
  if (elapsedMs <= 60_000) return "接福小能手";
  if (elapsedMs <= 90_000) return "满福划桨手";
  if (elapsedMs <= 120_000) return "端午破浪者";
  return "天选福舟王";
}

export function getRandomBlessing(rng: RandomSource = Math.random): string {
  const index = Math.floor(rng() * BLESSINGS.length) % BLESSINGS.length;
  return BLESSINGS[index];
}
