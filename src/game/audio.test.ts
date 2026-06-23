import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AudioManager } from "./audio";
import { AUDIO_MANIFEST } from "./content";

class FakeAudio {
  static instances: FakeAudio[] = [];

  src: string;
  currentTime = 0;
  loop = false;
  muted = false;
  preload = "";
  volume = 1;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  load = vi.fn();
  pause = vi.fn();
  play = vi.fn(() => Promise.resolve());

  constructor(src = "") {
    this.src = src;
    FakeAudio.instances.push(this);
  }

  cloneNode(): FakeAudio {
    const clone = new FakeAudio(this.src);
    clone.loop = this.loop;
    clone.muted = this.muted;
    clone.preload = this.preload;
    clone.volume = this.volume;
    return clone;
  }
}

describe("AudioManager bgm playback", () => {
  beforeEach(() => {
    FakeAudio.instances = [];
    vi.stubGlobal("Audio", FakeAudio);
    vi.spyOn(performance, "now").mockReturnValue(1_000);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("uses the optimized m4a home and result BGM files", () => {
    expect(AUDIO_MANIFEST.bgm.home).toContain("home_bgm.m4a");
    expect(AUDIO_MANIFEST.bgm.result).toContain("result_jingle.m4a");
  });

  it("uses m4a files for all runtime sfx and voice audio", () => {
    const audioUrls = [
      ...Object.values(AUDIO_MANIFEST.sfx),
      AUDIO_MANIFEST.voice.gameStart,
      AUDIO_MANIFEST.voice.countdown3s,
      ...AUDIO_MANIFEST.voice.results,
    ];

    expect(audioUrls.length).toBeGreaterThan(0);
    expect(audioUrls.every((url) => url.endsWith(".m4a"))).toBe(true);
    expect(AUDIO_MANIFEST.sfx.uiClick).toContain("ui_click.m4a");
    expect(AUDIO_MANIFEST.sfx.mugwortSwing).toContain("aicao_through.m4a");
    expect(AUDIO_MANIFEST.sfx.ropeAbsorb).toContain("wcs_xishou.m4a");
  });

  it("plays the result jingle once instead of looping it", async () => {
    const audio = new AudioManager();

    await audio.unlock();
    await audio.playBgm("result");

    const resultJingle = FakeAudio.instances.find((instance) => instance.src.includes("result_jingle"));
    expect(resultJingle).toBeDefined();
    expect(resultJingle?.play).toHaveBeenCalledTimes(1);
    expect(resultJingle?.loop).toBe(false);
  });

  it("does not create result voice audio nodes until a result voice is requested", async () => {
    const audio = new AudioManager();

    expect(FakeAudio.instances.some((instance) => instance.src.includes("voice_result"))).toBe(false);

    await audio.unlock();

    expect(FakeAudio.instances.some((instance) => instance.src.includes("voice_result"))).toBe(false);

    audio.playRandomResultVoice();

    expect(FakeAudio.instances.some((instance) => instance.src.includes("voice_result"))).toBe(true);
  });

  it("can disable BGM for mobile turbo mode while keeping SFX available", async () => {
    const audio = new AudioManager({ bgmEnabled: false });

    await audio.unlock();
    await audio.playBgm("game");
    vi.mocked(performance.now).mockReturnValue(3_000);
    audio.playSfx("uiClick");

    const gameBgm = FakeAudio.instances.find((instance) => instance.src.includes("game_bgm"));
    const uiClickPlays = FakeAudio.instances
      .filter((instance) => instance.src.includes("ui_click"))
      .reduce((total, instance) => total + instance.play.mock.calls.length, 0);

    expect(gameBgm?.play).not.toHaveBeenCalled();
    expect(uiClickPlays).toBe(1);
  });

  it("reuses a bounded SFX pool instead of cloning a new audio node for every play", async () => {
    const audio = new AudioManager();
    await audio.unlock();
    const instanceCountBeforePlay = FakeAudio.instances.length;

    for (let index = 0; index < 10; index += 1) {
      vi.mocked(performance.now).mockReturnValue(1_000 + index * 100);
      audio.playSfx("catchGood01");
    }

    expect(FakeAudio.instances.length - instanceCountBeforePlay).toBeLessThanOrEqual(1);
  });

  it("throttles repeated SFX plays within the cooldown window", async () => {
    const audio = new AudioManager();
    await audio.unlock();

    vi.mocked(performance.now).mockReturnValue(2_000);
    audio.playSfx("catchBad");
    vi.mocked(performance.now).mockReturnValue(2_020);
    audio.playSfx("catchBad");

    const catchBadPlays = FakeAudio.instances
      .filter((instance) => instance.src.includes("catch_bad"))
      .reduce((total, instance) => total + instance.play.mock.calls.length, 0);
    expect(catchBadPlays).toBe(1);
  });

  it("plays dedicated action sfx for mugwort swing and rope absorb", async () => {
    const audio = new AudioManager();
    await audio.unlock();

    vi.mocked(performance.now).mockReturnValue(3_000);
    audio.playMugwortSwing();
    vi.mocked(performance.now).mockReturnValue(3_200);
    audio.playRopeAbsorb();

    const mugwortPlays = FakeAudio.instances
      .filter((instance) => instance.src.includes("aicao_through"))
      .reduce((total, instance) => total + instance.play.mock.calls.length, 0);
    const ropePlays = FakeAudio.instances
      .filter((instance) => instance.src.includes("wcs_xishou"))
      .reduce((total, instance) => total + instance.play.mock.calls.length, 0);

    expect(mugwortPlays).toBe(1);
    expect(ropePlays).toBe(1);
  });
});
