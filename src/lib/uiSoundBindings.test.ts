import assert from 'node:assert/strict';
import {
  UI_SFX_PITCH_MAX,
  UI_SFX_PITCH_MIN,
  sampleUiPitchMultiplier,
  soundEngine,
} from '../game/audio';
import { classifyUiSfxKindFromMetadata } from './uiSoundBindings';

// 1. Pitch randomization strictly stays within [0.95x, 1.05x]
{
  assert.equal(UI_SFX_PITCH_MIN, 0.95);
  assert.equal(UI_SFX_PITCH_MAX, 1.05);
  assert.equal(Math.abs(sampleUiPitchMultiplier(0) - 0.95) < 1e-9, true);
  assert.equal(Math.abs(sampleUiPitchMultiplier(0.5) - 1.0) < 1e-9, true);
  assert.equal(Math.abs(sampleUiPitchMultiplier(1) - 1.05) < 1e-9, true);
  assert.equal(Math.abs(sampleUiPitchMultiplier(-0.5) - 0.95) < 1e-9, true);
  assert.equal(Math.abs(sampleUiPitchMultiplier(2.0) - 1.05) < 1e-9, true);
  for (let i = 0; i < 64; i++) {
    const p = sampleUiPitchMultiplier();
    assert.equal(p >= 0.95 && p <= 1.05, true);
  }
}

// 2. Semantic button intent classification
{
  // Landing CTA & navigation buttons -> soft organic click
  assert.equal(classifyUiSfxKindFromMetadata({ hasPrimaryNavAttr: true, textContent: 'PLAY NOW' }), 'click');
  assert.equal(classifyUiSfxKindFromMetadata({ hasPrimaryNavAttr: true, textContent: 'LOG IN' }), 'click');
  assert.equal(classifyUiSfxKindFromMetadata({ hasPrimaryNavAttr: true, textContent: 'ROADMAP' }), 'click');
  assert.equal(classifyUiSfxKindFromMetadata({ hasPrimaryNavAttr: true, textContent: 'TRAILER' }), 'click');
  assert.equal(classifyUiSfxKindFromMetadata({ hasPrimaryNavAttr: true, textContent: "WHAT'S INSIDE" }), 'click');
  assert.equal(classifyUiSfxKindFromMetadata({ hasPrimaryNavAttr: true, textContent: 'COMMUNITY' }), 'click');

  // Confirm / Positive actions -> two-tone ascending chime
  assert.equal(classifyUiSfxKindFromMetadata({ textContent: 'Confirm Purchase' }), 'confirm');
  assert.equal(classifyUiSfxKindFromMetadata({ textContent: 'Save Changes' }), 'confirm');
  assert.equal(classifyUiSfxKindFromMetadata({ textContent: 'Buy Now' }), 'confirm');
  assert.equal(classifyUiSfxKindFromMetadata({ textContent: 'Equip Outfit' }), 'confirm');
  assert.equal(classifyUiSfxKindFromMetadata({ textContent: 'Claim Reward' }), 'confirm');
  assert.equal(classifyUiSfxKindFromMetadata({ ariaLabel: 'Send message' }), 'confirm');

  // Cancel / Close / Negative actions -> soft descending tone / low thud
  assert.equal(classifyUiSfxKindFromMetadata({ ariaLabel: 'Close modal' }), 'cancel');
  assert.equal(classifyUiSfxKindFromMetadata({ textContent: 'Cancel' }), 'cancel');
  assert.equal(classifyUiSfxKindFromMetadata({ textContent: 'Back' }), 'cancel');
  assert.equal(classifyUiSfxKindFromMetadata({ textContent: 'Skip' }), 'cancel');
  assert.equal(classifyUiSfxKindFromMetadata({ textContent: '×' }), 'cancel');
  assert.equal(classifyUiSfxKindFromMetadata({ textContent: 'Batal' }), 'cancel');

  // Explicit overrides & mute toggle opt-out
  assert.equal(classifyUiSfxKindFromMetadata({ explicitSfx: 'confirm', textContent: 'Next' }), 'confirm');
  assert.equal(classifyUiSfxKindFromMetadata({ explicitSfx: 'cancel', textContent: 'Next' }), 'cancel');
  assert.equal(classifyUiSfxKindFromMetadata({ explicitSfx: 'error', textContent: 'Retry' }), 'error');
  assert.equal(classifyUiSfxKindFromMetadata({ explicitSfx: 'none', textContent: 'Confirm' }), 'none');
  assert.equal(classifyUiSfxKindFromMetadata({ hasAudioMuteAttr: true, ariaLabel: 'Mute Sound' }), 'none');
}

// 3. Web Audio synthesis check: unlock on gesture, hover 15-20% of click, lowpass filter, mute & sfxVolume
{
  const g = globalThis as unknown as { window?: Record<string, unknown> };
  const prevWindow = g.window;

  const createdOscs: Array<{ type: string; freqs: number[]; stopAt: number; peakGain: number }> = [];
  const createdFilters: Array<{ type: string; freq: number }> = [];
  let resumeCalls = 0;

  class MockUiAudioContext {
    public state: 'suspended' | 'running' = 'suspended';
    public currentTime = 1.0;
    public sampleRate = 44100;
    public destination = { connect: () => {} };

    public resume() {
      resumeCalls += 1;
      this.state = 'running';
      return Promise.resolve();
    }

    public createGain() {
      const peakRef = { val: 0 };
      const node = {
        peakRef,
        gain: {
          value: 0,
          setValueAtTime: () => {},
          linearRampToValueAtTime: (v: number) => {
            if (v > peakRef.val) peakRef.val = v;
          },
          exponentialRampToValueAtTime: () => {},
          setTargetAtTime: () => {},
        },
        connect: () => {},
        disconnect: () => {},
      };
      return node;
    }

    public createBiquadFilter() {
      const rec = { type: 'lowpass', freq: 0 };
      createdFilters.push(rec);
      return {
        get type() {
          return rec.type;
        },
        set type(v: string) {
          rec.type = v;
        },
        frequency: {
          value: 0,
          setValueAtTime: (v: number) => {
            rec.freq = v;
          },
          exponentialRampToValueAtTime: () => {},
        },
        Q: { value: 0, setValueAtTime: () => {} },
        gain: { value: 0, setValueAtTime: () => {} },
        connect: () => {},
        disconnect: () => {},
      };
    }

    public createDynamicsCompressor() {
      const p = () => ({ value: 0, setValueAtTime: () => {} });
      return {
        threshold: p(),
        knee: p(),
        ratio: p(),
        attack: p(),
        release: p(),
        connect: () => {},
      };
    }

    public createOscillator() {
      const rec = { type: 'sine', freqs: [] as number[], stopAt: 0, peakGain: 0 };
      createdOscs.push(rec);
      return {
        get type() {
          return rec.type;
        },
        set type(v: string) {
          rec.type = v;
        },
        frequency: {
          value: 0,
          setValueAtTime: (v: number) => {
            rec.freqs.push(v);
          },
          exponentialRampToValueAtTime: (v: number) => {
            rec.freqs.push(v);
          },
        },
        connect: (target: { peakRef?: { val: number } }) => {
          if (target?.peakRef) {
            Object.defineProperty(rec, 'peakGain', {
              get: () => target.peakRef!.val,
              enumerable: true,
            });
          }
        },
        start: () => {},
        stop: (when: number) => {
          rec.stopAt = when;
        },
      };
    }

    public createBufferSource() {
      return {
        buffer: null as unknown,
        connect: () => {},
        start: () => {},
        stop: () => {},
      };
    }

    public createBuffer(_ch: number, len: number, sr: number) {
      const arr = new Float32Array(len);
      return { duration: len / sr, getChannelData: () => arr };
    }
  }

  try {
    g.window = {
      AudioContext: MockUiAudioContext,
      addEventListener: () => {},
      removeEventListener: () => {},
    };
    soundEngine.muted = false;
    soundEngine.setMasterVolume(1);
    soundEngine.setSfxVolume(1);

    // First click unlocks suspended AudioContext immediately and plays soft low-passed pop
    soundEngine.playUiClick();
    assert.equal(resumeCalls >= 1, true);
    assert.equal(soundEngine.wasUiActionPlayedRecently(100), true);

    const clickOscs = createdOscs.slice();
    assert.equal(clickOscs.length >= 1, true);
    const clickDurMs = (clickOscs[0].stopAt - 1.0) * 1000;
    assert.equal(clickDurMs >= 30 && clickDurMs <= 100, true, `Click duration ${clickDurMs}ms outside 30-100ms`);
    assert.equal(clickOscs.every((o) => o.type === 'sine'), true);
    // Click now uses the feathery upward organic tick (620Hz * pitch -> +14%)
    assert.equal(clickOscs[0].freqs[1] > clickOscs[0].freqs[0], true);

    // Hover is intentionally silent (produces zero oscillators)
    const beforeHover = createdOscs.length;
    soundEngine.playUiHover();
    assert.equal(createdOscs.length, beforeHover);

    // Confirm plays ascending two-tone chime (plus subtle shimmer)
    const beforeConfirm = createdOscs.length;
    soundEngine.playUiConfirm();
    const confirmOscs = createdOscs.slice(beforeConfirm);
    assert.equal(confirmOscs.length >= 2, true);
    assert.equal(confirmOscs[1].freqs[0] > confirmOscs[0].freqs[0], true);

    // Cancel plays descending tone + soft low thud
    const beforeCancel = createdOscs.length;
    soundEngine.playUiCancel();
    const cancelOscs = createdOscs.slice(beforeCancel);
    assert.equal(cancelOscs.length >= 2, true);
    assert.equal(cancelOscs[0].freqs[1] < cancelOscs[0].freqs[0], true);
    assert.equal(cancelOscs[1].freqs[0] < 180, true);

    // Error plays soft muted double drop
    const beforeError = createdOscs.length;
    soundEngine.playUiError();
    const errorOscs = createdOscs.slice(beforeError);
    assert.equal(errorOscs.length >= 2, true);

    // Muting blocks all UI SFX
    soundEngine.muted = true;
    const beforeMuted = createdOscs.length;
    soundEngine.playUiClick();
    soundEngine.playUiHover();
    soundEngine.playUiConfirm();
    soundEngine.playUiCancel();
    assert.equal(createdOscs.length, beforeMuted);

    // Warm low-pass filters were created for organic timbre
    assert.equal(createdFilters.some((f) => f.type === 'lowpass' && f.freq <= 1550), true);
  } finally {
    soundEngine.muted = false;
    soundEngine.setMasterVolume(1);
    soundEngine.setSfxVolume(1);
    if (prevWindow === undefined) {
      delete g.window;
    } else {
      g.window = prevWindow;
    }
  }
}

console.log('uiSoundBindings tests passed');
