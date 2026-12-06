'use client';

import {
  getAdminPreferences,
  updateAdminPreferences,
} from './admin-settings-store';

// Tactical Esports Sound Engine powered by:
// - Click: /sfx/Sao_Menu_SFX_Click.mp3 (monophonic voice steal + auto-trimmed leading silence)
// - Hover: /sfx/Sao_Menu_SFX_Hover.mp3 (auto-trimmed leading silence so playback starts right at the waveform peak, with crisp 75ms duration & faster 1.25x playbackRate)

const CLICK_SFX_URL = '/sfx/Sao_Menu_SFX_Click.mp3';
const HOVER_SFX_URL = '/sfx/Sao_Menu_SFX_Hover.mp3';

// After stripping leading silence, play 78ms of the actual sound wave at 1.22x speed so it is always audible and ultra-snappy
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
  'summary',
  '.sub-tab-btn',
  '.hud-pill-btn',
  '.nav-item',
  '.shared-bar-row',
  '.shared-v-col',
  '.bento-metric-box',
  '.bento-metric-pill',
  '.bento-donut-row',
  '.radar-score-item',
  '.heatmap-cell',
  '.bento-mini-pillar-wrap',
  '.c-legend-row',
  '.funnel-mini-row',
  '.d-spec-row',
  '.bento-inline-row',
  '.bento-tier-badge',
  '.bento-interaction-pill',
  '.status-badge',
  '.status-tag',
  '.metric-box',
  '.kpi-card',
  '.rule-card',
  '.case-card-item',
  '.instance-card-item',
  '.plan-card-item',
  '.ledger-row',
  'tr',
  '.bento-card',
  '.bento-chart-card',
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
const listeners = new Set<(enabled: boolean) => void>();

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

/**
 * Finds the exact timestamp (in seconds) where actual audio waveform begins,
 * skipping any leading MP3 encoder silence/padding so short slices are never silent.
 */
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
    // Fallback to HTMLAudioElement if decode fails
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
    // Fallback to HTMLAudioElement if decode fails
  } finally {
    isFetchingHover = false;
  }
  return hoverBuffer;
}

let lastClickAt = 0;
let lastHoverAt = 0;

/**
 * Plays /sfx/Sao_Menu_SFX_Click.mp3 with strict monophonic voice replacement
 */
export function playClickPulse(): void {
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

/**
 * Plays /sfx/Sao_Menu_SFX_Hover.mp3 starting immediately from its first audible sample
 * (`hoverStartOffsetSec`), sped up 1.22x and faded out at 78ms so it is always crisp & audible
 */
export function playHoverTick(): void {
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

      // Start right at the first non-silent sample!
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

/**
 * Automatically attaches global click and fine-grained hover SFX to buttons, tabs,
 * outer cards, AND inner chart data points/bars/metric boxes.
 */
export function attachGlobalSaoClickSfx(): void {
  if (typeof window === 'undefined' || globalListenersAttached) return;
  globalListenersAttached = true;

  // Preload both buffers right away
  ensureClickBufferLoaded();
  ensureHoverBufferLoaded();

  // Global Click listener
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
        playClickPulse();
      }
    },
    { capture: true, passive: true }
  );

  // Global Hover listener (triggers whenever pointer enters a distinct inner or outer interactive target)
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
        playHoverTick();
      } else if (!hoverable) {
        lastHoveredEl = null;
      }
    },
    { capture: true, passive: true }
  );
}

// Auto-initialize in browser environment
if (typeof window !== 'undefined') {
  attachGlobalSaoClickSfx();
}

export function isTacticalSoundEnabled(): boolean {
  return soundEnabled;
}

export function setTacticalSoundEnabled(next: boolean): void {
  soundEnabled = next;
  updateAdminPreferences({ soundEnabled: next });
  if (!soundEnabled) {
    stopActiveHoverVoice();
    stopActiveClickVoice();
    if (bgmAudioEl) {
      bgmAudioEl.pause();
    }
  } else if (bgmEnabled) {
    loadAndPlayCurrentBgmTrack();
  }
  listeners.forEach((cb) => cb(soundEnabled));
  notifyBgmListeners();
  if (soundEnabled) {
    playClickPulse();
  }
}

export function subscribeTacticalSound(cb: (enabled: boolean) => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

/**
 * Holographic telemetry expand/collapse sound when clicking a chart card
 */
export function playExpandTelemetry(_expanding = true): void {
  playClickPulse();
}

/**
 * Approval action sound
 */
export function playApprovalChime(): void {
  playClickPulse();
}

// ============================================================================
// BACKGROUND MUSIC (BGM) PLAYLIST ENGINE (/sfx/background_music/*)
// - Automatically loads all audio files from /api/bgm-playlist (fallback: Lightning_Moment.mp3)
// - Plays sequentially: Track 1 -> Track 2 -> ... -> Last Track -> loops back to Track 1
// - Auto-ducks volume while AI Assistant voice lines are speaking so voice stays crystal clear
// ============================================================================

export interface BgmTrack {
  id: string;
  title: string;
  fileName: string;
  url: string;
}

export interface BgmState {
  enabled: boolean;
  isPlaying: boolean;
  volume: number;
  autoDuckingEnabled: boolean;
  currentIndex: number;
  tracks: BgmTrack[];
  currentTrack: BgmTrack | null;
}

const DEFAULT_BGM_PLAYLIST: BgmTrack[] = [
  {
    id: 'bgm-0',
    title: 'Lightning Moment',
    fileName: 'Lightning_Moment.mp3',
    url: '/sfx/background_music/Lightning_Moment.mp3',
  },
];

let bgmBaseVolume = 0.24;
const BGM_DUCKED_VOLUME = 0.08;

let bgmEnabled = true;
let bgmAutoDuckingEnabled = true;
let bgmIsPlaying = false;
let bgmVoiceDucking = false;
let bgmCurrentIndex = 0;
let bgmPlaylist: BgmTrack[] = [...DEFAULT_BGM_PLAYLIST];
let bgmAudioEl: HTMLAudioElement | null = null;
let bgmInitialized = false;
const bgmListeners = new Set<(state: BgmState) => void>();

function getBgmStateSnapshot(): BgmState {
  return {
    enabled: bgmEnabled,
    isPlaying: bgmIsPlaying,
    volume: bgmBaseVolume,
    autoDuckingEnabled: bgmAutoDuckingEnabled,
    currentIndex: bgmCurrentIndex,
    tracks: bgmPlaylist,
    currentTrack: bgmPlaylist[bgmCurrentIndex] || bgmPlaylist[0] || null,
  };
}

function notifyBgmListeners(): void {
  const snapshot = getBgmStateSnapshot();
  bgmListeners.forEach((cb) => cb(snapshot));
}

function getEffectiveBgmVolume(): number {
  if (!soundEnabled || !bgmEnabled) return 0;
  if (bgmVoiceDucking && bgmAutoDuckingEnabled) {
    return Math.min(bgmBaseVolume, BGM_DUCKED_VOLUME);
  }
  return bgmBaseVolume;
}

function ensureBgmAudioElement(): HTMLAudioElement | null {
  if (typeof window === 'undefined') return null;
  if (!bgmAudioEl) {
    bgmAudioEl = new Audio();
    bgmAudioEl.preload = 'auto';
    bgmAudioEl.volume = getEffectiveBgmVolume();

    // When a track finishes, automatically jump to the next track; after the last track, wrap around to track 0!
    bgmAudioEl.addEventListener('ended', () => {
      if (bgmPlaylist.length === 0) return;
      bgmCurrentIndex = (bgmCurrentIndex + 1) % bgmPlaylist.length;
      loadAndPlayCurrentBgmTrack();
    });

    bgmAudioEl.addEventListener('play', () => {
      bgmIsPlaying = true;
      notifyBgmListeners();
    });

    bgmAudioEl.addEventListener('pause', () => {
      bgmIsPlaying = false;
      notifyBgmListeners();
    });

    bgmAudioEl.addEventListener('error', () => {
      // If a track fails to load and there are multiple tracks, advance to next
      if (bgmPlaylist.length > 1) {
        bgmCurrentIndex = (bgmCurrentIndex + 1) % bgmPlaylist.length;
        loadAndPlayCurrentBgmTrack();
      }
    });
  }
  return bgmAudioEl;
}

function loadAndPlayCurrentBgmTrack(): void {
  if (typeof window === 'undefined') return;
  const el = ensureBgmAudioElement();
  if (!el || bgmPlaylist.length === 0) return;

  const track = bgmPlaylist[bgmCurrentIndex] || bgmPlaylist[0];
  if (!track) return;

  if (!el.src.endsWith(track.url)) {
    el.src = track.url;
  }
  el.volume = getEffectiveBgmVolume();

  if (soundEnabled && bgmEnabled) {
    el.play().catch(() => {
      bgmIsPlaying = false;
      notifyBgmListeners();
    });
  }
  notifyBgmListeners();
}

export async function refreshBgmPlaylist(): Promise<BgmTrack[]> {
  if (typeof window === 'undefined') return bgmPlaylist;
  try {
    const res = await fetch('/api/bgm-playlist');
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data?.tracks) && data.tracks.length > 0) {
        bgmPlaylist = data.tracks;
        if (bgmCurrentIndex >= bgmPlaylist.length) {
          bgmCurrentIndex = 0;
        }
        notifyBgmListeners();
      }
    }
  } catch {
    // Preserve fallback playlist
  }
  return bgmPlaylist;
}

export function initBgmAutoplay(): void {
  if (typeof window === 'undefined' || bgmInitialized) return;
  bgmInitialized = true;

  // Hydrate persisted audio preferences from localStorage
  const saved = getAdminPreferences();
  soundEnabled = saved.soundEnabled;
  bgmEnabled = saved.bgmEnabled;
  bgmBaseVolume = saved.bgmVolume;
  bgmAutoDuckingEnabled = saved.bgmAutoDuckingEnabled;
  listeners.forEach((cb) => cb(soundEnabled));
  notifyBgmListeners();

  refreshBgmPlaylist().then(() => {
    loadAndPlayCurrentBgmTrack();
  });

  // Ensure BGM starts on first pointer or keyboard interaction if browser blocked initial autoplay
  const resumeOnFirstInteraction = () => {
    if (soundEnabled && bgmEnabled && bgmAudioEl && bgmAudioEl.paused) {
      bgmAudioEl.volume = getEffectiveBgmVolume();
      bgmAudioEl.play().catch(() => {});
    }
  };

  window.addEventListener('pointerdown', resumeOnFirstInteraction, { capture: true, passive: true });
  window.addEventListener('keydown', resumeOnFirstInteraction, { capture: true, passive: true });
}

if (typeof window !== 'undefined') {
  initBgmAutoplay();
}

export function setBgmEnabled(next: boolean): void {
  bgmEnabled = next;
  updateAdminPreferences({ bgmEnabled: next });
  const el = ensureBgmAudioElement();
  if (el) {
    if (bgmEnabled && soundEnabled) {
      loadAndPlayCurrentBgmTrack();
    } else {
      el.pause();
    }
  }
  notifyBgmListeners();
}

export function toggleBgmPlayback(): void {
  setBgmEnabled(!bgmEnabled);
}

export function playNextBgmTrack(): void {
  if (bgmPlaylist.length === 0) return;
  bgmCurrentIndex = (bgmCurrentIndex + 1) % bgmPlaylist.length;
  bgmEnabled = true;
  loadAndPlayCurrentBgmTrack();
}

export function playPrevBgmTrack(): void {
  if (bgmPlaylist.length === 0) return;
  bgmCurrentIndex = (bgmCurrentIndex - 1 + bgmPlaylist.length) % bgmPlaylist.length;
  bgmEnabled = true;
  loadAndPlayCurrentBgmTrack();
}

export function playBgmTrackByIndex(index: number): void {
  if (bgmPlaylist.length === 0) return;
  bgmCurrentIndex = Math.max(0, Math.min(bgmPlaylist.length - 1, index));
  bgmEnabled = true;
  loadAndPlayCurrentBgmTrack();
}

export function setBgmVolume(vol: number): void {
  bgmBaseVolume = Math.max(0, Math.min(1, vol));
  updateAdminPreferences({ bgmVolume: bgmBaseVolume });
  if (bgmAudioEl) {
    bgmAudioEl.volume = getEffectiveBgmVolume();
  }
  notifyBgmListeners();
}

export function setBgmAutoDuckingEnabled(enabled: boolean): void {
  bgmAutoDuckingEnabled = enabled;
  updateAdminPreferences({ bgmAutoDuckingEnabled: enabled });
  if (bgmAudioEl) {
    bgmAudioEl.volume = getEffectiveBgmVolume();
  }
  notifyBgmListeners();
}

/**
 * Temporarily ducks BGM volume while AI Personal Assistant voice lines (1.mp3..8.mp3) are speaking
 */
export function setBgmVoiceDucking(ducking: boolean): void {
  bgmVoiceDucking = ducking;
  if (bgmAudioEl) {
    bgmAudioEl.volume = getEffectiveBgmVolume();
  }
}

export function getBgmState(): BgmState {
  return getBgmStateSnapshot();
}

export function subscribeBgmState(cb: (state: BgmState) => void): () => void {
  bgmListeners.add(cb);
  cb(getBgmStateSnapshot());
  return () => {
    bgmListeners.delete(cb);
  };
}

/**
 * Plays a crisp, non-intrusive dual-tone tactical alert siren for L2 Disputes or Anti-Tamper anomalies.
 * Strictly honors soundEnabled + persisted l2DisputeSiren / antiTamperAlert preferences.
 */
export function playUrgentAlertSiren(kind: 'L2_DISPUTE' | 'ANTI_TAMPER'): void {
  if (!soundEnabled || typeof window === 'undefined') return;
  const prefs = getAdminPreferences();
  if (kind === 'L2_DISPUTE' && !prefs.l2DisputeSiren) return;
  if (kind === 'ANTI_TAMPER' && !prefs.antiTamperAlert) return;

  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = kind === 'ANTI_TAMPER' ? [880, 622.25, 880] : [659.25, 783.99];
    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === 'ANTI_TAMPER' ? 'triangle' : 'sine';
      const start = now + idx * 0.12;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.06, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.11);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.12);
    });
  } catch {}
}

/**
 * Ethereal crystalline resonance chord for Phase 01 Raphael Hexagonal AI Core awakening.
 */
export function playRaphaelHexChime(): void {
  if (!soundEnabled || typeof window === 'undefined') return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [587.33, 880, 1174.66, 1760]; // D5-A5-D6-A6 crystalline triad
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      const t0 = now + i * 0.055;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.042 / (1 + i * 0.25), t0 + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.65);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.68);
    });
  } catch {}
}

/**
 * Rapid staggered metallic chain-whip & hex-clamp lock clanks for Phase 06 Beat 1 (8 chains shooting in).
 */
export function playChainBindSfx(): void {
  if (!soundEnabled || typeof window === 'undefined') return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.06, 0.12, 0.19, 0.27, 0.35].forEach((offset, idx) => {
      const t0 = now + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(760 + idx * 115, t0);
      osc.frequency.exponentialRampToValueAtTime(240 + idx * 25, t0 + 0.09);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.055, t0 + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.1);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.11);
    });
  } catch {}
}

/**
 * Staggered metallic chain snap + crystalline shatter + deep hex shockwave release for Phase 06 Privilege Unlock.
 */
export function playChainShatterSfx(): void {
  if (!soundEnabled || typeof window === 'undefined') return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Three staggered high-metallic chain snap pings
    [0, 0.11, 0.22].forEach((offset, idx) => {
      const t0 = now + offset;
      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc2.type = 'sawtooth';
      osc.frequency.setValueAtTime(1480 + idx * 240, t0);
      osc.frequency.exponentialRampToValueAtTime(520, t0 + 0.14);
      osc2.frequency.setValueAtTime(2960 + idx * 320, t0);
      osc2.frequency.exponentialRampToValueAtTime(880, t0 + 0.11);

      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.07, t0 + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);

      osc.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc2.start(t0);
      osc.stop(t0 + 0.17);
      osc2.stop(t0 + 0.17);
    });

    // 2. Deep sub-bass hexagonal seal release boom
    const boomT = now + 0.24;
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(150, boomT);
    sub.frequency.exponentialRampToValueAtTime(42, boomT + 0.45);
    subGain.gain.setValueAtTime(0.0001, boomT);
    subGain.gain.linearRampToValueAtTime(0.11, boomT + 0.02);
    subGain.gain.exponentialRampToValueAtTime(0.0001, boomT + 0.48);
    sub.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(boomT);
    sub.stop(boomT + 0.5);
  } catch {}
}

/**
 * Resonant energy-lock chime + sweeping iris-reveal harmonic whoosh when AI Core docks into the Topbar TVP Logo.
 */
export function playCoreDockImpactSfx(): void {
  if (!soundEnabled || typeof window === 'undefined') return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Crisp golden crystal lock chord (A5 -> E6 -> A6)
    [880, 1318.5, 1760].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 1 ? 'triangle' : 'sine';
      const t0 = now + idx * 0.035;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.065 / (1 + idx * 0.25), t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.58);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.6);
    });

    // 2. Smooth low-to-mid energy iris sweep
    const sweep = ctx.createOscillator();
    const sweepGain = ctx.createGain();
    sweep.type = 'sine';
    sweep.frequency.setValueAtTime(110, now);
    sweep.frequency.exponentialRampToValueAtTime(340, now + 0.42);
    sweepGain.gain.setValueAtTime(0.0001, now);
    sweepGain.gain.linearRampToValueAtTime(0.07, now + 0.04);
    sweepGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
    sweep.connect(sweepGain);
    sweepGain.connect(ctx.destination);
    sweep.start(now);
    sweep.stop(now + 0.58);
  } catch {}
}



