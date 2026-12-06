'use client';

// Tactical Esports Sound Engine for Operator Web powered by:
// - Click: /sfx/Sao_Menu_SFX_Click.mp3 (monophonic voice steal + auto-trimmed leading silence)
// - Hover: /sfx/Sao_Menu_SFX_Hover.mp3 (auto-trimmed leading silence so playback starts right at the waveform peak, with crisp 78ms duration & 1.22x playbackRate)

const CLICK_SFX_URL = '/sfx/Sao_Menu_SFX_Click.mp3';
const HOVER_SFX_URL = '/sfx/Sao_Menu_SFX_Hover.mp3';

const HOVER_ACTIVE_DURATION_SEC = 0.078;
const HOVER_FADEOUT_START_SEC = 0.042;
const HOVER_PLAYBACK_RATE = 1.22;

const INTERACTIVE_SELECTOR = [
  'button',
  'a',
  '[role="button"]',
  '[role="tab"]',
  '[data-hover-sfx]',
  'input[type="radio"]',
  'input[type="checkbox"]',
  'select',
  '.bracket-match-node',
  '.v-bank-item',
  '.op-avatar-emblem',
  '.nav-item',
  '.status-badge',
  'tr',
].join(', ');

let soundEnabled = true;
let audioCtx: AudioContext | null = null;
let clickBuffer: AudioBuffer | null = null;
let clickStartOffsetSec = 0;
let hoverBuffer: AudioBuffer | null = null;
let hoverStartOffsetSec = 0;
let isFetchingClick = false;
let isFetchingHover = false;
let globalListenersAttached = false;
let lastHoveredEl: Element | null = null;

// Active voice tracking to prevent overlapping when clicking or hovering rapidly
let activeClickSource: AudioBufferSourceNode | null = null;
let activeClickGain: GainNode | null = null;
let activeClickEl: HTMLAudioElement | null = null;

let activeHoverSource: AudioBufferSourceNode | null = null;
let activeHoverGain: GainNode | null = null;
let activeHoverEl: HTMLAudioElement | null = null;
let hoverStopTimer: ReturnType<typeof setTimeout> | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctx) {
      audioCtx = new Ctx();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function detectAudioStartOffsetSec(buffer: AudioBuffer, threshold = 0.015): number {
  const channelData = buffer.getChannelData(0);
  const len = channelData.length;
  for (let i = 0; i < len; i++) {
    if (Math.abs(channelData[i]) >= threshold) {
      return Math.max(0, (i - 32) / buffer.sampleRate);
    }
  }
  return 0;
}

function stopActiveHoverVoice(): void {
  if (hoverStopTimer) {
    clearTimeout(hoverStopTimer);
    hoverStopTimer = null;
  }
  if (activeHoverSource) {
    try {
      const ctx = audioCtx;
      if (ctx && activeHoverGain) {
        activeHoverGain.gain.cancelScheduledValues(ctx.currentTime);
        activeHoverGain.gain.setValueAtTime(0.0001, ctx.currentTime);
      }
      activeHoverSource.stop();
      activeHoverSource.disconnect();
    } catch {}
    activeHoverSource = null;
    activeHoverGain = null;
  }
  if (activeHoverEl) {
    try {
      activeHoverEl.pause();
      activeHoverEl.currentTime = 0;
    } catch {}
  }
}

function stopActiveClickVoice(): void {
  if (activeClickSource) {
    try {
      const ctx = audioCtx;
      if (ctx && activeClickGain) {
        activeClickGain.gain.cancelScheduledValues(ctx.currentTime);
        activeClickGain.gain.setValueAtTime(0.0001, ctx.currentTime);
      }
      activeClickSource.stop();
      activeClickSource.disconnect();
    } catch {}
    activeClickSource = null;
    activeClickGain = null;
  }
  if (activeClickEl) {
    try {
      activeClickEl.pause();
      activeClickEl.currentTime = 0;
    } catch {}
  }
}

async function ensureClickBufferLoaded(): Promise<AudioBuffer | null> {
  if (typeof window === 'undefined') return null;
  if (clickBuffer) return clickBuffer;
  const ctx = getAudioContext();
  if (!ctx || isFetchingClick) return clickBuffer;

  try {
    isFetchingClick = true;
    const res = await fetch(CLICK_SFX_URL);
    if (res.ok) {
      const arr = await res.arrayBuffer();
      clickBuffer = await ctx.decodeAudioData(arr);
      clickStartOffsetSec = detectAudioStartOffsetSec(clickBuffer, 0.015);
    }
  } catch {
    // Ignore decode error
  } finally {
    isFetchingClick = false;
  }
  return clickBuffer;
}

async function ensureHoverBufferLoaded(): Promise<AudioBuffer | null> {
  if (typeof window === 'undefined') return null;
  if (hoverBuffer) return hoverBuffer;
  const ctx = getAudioContext();
  if (!ctx || isFetchingHover) return hoverBuffer;

  try {
    isFetchingHover = true;
    const res = await fetch(HOVER_SFX_URL);
    if (res.ok) {
      const arr = await res.arrayBuffer();
      hoverBuffer = await ctx.decodeAudioData(arr);
      hoverStartOffsetSec = detectAudioStartOffsetSec(hoverBuffer, 0.015);
    }
  } catch {
    // Ignore decode error
  } finally {
    isFetchingHover = false;
  }
  return hoverBuffer;
}

let lastClickAt = 0;
let lastHoverAt = 0;

export function playSaoClick(): void {
  if (!soundEnabled || typeof window === 'undefined') return;
  const nowMs = Date.now();
  if (nowMs - lastClickAt < 75) return;
  lastClickAt = nowMs;

  try {
    stopActiveHoverVoice();
    stopActiveClickVoice();

    const ctx = getAudioContext();
    if (ctx && clickBuffer) {
      const now = ctx.currentTime;
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      source.buffer = clickBuffer;
      gain.gain.setValueAtTime(0.46, now);
      source.connect(gain);
      gain.connect(ctx.destination);

      activeClickSource = source;
      activeClickGain = gain;
      source.onended = () => {
        if (activeClickSource === source) {
          activeClickSource = null;
          activeClickGain = null;
        }
      };

      source.start(now, clickStartOffsetSec);
      return;
    }

    ensureClickBufferLoaded();
    ensureHoverBufferLoaded();
    if (!activeClickEl) {
      activeClickEl = new Audio(CLICK_SFX_URL);
    }
    activeClickEl.currentTime = 0;
    activeClickEl.volume = 0.46;
    activeClickEl.play().catch(() => {});
  } catch {}
}

export function playSaoHover(): void {
  if (!soundEnabled || typeof window === 'undefined') return;
  const nowMs = Date.now();
  if (nowMs - lastClickAt < 85) return;
  if (nowMs - lastHoverAt < 25) return;
  lastHoverAt = nowMs;

  try {
    stopActiveHoverVoice();

    const ctx = getAudioContext();
    if (ctx && hoverBuffer) {
      const now = ctx.currentTime;
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      source.buffer = hoverBuffer;
      source.playbackRate.setValueAtTime(HOVER_PLAYBACK_RATE, now);

      gain.gain.setValueAtTime(0.42, now);
      gain.gain.setValueAtTime(0.42, now + HOVER_FADEOUT_START_SEC);
      gain.gain.exponentialRampToValueAtTime(0.001, now + HOVER_ACTIVE_DURATION_SEC);

      source.connect(gain);
      gain.connect(ctx.destination);

      activeHoverSource = source;
      activeHoverGain = gain;
      source.onended = () => {
        if (activeHoverSource === source) {
          activeHoverSource = null;
          activeHoverGain = null;
        }
      };

      source.start(now, hoverStartOffsetSec, HOVER_ACTIVE_DURATION_SEC * HOVER_PLAYBACK_RATE);
      return;
    }

    ensureHoverBufferLoaded();
    if (!activeHoverEl) {
      activeHoverEl = new Audio(HOVER_SFX_URL);
    }
    activeHoverEl.currentTime = 0;
    activeHoverEl.playbackRate = HOVER_PLAYBACK_RATE;
    activeHoverEl.volume = 0.38;
    activeHoverEl.play().catch(() => {});
    hoverStopTimer = setTimeout(() => {
      stopActiveHoverVoice();
    }, 135);
  } catch {}
}

export function attachOperatorGlobalSaoClickSfx(): void {
  if (typeof window === 'undefined' || globalListenersAttached) return;
  globalListenersAttached = true;

  ensureClickBufferLoaded();
  ensureHoverBufferLoaded();

  window.addEventListener(
    'pointerdown',
    (e) => {
      ensureClickBufferLoaded();
      ensureHoverBufferLoaded();
      if (!soundEnabled) return;
      const target = e.target as Element | null;
      if (!target || typeof target.closest !== 'function') return;
      const clickable = target.closest(INTERACTIVE_SELECTOR);
      if (clickable) {
        playSaoClick();
      }
    },
    { capture: true, passive: true }
  );

  window.addEventListener(
    'pointerover',
    (e) => {
      ensureHoverBufferLoaded();
      if (!soundEnabled) return;
      const target = e.target as Element | null;
      if (!target || typeof target.closest !== 'function') return;
      const hoverable = target.closest(INTERACTIVE_SELECTOR);
      if (hoverable && hoverable !== lastHoveredEl) {
        lastHoveredEl = hoverable;
        playSaoHover();
      } else if (!hoverable) {
        lastHoveredEl = null;
      }
    },
    { capture: true, passive: true }
  );
}
