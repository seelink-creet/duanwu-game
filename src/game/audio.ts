import { AUDIO_MANIFEST } from "./content";

type BgmKey = keyof typeof AUDIO_MANIFEST.bgm;
type SfxKey = keyof typeof AUDIO_MANIFEST.sfx;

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

export class AudioManager {
  private readonly bgm = createAudioMap(AUDIO_MANIFEST.bgm, BGM_LOOP);
  private readonly sfx = createAudioMap(AUDIO_MANIFEST.sfx, false);
  private readonly voices = {
    gameStart: new Audio(AUDIO_MANIFEST.voice.gameStart),
    countdown3s: new Audio(AUDIO_MANIFEST.voice.countdown3s),
    results: AUDIO_MANIFEST.voice.results.map((url) => new Audio(url)),
  };
  private unlocked = false;
  private activeBgm: BgmKey | null = null;
  private currentVoice: HTMLAudioElement | null = null;
  private mutedInternal = readMutedPreference();
  private lastLinkBonusAt = -Infinity;

  constructor() {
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
      ...Object.values(this.sfx),
      this.voices.gameStart,
      this.voices.countdown3s,
      ...this.voices.results,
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
    } else if (this.activeBgm) {
      void this.playBgm(this.activeBgm);
    }
  }

  async playBgm(track: BgmKey): Promise<void> {
    this.activeBgm = track;
    if (this.mutedInternal || !this.unlocked) return;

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

  private playSfxInternal(
    key: SfxKey,
    options: { volume?: number; duckBgm?: boolean } = {},
  ): void {
    if (this.mutedInternal || !this.unlocked) return;
    const source = this.sfx[key];
    const audio = source.cloneNode(true) as HTMLAudioElement;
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
    const voices = this.voices.results;
    const voice = voices[Math.floor(Math.random() * voices.length) % voices.length];
    this.playVoice(voice);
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
    if (!this.activeBgm) return;
    this.bgm[this.activeBgm].volume = ducked ? 0.25 : BGM_VOLUME[this.activeBgm];
  }

  private applyMuted(): void {
    const allAudio = [
      ...Object.values(this.bgm),
      ...Object.values(this.sfx),
      this.voices.gameStart,
      this.voices.countdown3s,
      ...this.voices.results,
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

function readMutedPreference(): boolean {
  try {
    return localStorage.getItem("duanwu-muted") === "1";
  } catch {
    return false;
  }
}
