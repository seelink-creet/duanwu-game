import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AudioManager } from "./audio";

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
  });

  afterEach(() => {
    vi.unstubAllGlobals();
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
});
