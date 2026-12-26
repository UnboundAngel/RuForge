import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  AUDIO_OUTPUT_DEVICE_KEY,
  audioOutputSelectionSupported,
  getAudioOutputDeviceId,
  listAudioOutputDevices,
  setAudioOutputDeviceId,
  subscribeAudioOutputDeviceChange,
  subscribeAudioOutputDeviceId,
} from "../src/audioOutputDevices";

function installMemoryLocalStorage() {
  const map = new Map<string, string>();
  const storage = {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, String(value));
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
    clear: () => map.clear(),
  };
  Object.defineProperty(globalThis, "localStorage", {
    value: storage,
    configurable: true,
  });
}

describe("audioOutputDevices storage", () => {
  beforeEach(() => {
    installMemoryLocalStorage();
  });

  afterEach(() => {
    localStorage.removeItem(AUDIO_OUTPUT_DEVICE_KEY);
  });

  it("defaults to empty system default", () => {
    expect(getAudioOutputDeviceId()).toBe("");
  });

  it("persists and clears device id", () => {
    setAudioOutputDeviceId("sink-1");
    expect(getAudioOutputDeviceId()).toBe("sink-1");
    expect(localStorage.getItem(AUDIO_OUTPUT_DEVICE_KEY)).toBe("sink-1");
    setAudioOutputDeviceId("");
    expect(getAudioOutputDeviceId()).toBe("");
    expect(localStorage.getItem(AUDIO_OUTPUT_DEVICE_KEY)).toBeNull();
  });

  it("notifies subscribers on change", () => {
    let ticks = 0;
    const unsub = subscribeAudioOutputDeviceId(() => {
      ticks += 1;
    });
    setAudioOutputDeviceId("a");
    setAudioOutputDeviceId("b");
    unsub();
    setAudioOutputDeviceId("c");
    expect(ticks).toBe(2);
  });
});

describe("audioOutputSelectionSupported", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("is false when HTMLMediaElement is missing", () => {
    expect(audioOutputSelectionSupported()).toBe(false);
  });

  it("is false when setSinkId is missing (WebKitGTK)", () => {
    vi.stubGlobal("HTMLMediaElement", class {});
    expect(audioOutputSelectionSupported()).toBe(false);
  });

  it("is true when setSinkId exists", () => {
    vi.stubGlobal("HTMLMediaElement", class { setSinkId() {} });
    expect(audioOutputSelectionSupported()).toBe(true);
  });
});

describe("device listing without setSinkId", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("never touches mediaDevices, so WebKitGTK shows no camera portal prompt", async () => {
    const enumerateDevices = vi.fn(async () => []);
    const getUserMedia = vi.fn();
    const addEventListener = vi.fn();
    vi.stubGlobal("HTMLMediaElement", class {});
    vi.stubGlobal("navigator", { mediaDevices: { enumerateDevices, getUserMedia, addEventListener } });
    expect(await listAudioOutputDevices({ unlock: true })).toEqual([]);
    subscribeAudioOutputDeviceChange(() => {})();
    expect(enumerateDevices).not.toHaveBeenCalled();
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(addEventListener).not.toHaveBeenCalled();
  });
});
