import { AUDIO_MANIFEST } from "./content";

type BgmKey = keyof typeof AUDIO_MANIFEST.bgm;
type SfxKey = keyof typeof AUDIO_MANIFEST.sfx;

export interface AudioManagerOptions {
  bgmEnabled?: boolean;
}

const BGM_VOLUME: Record<BgmKey, number> = {
  home: 0.35,
  game: 0.45,
  result: 0.35,
};

const BGM_LOOP: Record<BgmKey, boolean> = {
  home: true,
  game: true,
  result: false,
};

const SFX_POOL_SIZE: Record<SfxKey, number> = {
  catchGood01: 3,
  catchGood02: 3,
  catchBad: 2,
  countdownTick: 1,
  gameFinish: 1,
  linkBonus: 1,
  mugwortSwing: 1,
  readyGo: 1,
  ropeAbsorb: 1,
  start: 1,
  uiClick: 2,
};

const SFX_COOLDOWN_MS: Record<SfxKey, number> = {
  catchGood01: 55,
  catchGood02: 55,
  catchBad: 90,
  countdownTick: 180,
  gameFinish: 260,
  linkBonus: 700,
  mugwortSwing: 260,
  readyGo: 120,
  ropeAbsorb: 260,
  start: 120,
  uiClick: 70,
};

export class AudioManager {
  private readonly bgm = createAudioMap(AUDIO_MANIFEST.bgm, BGM_LOOP);
  private readonly sfxPools = createAudioPools(AUDIO_MANIFEST.sfx, SFX_POOL_SIZE);
  private readonly sfxPoolCursor = createPoolCursor(AUDIO_MANIFEST.sfx);
  private readonly lastSfxAt = createLastSfxMap(AUDIO_MANIFEST.sfx);
  private readonly resultVoiceUrls: readonly string[] = AUDIO_MANIFEST.voice.results;
  private readonly resultVoicePool = new Map<string, HTMLAudioElement>();
  private readonly voices = {
    gameStart: new Audio(AUDIO_MANIFEST.voice.gameStart),
    countdown3s: new Audio(AUDIO_MANIFEST.voice.countdown3s),
  };
  private unlocked = false;
  private activeBgm: BgmKey | null = null;
  private currentVoice: HTMLAudioElement | null = null;
  private mutedInternal = readMutedPreference();
  private lastLinkBonusAt = -Infinity;
  private readonly bgmEnabled: boolean;

  constructor(options: AudioManagerOptions = {}) {
    this.bgmEnabled = options.bgmEnabled ?? true;
    this.applyMuted();
  }

  get muted(): boolean {
    return this.mutedInternal;
  }

  async unlock(): Promise<void> {
    if (this.unlocked) return;
    this.unlocked = true;
    const allAudio = [
      ...Object.values(this.bgm),
      ...Object.values(this.sfxPools).flat(),
      this.voices.gameStart,
      this.voices.countdown3s,
    ];
    for (const audio of allAudio) {
      audio.preload = "auto";
      audio.load();
    }
  }

  setMuted(muted: boolean): void {
    this.mutedInternal = muted;
    try {
      localStorage.setItem("duanwu-muted", muted ? "1" : "0");
    } catch {
      // Ignore storage errors in private browsing modes.
    }
    this.applyMuted();
    if (muted) {
      this.stopVoices();
      for (const track of Object.values(this.bgm)) {
        track.pause();
      }
    } else if (this.activeBgm && this.bgmEnabled) {
      void this.playBgm(this.activeBgm);
    }
  }

  async playBgm(track: BgmKey): Promise<void> {
    this.activeBgm = track;
    if (!this.bgmEnabled || this.mutedInternal || !this.unlocked) return;

    for (const [key, audio] of Object.entries(this.bgm) as [BgmKey, HTMLAudioElement][]) {
      if (key !== track) {
        audio.pause();
        audio.currentTime = 0;
      }
    }

    const audio = this.bgm[track];
    audio.volume = BGM_VOLUME[track];
    audio.loop = BGM_LOOP[track];
    try {
      await audio.play();
    } catch {
      // Mobile browsers may still reject playback until a stronger gesture.
    }
  }

  stopBgm(): void {
    this.activeBgm = null;
    for (const audio of Object.values(this.bgm)) {
      audio.pause();
      audio.currentTime = 0;
    }
  }

  playSfx(key: SfxKey): void {
    this.playSfxInternal(key);
  }

  playLinkBonus(): void {
    const now = performance.now();
    if (now - this.lastLinkBonusAt < 700) return;
    this.lastLinkBonusAt = now;
    this.playSfxInternal("linkBonus", { volume: 0.82, duckBgm: true });
  }

  playMugwortSwing(): void {
    this.playSfxInternal("mugwortSwing", { volume: 0.86 });
  }

  playRopeAbsorb(): void {
    this.playSfxInternal("ropeAbsorb", { volume: 0.86 });
  }

  private playSfxInternal(
    key: SfxKey,
    options: { volume?: number; duckBgm?: boolean } = {},
  ): void {
    if (this.mutedInternal || !this.unlocked) return;
    const now = performance.now();
    if (now - this.lastSfxAt[key] < SFX_COOLDOWN_MS[key]) return;
    this.lastSfxAt[key] = now;

    const pool = this.sfxPools[key];
    const cursor = this.sfxPoolCursor[key] % pool.length;
    this.sfxPoolCursor[key] = (cursor + 1) % pool.length;
    const audio = pool[cursor];
    audio.pause();
    audio.currentTime = 0;
    audio.muted = this.mutedInternal;
    audio.volume = options.volume ?? 0.75;
    if (options.duckBgm) {
      this.duckBgm(true);
      audio.onended = () => this.duckBgm(false);
      audio.onerror = () => this.duckBgm(false);
    }
    void audio.play().catch(() => {
      if (options.duckBgm) this.duckBgm(false);
    });
  }

  playCatchGood(): void {
    this.playSfx(Math.random() > 0.5 ? "catchGood01" : "catchGood02");
  }

  playGameStartVoice(): void {
    this.playVoice(this.voices.gameStart);
  }

  playCountdownVoice(): void {
    this.playVoice(this.voices.countdown3s);
  }

  playRandomResultVoice(): void {
    if (this.resultVoiceUrls.length === 0) return;
    const url = this.resultVoiceUrls[Math.floor(Math.random() * this.resultVoiceUrls.length) % this.resultVoiceUrls.length];
    const voice = this.getResultVoice(url);
    this.playVoice(voice);
  }

  private getResultVoice(url: string): HTMLAudioElement {
    const cached = this.resultVoicePool.get(url);
    if (cached) return cached;

    const audio = new Audio(url);
    audio.preload = "auto";
    audio.muted = this.mutedInternal;
    this.resultVoicePool.set(url, audio);
    if (this.unlocked) {
      audio.load();
    }
    return audio;
  }

  private playVoice(audio: HTMLAudioElement): void {
    if (this.mutedInternal || !this.unlocked) return;
    this.stopVoices();
    this.currentVoice = audio;
    audio.currentTime = 0;
    audio.volume = 0.92;
    this.duckBgm(true);
    audio.onended = () => this.duckBgm(false);
    audio.onerror = () => this.duckBgm(false);
    void audio.play().catch(() => this.duckBgm(false));
  }

  private stopVoices(): void {
    if (!this.currentVoice) return;
    this.currentVoice.pause();
    this.currentVoice.currentTime = 0;
    this.currentVoice = null;
    this.duckBgm(false);
  }

  private duckBgm(ducked: boolean): void {
    if (!this.activeBgm || !this.bgmEnabled) return;
    this.bgm[this.activeBgm].volume = ducked ? 0.25 : BGM_VOLUME[this.activeBgm];
  }

  private applyMuted(): void {
    const allAudio = [
      ...Object.values(this.bgm),
      ...Object.values(this.sfxPools).flat(),
      this.voices.gameStart,
      this.voices.countdown3s,
      ...this.resultVoicePool.values(),
    ];
    for (const audio of allAudio) {
      audio.muted = this.mutedInternal;
    }
  }
}

function createAudioMap<T extends Record<string, string>>(
  urls: T,
  loop: boolean | Partial<Record<keyof T, boolean>>,
): Record<keyof T, HTMLAudioElement> {
  return Object.fromEntries(
    Object.entries(urls).map(([key, url]) => {
      const audio = new Audio(url);
      audio.preload = "auto";
      audio.loop = typeof loop === "boolean" ? loop : loop[key as keyof T] ?? false;
      return [key, audio];
    }),
  ) as Record<keyof T, HTMLAudioElement>;
}

function createAudioPools<T extends Record<string, string>>(
  urls: T,
  sizes: Record<keyof T, number>,
): Record<keyof T, HTMLAudioElement[]> {
  return Object.fromEntries(
    Object.entries(urls).map(([key, url]) => {
      const poolSize = Math.max(1, sizes[key as keyof T] ?? 1);
      const pool = Array.from({ length: poolSize }, () => {
        const audio = new Audio(url);
        audio.preload = "auto";
        audio.loop = false;
        return audio;
      });
      return [key, pool];
    }),
  ) as Record<keyof T, HTMLAudioElement[]>;
}

function createPoolCursor<T extends Record<string, string>>(urls: T): Record<keyof T, number> {
  return Object.fromEntries(Object.keys(urls).map((key) => [key, 0])) as Record<keyof T, number>;
}

function createLastSfxMap<T extends Record<string, string>>(urls: T): Record<keyof T, number> {
  return Object.fromEntries(Object.keys(urls).map((key) => [key, Number.NEGATIVE_INFINITY])) as Record<keyof T, number>;
}

function readMutedPreference(): boolean {
  try {
    return localStorage.getItem("duanwu-muted") === "1";
  } catch {
    return false;
  }
}
