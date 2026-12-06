'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  loginAdminWithCredentials,
  getAdminSession,
  getAdminToken,
  setAdminToken,
  isDevBypassAllowed,
  type AdminMfaScope,
  type AdminClearanceRole,
} from '../../lib/api-client';
import {
  isTacticalSoundEnabled,
  setTacticalSoundEnabled,
  playClickPulse,
  playHoverTick,
  playRaphaelHexChime,
  playChainBindSfx,
  playChainShatterSfx,
  playCoreDockImpactSfx,
  setBgmVoiceDucking,
} from '../../lib/tactical-sfx';
import { CosmicSpaceBackdrop } from './CosmicSpaceBackdrop';

function buildHexPoints(cx: number, cy: number, r: number, rotateOffsetDeg = -90): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i += 1) {
    const rad = ((rotateOffsetDeg + i * 60) * Math.PI) / 180;
    pts.push(`${(cx + r * Math.cos(rad)).toFixed(1)},${(cy + r * Math.sin(rad)).toFixed(1)}`);
  }
  return pts.join(' ');
}

const RAPHAEL_HEX_NODES = [
  { id: 'SYS', label: 'SYS', angleDeg: -90, unlockPhase: 1 },
  { id: 'ID', label: 'ID', angleDeg: -30, unlockPhase: 2 },
  { id: 'MFA', label: 'MFA', angleDeg: 30, unlockPhase: 3 },
  { id: 'RBAC', label: 'RBAC', angleDeg: 90, unlockPhase: 5 },
  { id: 'LEDGER', label: 'LEDGER', angleDeg: 150, unlockPhase: 6 },
  { id: 'SYNC', label: 'SYNC', angleDeg: 210, unlockPhase: 7 },
] as const;

const VIEWPORT_SEAL_CHAINS = [
  { id: 'c-tl', angleDeg: -146, clampR: 64, bindDelayMs: 0, shatterDelayMs: 0, shatterRot: 14 },
  { id: 'c-tr', angleDeg: -34, clampR: 64, bindDelayMs: 45, shatterDelayMs: 45, shatterRot: -14 },
  { id: 'c-bl', angleDeg: 146, clampR: 64, bindDelayMs: 90, shatterDelayMs: 90, shatterRot: -13 },
  { id: 'c-br', angleDeg: 34, clampR: 64, bindDelayMs: 135, shatterDelayMs: 135, shatterRot: 13 },
  { id: 'c-l', angleDeg: 180, clampR: 102, bindDelayMs: 175, shatterDelayMs: 180, shatterRot: 10 },
  { id: 'c-r', angleDeg: 0, clampR: 102, bindDelayMs: 215, shatterDelayMs: 225, shatterRot: -10 },
  { id: 'c-t', angleDeg: -90, clampR: 96, bindDelayMs: 255, shatterDelayMs: 270, shatterRot: 12 },
  { id: 'c-b', angleDeg: 90, clampR: 96, bindDelayMs: 295, shatterDelayMs: 315, shatterRot: -12 },
] as const;

export type AssistantPhase = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export interface AdminBootSequenceProps {
  onComplete: () => void;
  /**
   * - 'auto' (default on page load): checks if user is already authenticated in storage.
   *   If already logged in -> jumps directly to Phase 08 (MASTER WELCOME)!
   *   If not logged in -> runs full Phase 01 -> 02 (Verification) -> ... -> 08.
   * - 'force_full': always runs from Phase 01 -> 02 (used when user clicks Lock / Re-verify).
   */
  initialMode?: 'auto' | 'force_full';
}

interface PhaseDialogue {
  phase: AssistantPhase;
  code: string;
  title: string;
  subtitle: string;
  jp: string;
  romaji: string;
  vi: string;
  voiceUrl: string;
}

const PHASE_DIALOGUES: Record<AssistantPhase, PhaseDialogue> = {
  1: {
    phase: 1,
    code: 'PHASE 01 // SYSTEM GREETING',
    title: 'SYSTEM GREETING',
    subtitle: 'AI Personal Assistant Awakening...',
    jp: 'こんにちは。',
    romaji: 'Konnichiwa.',
    vi: 'Xin chào.',
    voiceUrl: '/sfx/ai/1.mp3',
  },
  2: {
    phase: 2,
    code: 'PHASE 02 // IDENTITY VERIFICATION',
    title: 'IDENTITY VERIFICATION',
    subtitle: 'Please verify your identity.',
    jp: '本人確認をお願いいたします。',
    romaji: 'Honnin kakunin o onegai itashimasu.',
    vi: 'Vui lòng xác minh danh tính.',
    voiceUrl: '/sfx/ai/2.mp3',
  },
  3: {
    phase: 3,
    code: 'PHASE 03 // AUTHENTICATION PROCESSING',
    title: 'AUTHENTICATING...',
    subtitle: 'Checking authentication information.',
    jp: '認証情報を確認しております。',
    romaji: 'Ninshō jōhō o kakunin shite orimasu.',
    vi: 'Đang kiểm tra thông tin xác thực.',
    voiceUrl: '/sfx/ai/3.mp3',
  },
  4: {
    phase: 4,
    code: 'PHASE 04 // AUTHENTICATION COMPLETED',
    title: 'AUTHENTICATION COMPLETED',
    subtitle: 'Verification successful.',
    jp: '認証が完了いたしました。',
    romaji: 'Ninshō ga kanryō itashimashita.',
    vi: 'Xác thực đã hoàn tất.',
    voiceUrl: '/sfx/ai/4.mp3',
  },
  5: {
    phase: 5,
    code: 'PHASE 05 // IDENTITY CONFIRMED',
    title: 'IDENTITY CONFIRMED',
    subtitle: 'User identity verified.',
    jp: 'ご本人様であることを確認いたしました。',
    romaji: 'Go-honnin-sama de aru koto o kakunin itashimashita.',
    vi: 'Đã xác nhận danh tính.',
    voiceUrl: '/sfx/ai/5.mp3',
  },
  6: {
    phase: 6,
    code: 'PHASE 06 // ACCESS GRANTED',
    title: 'ACCESS GRANTED',
    subtitle: 'All permissions verified.',
    jp: 'アクセス権限を確認いたしました。',
    romaji: 'Akusesu kengen o kakunin itashimashita.',
    vi: 'Đã xác nhận quyền truy cập.',
    voiceUrl: '/sfx/ai/6.mp3',
  },
  7: {
    phase: 7,
    code: 'PHASE 07 // SYSTEM INITIALIZATION',
    title: 'SYSTEM INITIALIZATION',
    subtitle: 'Activating TVP Command Center Modules...',
    jp: 'システムを起動いたします。',
    romaji: 'Shisutemu o kidō itashimasu.',
    vi: 'Khởi động hệ thống.',
    voiceUrl: '/sfx/ai/7.mp3',
  },
  8: {
    phase: 8,
    code: 'PHASE 08 // MASTER WELCOME',
    title: 'WELCOME BACK',
    subtitle: 'MASTER',
    jp: 'お帰りなさいませ、マスター。',
    romaji: 'Okaerinasaimase, Masutā.',
    vi: 'Chào mừng ngài quay trở lại, Master.',
    voiceUrl: '/sfx/ai/8.mp3',
  },
};

const PROCESSING_LOGS = [
  'Checking credentials...',
  'Verifying account...',
  'Validating session...',
];

const INITIALIZATION_MODULES = [
  { id: 'MOD-01', text: 'Initializing Core...', detail: 'TVP Neural Reactor v2.5' },
  { id: 'MOD-02', text: 'Loading AI Assistant...', detail: 'Personal Command Protocol' },
  { id: 'MOD-03', text: 'Establishing Connection...', detail: 'PostgreSQL 16.2 & Redis 7.2 Mesh' },
  { id: 'MOD-04', text: 'Preparing Interface...', detail: 'Double-Entry Ledger Δ = 0.00 V' },
  { id: 'MOD-05', text: 'System Online.', detail: 'All 12 Regional Nodes Synchronized' },
];

export function AdminBootSequence({
  onComplete,
  initialMode = 'auto',
}: AdminBootSequenceProps) {
  const [phase, setPhase] = useState<AssistantPhase>(() => {
    if (initialMode === 'auto' && typeof window !== 'undefined') {
      const existing = getAdminSession();
      if (existing.authenticated) {
        return 8;
      }
    }
    return 1;
  });
  const [isExiting, setIsExiting] = useState<boolean>(false);
  const [isCoreDockingToCorner, setIsCoreDockingToCorner] = useState<boolean>(false);
  const [dockFlight, setDockFlight] = useState<{
    startX: number;
    startY: number;
    targetX: number;
    targetY: number;
    dx: number;
    dy: number;
    scale: number;
    stage: 'FLYING' | 'IMPACT' | 'REVEALING';
  } | null>(null);
  const coreNucleusRef = useRef<HTMLDivElement | null>(null);
  const dockTimersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const [soundOn] = useState<boolean>(() => isTacticalSoundEnabled());
  const [isVoicePlaying, setIsVoicePlaying] = useState<boolean>(false);

  // Phase 02 Verification Form State
  const devBypassAllowed = isDevBypassAllowed();
  const [authMode, setAuthMode] = useState<'passkey' | 'credentials'>(
    devBypassAllowed ? 'passkey' : 'credentials'
  );
  const [clearanceRole, setClearanceRole] = useState<AdminClearanceRole>('SUPREME_MASTER');
  const [email, setEmail] = useState<string>('admin@tournament.local');
  const [password, setPassword] = useState<string>('Admin@123456');
  const [mfaScope, setMfaScope] = useState<AdminMfaScope>('STAFF');
  const [mfaCode, setMfaCode] = useState<string>('123456');
  const [authError, setAuthError] = useState<string | null>(null);

  // Verified Identity Info displayed in Phase 05 & 08
  const [verifiedMasterName, setVerifiedMasterName] = useState<string>('HOÀNG NAM');
  const [verifiedMasterEmail, setVerifiedMasterEmail] = useState<string>('admin@tournament.local');
  const [verifiedMasterRole, setVerifiedMasterRole] = useState<string>('SUPREME MASTER • TIER-0 COMMANDER');

  // Real-time Voice Energy Level (0..1) + Time Tick for 360° Radial Vocal Equalizer
  const [voiceEnergy, setVoiceEnergy] = useState<number>(0);
  const [voiceTick, setVoiceTick] = useState<number>(0);

  // Phase 03 & Phase 07 sub-step counters
  const [processingStep, setProcessingStep] = useState<number>(0);
  const [processingPct, setProcessingPct] = useState<number>(18);
  const [initStep, setInitStep] = useState<number>(0);
  const [initPct, setInitPct] = useState<number>(20);
  const [lockUnlocked, setLockUnlocked] = useState<boolean>(false);
  const [chainStage, setChainStage] = useState<'IDLE' | 'BINDING' | 'TENSION' | 'SHATTERED'>('IDLE');

  // Single active Audio element & Web Audio context + Analyser for real-time voice vibration
  const activeVoiceRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const voiceAnalyserRef = useRef<AnalyserNode | null>(null);
  const voiceRafRef = useRef<number | null>(null);
  const unmountedRef = useRef<boolean>(false);
  const phaseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  // Determine Color Theme Mode:
  // Phases 1..5 -> Awakening Anime AI Theme (Cyan #00f2fe / Blue #3b82f6 / Soft Violet #a855f7 / White)
  // Phases 6..8 -> TVP Master Command Theme (Laser Crimson #ff2a4b / Titanium Silver #e2e8f0 / Gold #f6c453)
  const isCrimsonCommandMode = phase >= 6;

  const getAudioCtx = () => {
    if (typeof window === 'undefined') return null;
    if (!audioCtxRef.current) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctx) {
        audioCtxRef.current = new Ctx();
      }
    }
    if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  };

  /**
   * Subtle background electronic chime tailored to each phase (never overpowers voice)
   */
  const playAmbientPhaseSfx = useCallback(
    (p: AssistantPhase) => {
      if (!soundOn || typeof window === 'undefined') return;
      try {
        const ctx = getAudioCtx();
        if (!ctx) return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        const freqs: Record<AssistantPhase, [number, number]> = {
          1: [528, 792],
          2: [640, 880],
          3: [440, 660],
          4: [587.33, 880],
          5: [659.25, 987.77],
          6: [523.25, 1046.5],
          7: [392, 783.99],
          8: [528, 1056],
        };
        const [f1, f2] = freqs[p];
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f1, now);
        osc.frequency.exponentialRampToValueAtTime(f2, now + 0.28);

        gain.gain.setValueAtTime(0.035, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.38);
      } catch {}
    },
    [soundOn]
  );

  /**
   * Stops any currently playing voice line immediately so two lines never overlap
   */
  const stopCurrentVoice = useCallback(() => {
    if (voiceRafRef.current !== null) {
      cancelAnimationFrame(voiceRafRef.current);
      voiceRafRef.current = null;
    }
    if (activeVoiceRef.current) {
      try {
        activeVoiceRef.current.onended = null;
        activeVoiceRef.current.onerror = null;
        activeVoiceRef.current.pause();
        activeVoiceRef.current.currentTime = 0;
      } catch {}
      activeVoiceRef.current = null;
    }
    setIsVoicePlaying(false);
    setVoiceEnergy(0);
    setBgmVoiceDucking(false);
  }, []);

  /**
   * Starts a 60fps requestAnimationFrame loop that reads live vocal amplitude from
   * Web Audio AnalyserNode ONLY if AudioContext is already unlocked ('running').
   * If AudioContext is suspended (e.g. fresh page reload before user click), uses
   * organic speech-cadence envelope so we never hijack or block HTMLAudioElement playback!
   */
  const startVoiceEnergyLoop = useCallback((audioEl: HTMLAudioElement) => {
    if (typeof window === 'undefined') return;
    if (voiceRafRef.current !== null) {
      cancelAnimationFrame(voiceRafRef.current);
    }

    let analyser: AnalyserNode | null = null;
    let freqData: Uint8Array<ArrayBuffer> | null = null;

    try {
      const ctx = audioCtxRef.current;
      // Only attach MediaElementSource when AudioContext is actively 'running'
      if (ctx && ctx.state === 'running') {
        const source = ctx.createMediaElementSource(audioEl);
        analyser = ctx.createAnalyser();
        analyser.fftSize = 128;
        analyser.smoothingTimeConstant = 0.68;
        source.connect(analyser);
        analyser.connect(ctx.destination);
        voiceAnalyserRef.current = analyser;
        freqData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      }
    } catch {
      // Fallback to synthetic syllable cadence
    }

    const tick = () => {
      if (unmountedRef.current || !activeVoiceRef.current || activeVoiceRef.current.paused) {
        setVoiceEnergy(0);
        return;
      }
      if (analyser && freqData) {
        analyser.getByteFrequencyData(freqData);
        let sum = 0;
        const count = Math.min(28, freqData.length);
        for (let i = 2; i < count; i++) {
          sum += freqData[i];
        }
        const avg = sum / Math.max(1, count - 2);
        const normalized = Math.min(1, Math.pow(avg / 145, 1.15));
        setVoiceEnergy(normalized);
      } else {
        const t = performance.now() * 0.015;
        const synth = Math.max(
          0.18,
          Math.min(1, (Math.sin(t) * 0.5 + 0.5) * (Math.cos(t * 1.75) * 0.42 + 0.58))
        );
        setVoiceEnergy(synth);
      }
      setVoiceTick(performance.now() * 0.018);
      voiceRafRef.current = requestAnimationFrame(tick);
    };

    voiceRafRef.current = requestAnimationFrame(tick);
  }, []);

  /**
   * Plays `/sfx/ai/{phase}.mp3` and resolves after the voice finishes speaking
   * (with a hard failsafe timeout so a suspended audio pipeline can NEVER hang any phase!).
   */
  const playPhaseVoiceAndWait = useCallback(
    (targetPhase: AssistantPhase, minDurationMs: number): Promise<void> => {
      return new Promise((resolve) => {
        const startTime = Date.now();
        let settled = false;
        stopCurrentVoice();
        playAmbientPhaseSfx(targetPhase);

        // Hard failsafe timer: guarantees phase transition even if browser blocks or stalls audio
        const maxWaitMs = Math.max(minDurationMs + 900, 3800);
        const failsafeTimer = setTimeout(() => {
          if (!settled) {
            settled = true;
            setIsVoicePlaying(false);
            setVoiceEnergy(0);
            setBgmVoiceDucking(false);
            if (!unmountedRef.current) {
              resolve();
            }
          }
        }, maxWaitMs);

        const finishAfterMinDuration = () => {
          if (settled) return;
          const elapsed = Date.now() - startTime;
          const remaining = Math.max(200, minDurationMs - elapsed);
          phaseTimerRef.current = setTimeout(() => {
            if (!settled) {
              settled = true;
              clearTimeout(failsafeTimer);
              if (!unmountedRef.current) {
                resolve();
              }
            }
          }, remaining);
        };

        if (!soundOn || typeof window === 'undefined') {
          finishAfterMinDuration();
          return;
        }

        try {
          const audio = new Audio(PHASE_DIALOGUES[targetPhase].voiceUrl);
          audio.volume = 0.88;
          activeVoiceRef.current = audio;

          audio.onplay = () => {
            if (!unmountedRef.current) {
              setIsVoicePlaying(true);
              setBgmVoiceDucking(true);
              startVoiceEnergyLoop(audio);
            }
          };

          audio.onended = () => {
            if (!unmountedRef.current) {
              setIsVoicePlaying(false);
              setVoiceEnergy(0);
              setBgmVoiceDucking(false);
              finishAfterMinDuration();
            }
          };

          audio.onerror = () => {
            if (!unmountedRef.current) {
              setIsVoicePlaying(false);
              setVoiceEnergy(0);
              setBgmVoiceDucking(false);
              finishAfterMinDuration();
            }
          };

          const playPromise = audio.play();
          if (playPromise !== undefined) {
            playPromise.catch(() => {
              if (!unmountedRef.current) {
                setIsVoicePlaying(false);
                setVoiceEnergy(0);
                setBgmVoiceDucking(false);
                finishAfterMinDuration();
              }
            });
          }
        } catch {
          finishAfterMinDuration();
        }
      });
    },
    [soundOn, stopCurrentVoice, playAmbientPhaseSfx, startVoiceEnergyLoop]
  );

  // Preload all 8 voice files in background for zero-lag transition
  useEffect(() => {
    unmountedRef.current = false;
    if (typeof window !== 'undefined') {
      ([1, 2, 3, 4, 5, 6, 7, 8] as AssistantPhase[]).forEach((p) => {
        fetch(PHASE_DIALOGUES[p].voiceUrl).catch(() => {});
      });
      const existing = getAdminSession();
      if (existing.authenticated) {
        if (existing.username) setVerifiedMasterName(existing.username.toUpperCase());
        if (existing.email) setVerifiedMasterEmail(existing.email);
        if (existing.clearanceRole) {
          setClearanceRole(existing.clearanceRole);
          setVerifiedMasterRole(`${existing.clearanceRole} • VERIFIED SESSION`);
        }
      }
    }
    return () => {
      unmountedRef.current = true;
      if (phaseTimerRef.current) clearTimeout(phaseTimerRef.current);
      stopCurrentVoice();
    };
  }, [stopCurrentVoice]);

  const isCompletingRef = useRef<boolean>(false);
  const clearDockTimers = useCallback(() => {
    dockTimersRef.current.forEach((t) => clearTimeout(t));
    dockTimersRef.current = [];
  }, []);

  // Cleanup dock timers on unmount
  useEffect(() => {
    return () => {
      clearDockTimers();
    };
  }, [clearDockTimers]);

  // Pixel-Exact FLIP Docking -> Comet Light Trail -> Dock Impact Flash -> Radial Iris Reveal!
  const triggerCinematicDockAndReveal = useCallback(() => {
    if (isCompletingRef.current || unmountedRef.current) return;
    isCompletingRef.current = true;
    clearDockTimers();
    if (phaseTimerRef.current) clearTimeout(phaseTimerRef.current);

    const nucleusEl = coreNucleusRef.current;
    const anchorEl =
      typeof document !== 'undefined'
        ? document.querySelector<HTMLElement>('[data-tvp-logo-anchor="true"]')
        : null;

    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 720;

    const cRect = nucleusEl?.getBoundingClientRect();
    const startX = cRect ? cRect.left + cRect.width / 2 : vw * 0.5;
    const startY = cRect ? cRect.top + cRect.height / 2 : vh * 0.42;
    const startDiameter = cRect && cRect.width > 10 ? cRect.width : 98;

    const tRect = anchorEl?.getBoundingClientRect();
    const hasRealTarget = Boolean(tRect && tRect.width > 8 && tRect.height > 8);
    const targetX = hasRealTarget && tRect ? tRect.left + tRect.width / 2 : 38;
    const targetY = hasRealTarget && tRect ? tRect.top + tRect.height / 2 : 36;
    const targetDiameter = hasRealTarget && tRect ? tRect.width : 42;

    const dx = targetX - startX;
    const dy = targetY - startY;
    const scale = Math.max(0.22, Math.min(1, targetDiameter / startDiameter));

    setIsCoreDockingToCorner(true);
    setDockFlight({
      startX,
      startY,
      targetX,
      targetY,
      dx,
      dy,
      scale,
      stage: 'FLYING',
    });

    // Beat 2 (470ms): AI Core snaps pixel-exact onto Topbar TVP Logo -> Impact Flash + Chime!
    const tImpact = setTimeout(() => {
      if (unmountedRef.current) return;
      playCoreDockImpactSfx();
      setDockFlight((prev) => (prev ? { ...prev, stage: 'IMPACT' } : prev));
    }, 470);

    // Beat 3 (540ms): Radial Iris Reveal sweeps outward from exact Logo Center across the entire viewport!
    const tReveal = setTimeout(() => {
      if (unmountedRef.current) return;
      stopCurrentVoice();
      setDockFlight((prev) => (prev ? { ...prev, stage: 'REVEALING' } : prev));
    }, 540);

    // Beat 4 (1260ms): Iris cleared entire viewport -> unmount overlay cleanly
    const tDone = setTimeout(() => {
      if (!unmountedRef.current) {
        onCompleteRef.current();
      }
    }, 1260);

    dockTimersRef.current = [tImpact, tReveal, tDone];
  }, [clearDockTimers, stopCurrentVoice]);

  const handleSkipOrComplete = useCallback(() => {
    if (isCompletingRef.current) return;
    isCompletingRef.current = true;
    clearDockTimers();
    stopCurrentVoice();
    if (phaseTimerRef.current) clearTimeout(phaseTimerRef.current);
    setIsCoreDockingToCorner(true);
    setIsExiting(true);
    setTimeout(() => {
      onCompleteRef.current();
    }, 360);
  }, [clearDockTimers, stopCurrentVoice]);

  // FAST-PATH FOR ALREADY AUTHENTICATED SESSION:
  const [startedAtPhase8] = useState<boolean>(() => phase === 8);
  useEffect(() => {
    if (!startedAtPhase8) return;
    let active = true;

    const dockTimer = setTimeout(() => {
      if (active) {
        triggerCinematicDockAndReveal();
      }
    }, 1650);

    playPhaseVoiceAndWait(8, 1700);

    return () => {
      active = false;
      clearTimeout(dockTimer);
    };
  }, [startedAtPhase8, playPhaseVoiceAndWait, triggerCinematicDockAndReveal]);

  // ESC shortcut to skip intro anytime
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleSkipOrComplete();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSkipOrComplete]);

  // PHASE 01 -> Snappy Raphael Awakening transition to PHASE 02 (~1.55s, zero dead silence!)
  useEffect(() => {
    if (phase !== 1) return;
    let cancelled = false;
    playRaphaelHexChime();

    playPhaseVoiceAndWait(1, 1550).then(() => {
      if (!cancelled && !unmountedRef.current) {
        setPhase(2);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [phase, playPhaseVoiceAndWait]);

  // PHASE 02 -> Play voice 2.mp3 ("Honnin kakunin o onegai itashimasu") and WAIT for user action
  useEffect(() => {
    if (phase !== 2) return;
    playPhaseVoiceAndWait(2, 1500);
  }, [phase, playPhaseVoiceAndWait]);

  /**
   * Orchestrates Phases 04 -> 05 -> 06 -> 07 -> 08 sequentially after authentication succeeds.
   * Each phase waits for its Japanese voice file (4.mp3 .. 8.mp3) to finish before advancing!
   */
  const runPostAuthSequence = useCallback(async () => {
    if (unmountedRef.current) return;

    // PHASE 04: AUTHENTICATION COMPLETED (4.mp3)
    setPhase(4);
    await playPhaseVoiceAndWait(4, 1450);
    if (unmountedRef.current) return;

    // PHASE 05: IDENTITY CONFIRMED (5.mp3)
    setPhase(5);
    await playPhaseVoiceAndWait(5, 1650);
    if (unmountedRef.current) return;

    // PHASE 06: ACCESS GRANTED (6.mp3) -> 3-Beat Full-Viewport 8-Chain Sequence:
    // Beat 1 (0–560ms): 8 chains shoot in from all 8 corners & edges to bind & clamp onto the AI Core
    // Beat 2 (560–960ms): Chains strain under incandescent tension & central Hex Seal cracks
    // Beat 3 (960ms+): All 8 chains shatter & recoil outward + Dual Hex Shockwaves!
    setLockUnlocked(false);
    setChainStage('BINDING');
    setPhase(6);
    playChainBindSfx();

    const tensionTimer = setTimeout(() => {
      if (!unmountedRef.current) {
        setChainStage('TENSION');
      }
    }, 560);

    const shatterTimer = setTimeout(() => {
      if (!unmountedRef.current) {
        setChainStage('SHATTERED');
        setLockUnlocked(true);
        playChainShatterSfx();
      }
    }, 960);

    await playPhaseVoiceAndWait(6, 2550);
    clearTimeout(tensionTimer);
    clearTimeout(shatterTimer);
    if (unmountedRef.current) return;
    setChainStage('IDLE');

    // PHASE 07: SYSTEM INITIALIZATION (7.mp3)
    setInitStep(0);
    setInitPct(16);
    setPhase(7);

    const modInterval = setInterval(() => {
      setInitStep((prev) => Math.min(INITIALIZATION_MODULES.length - 1, prev + 1));
      setInitPct((prev) => Math.min(100, prev + 21));
    }, 640);

    await playPhaseVoiceAndWait(7, 3600);
    clearInterval(modInterval);
    setInitStep(INITIALIZATION_MODULES.length - 1);
    setInitPct(100);
    if (unmountedRef.current) return;

    // PHASE 08: MASTER WELCOME (8.mp3) -> "Okaerinasaimase, Masutā."
    setPhase(8);
    await playPhaseVoiceAndWait(8, 2250);
    if (!unmountedRef.current) {
      triggerCinematicDockAndReveal();
    }
  }, [playPhaseVoiceAndWait, triggerCinematicDockAndReveal]);

  /**
   * Triggered when user submits Identity Verification in Phase 02
   */
  const handleStartVerification = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    playClickPulse();
    setAuthError(null);

    if (authMode === 'credentials' && (!email.trim() || !password.trim())) {
      setAuthError('Vui lòng nhập đầy đủ Email và Mật khẩu xác thực.');
      return;
    }

    // Enter PHASE 03: AUTHENTICATION PROCESSING (3.mp3)
    setProcessingStep(0);
    setProcessingPct(22);
    setPhase(3);

    const stepTicker = setInterval(() => {
      setProcessingStep((prev) => Math.min(PROCESSING_LOGS.length - 1, prev + 1));
      // Never fake 100% before verification actually resolves (caps at 88%)
      setProcessingPct((prev) => Math.min(88, prev + 26));
    }, 550);

    // Run voice 3.mp3 and actual authentication check concurrently
    const voice3Promise = playPhaseVoiceAndWait(3, 2100);

    let authSuccess = true;
    let failureReason: string | null = null;

    if (authMode === 'credentials') {
      try {
        const res = await loginAdminWithCredentials({
          email: email.trim(),
          password,
          mfaCode: mfaCode.trim(),
          mfaScope,
        });

        if (res.ok) {
          authSuccess = true;
          const uName = res.session.username || email.split('@')[0] || 'HOÀNG NAM';
          const mappedRole: AdminClearanceRole =
            mfaScope === 'RULES_ADMIN'
              ? 'RULES_ADMIN'
              : mfaScope === 'OPERATOR_REVIEWER'
                ? 'OPERATOR_REVIEWER'
                : 'TREASURY_STAFF';
          const existingJwt = getAdminToken();
          setAdminToken(existingJwt || 'authenticated-session-token', {
            ...res.session,
            authenticated: true,
            clearanceRole: mappedRole,
          });
          setVerifiedMasterName(uName.toUpperCase());
          setVerifiedMasterEmail(res.session.email || email);
          setVerifiedMasterRole(`${mappedRole} • MFA VERIFIED`);
        } else {
          // If backend API is offline (network error) in non-production dev mode, allow local fallback; otherwise reject
          const errText = res.error || '';
          const isOffline =
            errText.includes('Không thể kết nối') ||
            errText.includes('fetch') ||
            errText.includes('Failed');
          if (
            devBypassAllowed &&
            isOffline &&
            email.trim() === 'admin@tournament.local' &&
            password === 'Admin@123456'
          ) {
            authSuccess = true;
            const mappedRole: AdminClearanceRole =
              mfaScope === 'RULES_ADMIN'
                ? 'RULES_ADMIN'
                : mfaScope === 'OPERATOR_REVIEWER'
                  ? 'OPERATOR_REVIEWER'
                  : 'TREASURY_STAFF';
            setAdminToken('local-master-token', {
              authenticated: true,
              username: 'Hoàng Nam',
              email: email.trim(),
              mfaScope,
              clearanceRole: mappedRole,
              mfaVerifiedUntil: new Date(Date.now() + 8 * 3600 * 1000).toISOString(),
            });
            setVerifiedMasterName('HOÀNG NAM');
            setVerifiedMasterEmail(email.trim());
            setVerifiedMasterRole(`${mappedRole} • LOCAL COMMAND SESSION`);
          } else {
            authSuccess = false;
            failureReason = res.error || 'Thông tin xác thực không hợp lệ.';
          }
        }
      } catch {
        authSuccess = false;
        failureReason = 'Không thể xác thực danh tính với máy chủ.';
      }
    } else if (!devBypassAllowed) {
      authSuccess = false;
      failureReason = 'Chế độ Master Passkey ngoại tuyến đã bị khóa trên môi trường Production. Vui lòng đăng nhập bằng Email & MFA.';
    } else {
      // Master Biometric / Passkey Verification with Selected Clearance Role
      const roleLabels: Record<AdminClearanceRole, { scope: AdminMfaScope; title: string }> = {
        SUPREME_MASTER: { scope: 'STAFF', title: 'SUPREME MASTER • TIER-0 FULL ACCESS' },
        TREASURY_STAFF: { scope: 'STAFF', title: 'TREASURY & LEDGER ADMIN • TIER-1' },
        OPERATOR_REVIEWER: { scope: 'OPERATOR_REVIEWER', title: 'ARBITRATION & REFEREE ADMIN • TIER-1' },
        RULES_ADMIN: { scope: 'RULES_ADMIN', title: 'GOVERNANCE & RULES ADMIN • TIER-1' },
      };
      const picked = roleLabels[clearanceRole];
      setAdminToken('master-passkey-token', {
        authenticated: true,
        username: 'Hoàng Nam',
        email: 'admin@tournament.local',
        mfaScope: picked.scope,
        clearanceRole,
        mfaVerifiedUntil: new Date(Date.now() + 12 * 3600 * 1000).toISOString(),
      });
      setVerifiedMasterName('HOÀNG NAM');
      setVerifiedMasterEmail('admin@tournament.local');
      setVerifiedMasterRole(picked.title);
      authSuccess = true;
    }

    await voice3Promise;
    clearInterval(stepTicker);
    if (unmountedRef.current) return;

    if (!authSuccess) {
      // Rule §5: Never play success voice lines when authentication fails; return to Phase 02 with error
      setAuthError(failureReason || 'Xác thực danh tính thất bại. Vui lòng kiểm tra lại.');
      setPhase(2);
      return;
    }

    setProcessingStep(PROCESSING_LOGS.length - 1);
    setProcessingPct(100);

    // Proceed to Phase 04 -> 05 -> 06 -> 07 -> 08
    runPostAuthSequence();
  };

  const currentDialogue = PHASE_DIALOGUES[phase];

  const isRevealing = dockFlight?.stage === 'REVEALING';
  const cometCtrlX = dockFlight ? dockFlight.startX + (dockFlight.targetX - dockFlight.startX) * 0.25 : 0;
  const cometCtrlY = dockFlight ? dockFlight.targetY + (dockFlight.startY - dockFlight.targetY) * 0.15 : 0;

  return (
    <div
      className={[
        'ai-assistant-overlay',
        isCrimsonCommandMode ? 'theme-crimson-command' : 'theme-cyan-awakening',
        `is-phase-${phase}`,
        dockFlight ? 'is-docking-active' : '',
        isRevealing ? 'is-iris-revealing' : '',
        isExiting ? 'is-exiting' : '',
      ].join(' ')}
      style={
        dockFlight
          ? ({
              '--dock-x': `${dockFlight.targetX.toFixed(1)}px`,
              '--dock-y': `${dockFlight.targetY.toFixed(1)}px`,
            } as React.CSSProperties)
          : undefined
      }
    >
      {/* Masked Cosmic Stage — peels open radially from the EXACT docked TVP Logo center on REVEALING! */}
      <div className="ai-iris-masked-layer">
        <CosmicSpaceBackdrop phase={phase} voiceEnergy={voiceEnergy} chainStage={chainStage} />
        <div className="ai-cosmic-vignette" aria-hidden="true" />
      </div>

      {/* PLAN A — COMET LIGHT TRAIL + DOCK IMPACT FLASH + RADIAL IRIS WAVEFRONT RING (Unmasked, sits right on top!) */}
      {dockFlight && (
        <div className="ai-dock-fx-layer" aria-hidden="true">
          {/* 1. Glowing Crimson-Gold Comet Light Trail curving from AI Core -> Top-Left Logo */}
          <svg
            className={`ai-dock-comet-svg ${dockFlight.stage !== 'FLYING' ? 'is-fading' : ''}`}
            width="100%"
            height="100%"
            fill="none"
          >
            <defs>
              <linearGradient
                id="aiDockCometGrad"
                x1={dockFlight.startX}
                y1={dockFlight.startY}
                x2={dockFlight.targetX}
                y2={dockFlight.targetY}
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="rgba(255, 42, 75, 0)" />
                <stop offset="48%" stopColor="rgba(255, 42, 75, 0.85)" />
                <stop offset="88%" stopColor="#fef08a" />
                <stop offset="100%" stopColor="#ffffff" />
              </linearGradient>
            </defs>
            <path
              className="ai-dock-comet-glow"
              d={`M ${dockFlight.startX.toFixed(1)} ${dockFlight.startY.toFixed(1)} Q ${cometCtrlX.toFixed(1)} ${cometCtrlY.toFixed(1)} ${dockFlight.targetX.toFixed(1)} ${dockFlight.targetY.toFixed(1)}`}
              stroke="url(#aiDockCometGrad)"
              strokeWidth="8"
              strokeLinecap="round"
              pathLength={100}
            />
            <path
              className="ai-dock-comet-core"
              d={`M ${dockFlight.startX.toFixed(1)} ${dockFlight.startY.toFixed(1)} Q ${cometCtrlX.toFixed(1)} ${cometCtrlY.toFixed(1)} ${dockFlight.targetX.toFixed(1)} ${dockFlight.targetY.toFixed(1)}`}
              stroke="#ffffff"
              strokeWidth="2.4"
              strokeLinecap="round"
              pathLength={100}
            />
          </svg>

          {/* 2. Dock Impact Flash + Hexagonal Lock Pulse + 12 Sparks at EXACT Logo Center */}
          {(dockFlight.stage === 'IMPACT' || dockFlight.stage === 'REVEALING') && (
            <div
              className="ai-dock-impact-anchor"
              style={{
                left: `${dockFlight.targetX.toFixed(1)}px`,
                top: `${dockFlight.targetY.toFixed(1)}px`,
              }}
            >
              <div className="ai-dock-impact-flash" />
              <div className="ai-dock-impact-hex" />
              {Array.from({ length: 12 }).map((_, i) => {
                const rad = (i * 30 * Math.PI) / 180;
                const dist = 54 + (i % 3) * 24;
                return (
                  <span
                    key={i}
                    className="ai-dock-impact-spark"
                    style={
                      {
                        '--dx': `${(Math.cos(rad) * dist).toFixed(1)}px`,
                        '--dy': `${(Math.sin(rad) * dist).toFixed(1)}px`,
                      } as React.CSSProperties
                    }
                  />
                );
              })}
            </div>
          )}

          {/* 3. Expanding Luminous Iris Wavefront Ring sweeping diagonally across entire viewport! */}
          {dockFlight.stage === 'REVEALING' && (
            <div
              className="ai-iris-wavefront"
              style={{
                left: `${dockFlight.targetX.toFixed(1)}px`,
                top: `${dockFlight.targetY.toFixed(1)}px`,
              }}
            />
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* UNIFIED CENTRAL STAGE: PERSISTENT AI CORE + MORPHING PHASE MODULES  */}
      {/* =================================================================== */}
      <div className="ai-unified-stage">
        {/* PERSISTENT AI CORE (Unified Concentric Breathing Rings + 360° Radial Vocal Equalizer) */}
        <div
          className={[
            'ai-core-assembly',
            `core-phase-${phase}`,
            isVoicePlaying ? 'is-speaking' : '',
            isCoreDockingToCorner && !dockFlight ? 'is-docking-topleft' : '',
            dockFlight ? 'is-flip-docking' : '',
            dockFlight?.stage === 'REVEALING' ? 'is-docked-merged' : '',
          ].join(' ')}
          style={
            {
              '--voice-energy': voiceEnergy.toFixed(3),
              ...(dockFlight
                ? {
                    transform: `translate3d(${dockFlight.dx.toFixed(1)}px, ${dockFlight.dy.toFixed(1)}px, 0) scale(${dockFlight.scale.toFixed(4)})`,
                  }
                : {}),
            } as React.CSSProperties
          }
        >
          {/* Rimuru / Raphael Interlocking Hexagonal AI Matrix + 36-Bar 360° Vocal Equalizer + Multi-Chain Unsealing */}
          <svg className="ai-core-rings-svg" viewBox="0 0 340 340" fill="none">
            <defs>
              <linearGradient id="aiHexCoreGrad" x1="40" y1="30" x2="300" y2="310" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="var(--ai-primary)" />
                <stop offset="55%" stopColor="var(--ai-secondary)" />
                <stop offset="100%" stopColor="var(--ai-primary)" />
              </linearGradient>
              <linearGradient id="aiChainMetalGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor={phase >= 6 ? '#fef08a' : '#e2e8f0'} />
                <stop offset="50%" stopColor={phase >= 6 ? '#ff2a4b' : '#38bdf8'} />
                <stop offset="100%" stopColor={phase >= 6 ? '#991b1b' : '#4338ca'} />
              </linearGradient>
            </defs>

            {/* 1. THREE CONCENTRIC HOLOGRAPHIC RINGS WRAPPING AROUND THE RAPHAEL HEX MATRIX */}
            {/* 1A. Outer Ring (r=160, expands +14.5% on vocal syllables) */}
            <g
              style={{
                transformOrigin: '170px 170px',
                transform: `scale(${(1 + (isVoicePlaying ? voiceEnergy * 0.145 : 0)).toFixed(4)})`,
                transition: 'transform 0.08s ease-out',
              }}
            >
              <circle
                className="ai-ring-outer"
                cx="170"
                cy="170"
                r="160"
                stroke="currentColor"
                strokeWidth={isVoicePlaying ? 1.6 + voiceEnergy * 0.8 : 1.25}
                strokeDasharray="26 14 6 14"
              />
            </g>

            {/* 1B. Middle Ring (r=146, expands +9.5% on vocal syllables) */}
            <g
              style={{
                transformOrigin: '170px 170px',
                transform: `scale(${(1 + (isVoicePlaying ? voiceEnergy * 0.095 : 0)).toFixed(4)})`,
                transition: 'transform 0.07s ease-out',
              }}
            >
              <circle
                className="ai-ring-middle"
                cx="170"
                cy="170"
                r="146"
                stroke="currentColor"
                strokeWidth={isVoicePlaying ? 1.7 + voiceEnergy * 0.7 : 1.4}
                strokeDasharray="48 18"
              />
            </g>

            {/* 1C. Inner Ring (r=132, tightly hugs the outer boundary of the 6-node Hex Matrix) */}
            <g
              style={{
                transformOrigin: '170px 170px',
                transform: `scale(${(1 + (isVoicePlaying ? voiceEnergy * 0.055 : 0)).toFixed(4)})`,
                transition: 'transform 0.06s ease-out',
              }}
            >
              <circle
                className="ai-ring-inner"
                cx="170"
                cy="170"
                r="132"
                stroke="currentColor"
                strokeWidth={isVoicePlaying ? 1.45 + voiceEnergy * 0.6 : 1.15}
                strokeDasharray="10 10"
              />
            </g>

            {/* 2. TWO COUNTER-ROTATING HEXAGONAL FRAMES + 6-NODE RAPHAEL CLUSTER INSIDE THE 3 CONCENTRIC RINGS */}
            <g className={`ai-raphael-cluster ${phase === 3 ? 'is-computing' : ''}`}>
              {/* Layer 2A: Clockwise Outer Hexagonal Frame (r=127, nested cleanly inside Inner Ring r=132) */}
              <polygon
                className="ai-hex-perimeter"
                points={buildHexPoints(170, 170, 127, -90)}
                stroke="url(#aiHexCoreGrad)"
                strokeWidth={isVoicePlaying ? 1.65 + voiceEnergy * 0.65 : 1.3}
                strokeDasharray="30 9 6 9"
                opacity="0.86"
              />
              {/* Layer 2B: Counter-Clockwise Inner Hexagonal Frame (r=119, 30° offset for sacred hexagram interplay) */}
              <polygon
                className="ai-hex-perimeter-inner"
                points={buildHexPoints(170, 170, 119, -60)}
                stroke="var(--ai-secondary)"
                strokeWidth={isVoicePlaying ? 1.35 + voiceEnergy * 0.5 : 1.1}
                strokeDasharray="18 10"
                opacity="0.72"
              />
              {RAPHAEL_HEX_NODES.map((node, idx) => {
                const rad = (node.angleDeg * Math.PI) / 180;
                const nx = 170 + 100 * Math.cos(rad);
                const ny = 170 + 100 * Math.sin(rad);
                const isLit = phase >= node.unlockPhase;
                const isComputingActive = phase === 3 && idx % 2 === Math.floor(voiceTick) % 2;
                const microRad = ((node.angleDeg + 30) * Math.PI) / 180;
                const mx = 170 + 112 * Math.cos(microRad);
                const my = 170 + 112 * Math.sin(microRad);
                return (
                  <g key={node.id} className={`ai-hex-node ${isLit ? 'is-lit' : ''} ${isComputingActive ? 'is-pulse' : ''}`}>
                    {/* Neural Lattice Connector Strut from Center Hex to Satellite Hex */}
                    <line
                      x1={(170 + 78 * Math.cos(rad)).toFixed(1)}
                      y1={(170 + 78 * Math.sin(rad)).toFixed(1)}
                      x2={(170 + 82 * Math.cos(rad)).toFixed(1)}
                      y2={(170 + 82 * Math.sin(rad)).toFixed(1)}
                      stroke={isLit ? 'var(--ai-primary)' : 'var(--ai-secondary)'}
                      strokeWidth={isLit ? '1.5' : '0.95'}
                      opacity={isLit ? 0.9 : 0.35}
                    />
                    {/* Interlocking Satellite Hexagon */}
                    <polygon
                      points={buildHexPoints(nx, ny, 19, -90)}
                      fill={isLit ? 'rgba(10, 22, 42, 0.78)' : 'rgba(6, 12, 26, 0.45)'}
                      stroke={isLit ? 'var(--ai-primary)' : 'var(--ai-secondary)'}
                      strokeWidth={isLit ? '1.35' : '0.9'}
                      opacity={isLit ? 0.96 : 0.42}
                    />
                    <polygon
                      points={buildHexPoints(nx, ny, 15, -90)}
                      fill="none"
                      stroke={isLit ? 'var(--ai-secondary)' : 'var(--ai-primary)'}
                      strokeWidth="0.6"
                      opacity={isLit ? 0.65 : 0.22}
                    />
                    <text
                      x={nx.toFixed(1)}
                      y={(ny + 2.5).toFixed(1)}
                      textAnchor="middle"
                      className="ai-hex-node-label"
                      fill={isLit ? '#f8fafc' : '#94a3b8'}
                      opacity={isLit ? 0.96 : 0.48}
                    >
                      {node.label}
                    </text>

                    {/* Floating Micro-Hex Crystal Shard on 30° offset nested inside dual hex frames */}
                    <polygon
                      className="ai-hex-micro-shard"
                      style={{ animationDelay: `${idx * 0.35}s` }}
                      points={buildHexPoints(mx, my, idx % 2 === 0 ? 7.5 : 6, -90)}
                      fill={isLit ? 'rgba(56, 189, 248, 0.16)' : 'rgba(129, 140, 248, 0.08)'}
                      stroke={idx % 2 === 0 ? 'var(--ai-primary)' : 'var(--ai-secondary)'}
                      strokeWidth="0.85"
                      opacity={isLit ? 0.82 : 0.35}
                    />
                  </g>
                );
              })}
            </g>

            {/* 3. Central Primary Crystal Hexagon Bezel framing TVP Nucleus (Breaths with AI Voice) */}
            <g
              style={{
                transformOrigin: '170px 170px',
                transform: `scale(${(1 + (isVoicePlaying ? voiceEnergy * 0.055 : 0)).toFixed(4)})`,
                transition: 'transform 0.06s ease-out',
              }}
            >
              <polygon
                className="ai-hex-core-outer"
                points={buildHexPoints(170, 170, 86, -90)}
                stroke="url(#aiHexCoreGrad)"
                strokeWidth={isVoicePlaying ? 2.3 + voiceEnergy * 0.7 : 1.9}
                fill="rgba(6, 12, 26, 0.32)"
              />
              <polygon
                className="ai-hex-core-inner"
                points={buildHexPoints(170, 170, 79, -90)}
                stroke="var(--ai-primary)"
                strokeWidth="1.0"
                strokeDasharray="12 6"
                opacity="0.76"
              />
            </g>

            {/* 4. 360° Radial Vocal Equalizer Crown (36 Equalizer Bars hugging the Core Nucleus) */}
            <g className="ai-radial-equalizer-group">
              {Array.from({ length: 36 }).map((_, idx) => {
                const angleDeg = idx * 10;
                const harmonic =
                  Math.sin(voiceTick + idx * 0.65) * 0.5 +
                  Math.cos(voiceTick * 1.35 - idx * 0.4) * 0.5;
                const barAmp = isVoicePlaying
                  ? Math.max(0.12, voiceEnergy * (0.68 + Math.abs(harmonic) * 0.55))
                  : 0;
                const barLen = 2.5 + barAmp * 15;
                return (
                  <line
                    key={idx}
                    x1="170"
                    y1={170 - 80}
                    x2="170"
                    y2={170 - 80 - barLen}
                    stroke={idx % 3 === 0 ? 'var(--ai-secondary)' : 'currentColor'}
                    strokeWidth={isVoicePlaying ? '2.3' : '1.45'}
                    strokeLinecap="round"
                    opacity={isVoicePlaying ? 0.58 + Math.min(0.42, barAmp * 0.5) : 0.26}
                    transform={`rotate(${angleDeg} 170 170)`}
                  />
                );
              })}
            </g>

            {/* Circular Progress Arc during Phase 03 & Phase 07 */}
            {(phase === 3 || phase === 7) && (
              <circle
                className="ai-ring-progress"
                cx="170"
                cy="170"
                r="138"
                stroke="currentColor"
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 138}
                strokeDashoffset={
                  2 * Math.PI * 138 * (1 - (phase === 3 ? processingPct : initPct) / 100)
                }
                transform="rotate(-90 170 170)"
              />
            )}
          </svg>

          {/* Expanding Hexagonal Shockwaves on Phase 06 Chain Shatter! */}
          {phase === 6 && lockUnlocked && (
            <>
              <div className="ai-hex-shockwave" aria-hidden="true" />
              <div className="ai-hex-shockwave delay" aria-hidden="true" />
            </>
          )}

          {/* Radial Energy Pulse Wave */}
          <div className="ai-core-pulse-wave" />
          <div className="ai-core-pulse-wave delay" />

          {/* Central AI Emblem Orb — 100% Razor-Sharp TVP Trophy (Zero ghost blur, zero overlap) */}
          <div ref={coreNucleusRef} className="ai-core-nucleus">
            <img
              src="/images/tvp-logo.jpg"
              alt="TVP AI Core"
              className="ai-core-logo-img"
            />

            {/* Phase 04 Checkmark Overlay */}
            {phase === 4 && (
              <div className="ai-core-status-badge success">
                <svg viewBox="0 0 52 52" className="ai-checkmark-svg">
                  <path
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="4.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M14 27 l8 8 l16 -16"
                  />
                </svg>
              </div>
            )}

            {/* Phase 06 Unsealed Geometric Hex Emblem (Replaces old emoji lock) */}
            {phase === 6 && lockUnlocked && (
              <div className="ai-core-status-badge unsealed">
                <svg viewBox="0 0 64 64" className="ai-unseal-svg" aria-hidden="true">
                  <polygon
                    points="32,6 54,19 54,45 32,58 10,45 10,19"
                    fill="rgba(255,42,75,0.22)"
                    stroke="#fef08a"
                    strokeWidth="2.5"
                  />
                  <path
                    d="M21 33 L29 41 L44 23"
                    fill="none"
                    stroke="#ffffff"
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
            )}
          </div>

          {/* PHASE 06 ONLY: 8 FULL-VIEWPORT CHAINS SHOOTING IN FROM ALL CORNERS/EDGES -> CLAMPING -> SHATTERING! */}
          {phase === 6 && chainStage !== 'IDLE' && (
            <svg
              className="ai-fullscreen-chains-svg"
              viewBox="-800 -500 1600 1000"
              fill="none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="aiChainMetalFg" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor={chainStage === 'BINDING' ? '#bae6fd' : '#fef08a'} />
                  <stop offset="45%" stopColor={chainStage === 'BINDING' ? '#38bdf8' : '#ff2a4b'} />
                  <stop offset="100%" stopColor={chainStage === 'BINDING' ? '#312e81' : '#7f1d1d'} />
                </linearGradient>
              </defs>

              <g
                className={[
                  'ai-viewport-chains-group',
                  chainStage === 'BINDING' ? 'stage-binding' : '',
                  chainStage === 'TENSION' ? 'stage-tension' : '',
                  chainStage === 'SHATTERED' ? 'stage-shattered' : '',
                ].join(' ')}
              >
                {VIEWPORT_SEAL_CHAINS.map((ch) => (
                  <g key={ch.id} transform={`rotate(${ch.angleDeg})`}>
                    <g
                      className="ai-vp-chain-strand"
                      style={
                        {
                          '--bind-delay': `${ch.bindDelayMs}ms`,
                          '--shatter-delay': `${ch.shatterDelayMs}ms`,
                          '--shatter-rot': `${ch.shatterRot}deg`,
                        } as React.CSSProperties
                      }
                    >
                      {/* Hexagonal Clamp Shackle locking onto the AI Core ring/hex node */}
                      <g className="ai-chain-clamp-head">
                        <polygon
                          points={buildHexPoints(ch.clampR, 0, 12.5, 0)}
                          fill="#080d1d"
                          stroke={chainStage === 'BINDING' ? '#7dd3fc' : '#fef08a'}
                          strokeWidth="2.2"
                        />
                        <circle
                          cx={ch.clampR}
                          cy="0"
                          r="4"
                          fill={chainStage === 'BINDING' ? '#38bdf8' : '#ff2a4b'}
                        />
                        {/* Clamp Lock Impact Ring */}
                        <polygon
                          className="ai-clamp-impact-ring"
                          points={buildHexPoints(ch.clampR, 0, 18, 0)}
                          fill="none"
                          stroke="#fef08a"
                          strokeWidth="1.5"
                        />
                      </g>

                      {/* 28 Interlocking Metallic/Laser Chain Links extending past all viewport corners/edges */}
                      {Array.from({ length: 28 }).map((_, lIdx) => {
                        const lx = ch.clampR + 12 + lIdx * 28;
                        const isWide = lIdx % 2 === 0;
                        return (
                          <g key={lIdx}>
                            <rect
                              x={lx}
                              y={isWide ? -6.2 : -3.8}
                              width="24"
                              height={isWide ? 12.4 : 7.6}
                              rx={isWide ? 5.6 : 3.5}
                              fill="rgba(7, 12, 24, 0.9)"
                              stroke="url(#aiChainMetalFg)"
                              strokeWidth={isWide ? '2.6' : '1.9'}
                            />
                            <line
                              x1={lx + 5}
                              y1="0"
                              x2={lx + 19}
                              y2="0"
                              stroke={chainStage === 'BINDING' ? '#7dd3fc' : '#fef08a'}
                              strokeWidth="1.2"
                              opacity="0.82"
                            />
                          </g>
                        );
                      })}
                    </g>
                  </g>
                ))}

                {/* Central Interlocking Hex Seal Medallion (Appears on Clamp -> Cracks -> Bursts!) */}
                {(chainStage === 'TENSION' || chainStage === 'SHATTERED') && (
                  <g
                    className={`ai-chain-center-seal ${
                      chainStage === 'SHATTERED' ? 'is-broken' : 'is-cracking'
                    }`}
                  >
                    <polygon
                      points={buildHexPoints(0, 0, 38, -90)}
                      fill="rgba(12, 16, 32, 0.9)"
                      stroke="#fef08a"
                      strokeWidth="2.5"
                    />
                    <path
                      d="M0 -34 L-6 -14 L7 -2 L-8 16 L0 34 M-30 -9 L-8 -2 L16 -10 L32 6"
                      stroke="#ffffff"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                  </g>
                )}

                {/* 20 Radiant Chain-Shatter Crystal Sparks bursting outward on Beat 3! */}
                {chainStage === 'SHATTERED' && (
                  <g className="ai-chain-shatter-sparks">
                    {Array.from({ length: 20 }).map((_, sIdx) => {
                      const rad = (sIdx * 18 * Math.PI) / 180;
                      const dist = 140 + (sIdx % 4) * 58;
                      return (
                        <polygon
                          key={sIdx}
                          className="ai-vp-shatter-spark"
                          points={buildHexPoints(0, 0, sIdx % 2 === 0 ? 5.8 : 3.8, -90)}
                          fill={sIdx % 3 === 0 ? '#fef08a' : sIdx % 2 === 0 ? '#ff2a4b' : '#ffffff'}
                          style={
                            {
                              '--spark-dx': `${(Math.cos(rad) * dist).toFixed(1)}px`,
                              '--spark-dy': `${(Math.sin(rad) * dist).toFixed(1)}px`,
                              animationDelay: `${(sIdx % 5) * 32}ms`,
                            } as React.CSSProperties
                          }
                        />
                      );
                    })}
                  </g>
                )}
              </g>
            </svg>
          )}
        </div>

        {/* VIETNAMESE SUBTITLE HUD (Waveform is now unified into the 360° Radial Ring around the AI Core) */}
        <div
          className="ai-dialogue-hud"
          style={{ '--voice-energy': voiceEnergy.toFixed(3) } as React.CSSProperties}
        >
          <div className="ai-dialogue-lines" key={phase}>
            <div className="ai-vi-line">{currentDialogue.vi}</div>
          </div>
        </div>

        {/* =============================================================== */}
        {/* DYNAMIC STAGE BODY: ONLY PHASE 02 USES A GLASS FORM BOX;        */}
        {/* ALL OTHER PHASES RENDER FLOATING HOLOGRAPHIC HUD TELEMETRY      */}
        {/* SO THE AI CORE REMAINS THE ABSOLUTE VISUAL CENTERPIECE          */}
        {/* =============================================================== */}
        <div className="ai-phase-panel-slot">
          {/* PHASE 01: SYSTEM GREETING (Frameless Floating Telemetry Caption) */}
          {phase === 1 && (
            <div className="ai-frameless-hud phase-01-hud">
              <div className="ai-hud-divider-line" />
              <div className="ai-hud-float-title">{currentDialogue.title}</div>
              <div className="ai-hud-float-sub font-mono">{currentDialogue.subtitle}</div>
            </div>
          )}

          {/* PHASE 02: IDENTITY VERIFICATION (THE ONLY GLASSMORPHISM FORM CARD) */}
          {phase === 2 && (
            <div className="ai-phase-card phase-02-verification-card">
              <div className="ai-card-scanline" />
              <div className="ai-verify-header">
                <div>
                  <h2 className="ai-phase-headline">{currentDialogue.title}</h2>
                  <p className="ai-phase-sub">{currentDialogue.subtitle}</p>
                </div>
                <div className="ai-auth-mode-switch">
                  {devBypassAllowed && (
                    <button
                      type="button"
                      className={`ai-mode-tab ${authMode === 'passkey' ? 'active' : ''}`}
                      onClick={() => {
                        playClickPulse();
                        setAuthMode('passkey');
                        setAuthError(null);
                      }}
                    >
                      ⚡ Master Passkey (Dev)
                    </button>
                  )}
                  <button
                    type="button"
                    className={`ai-mode-tab ${authMode === 'credentials' ? 'active' : ''}`}
                    onClick={() => {
                      playClickPulse();
                      setAuthMode('credentials');
                      setAuthError(null);
                    }}
                  >
                    🔐 Tài Khoản & MFA
                  </button>
                </div>
              </div>

              {authError && (
                <div className="ai-verify-error">
                  <span>⚠️ {authError}</span>
                </div>
              )}

              {authMode === 'passkey' ? (
                <div className="ai-passkey-box">
                  <div className="ai-biometric-preview">
                    <div className="bio-avatar">HN</div>
                    <div className="bio-info">
                      <span className="bio-tag font-mono">REGISTERED MASTER IDENTITY</span>
                      <strong>Hoàng Nam (Super Admin • Tier-0)</strong>
                      <span className="bio-sub font-mono">FIDO2 Passkey • Hardware Security Key Ready</span>
                    </div>
                  </div>

                  {/* Role / Clearance Permission Selector */}
                  <div className="ai-field">
                    <label>CHỌN CẤP PHÂN QUYỀN TRUY CẬP (ACCESS CLEARANCE ROLE)</label>
                    <select
                      value={clearanceRole}
                      onChange={(e) => setClearanceRole(e.target.value as AdminClearanceRole)}
                    >
                      <option value="SUPREME_MASTER">👑 SUPREME MASTER (Toàn quyền hệ thống • 9 Phân hệ)</option>
                      <option value="TREASURY_STAFF">💎 TREASURY & LEDGER (Kho bạc, Sổ cái kép & Mùa giải)</option>
                      <option value="OPERATOR_REVIEWER">🛡️ ARBITRATION & REFEREE (Phê duyệt giải, Tranh chấp L2 & Trọng tài)</option>
                      <option value="RULES_ADMIN">📜 GOVERNANCE & COMPLIANCE (Nội quy SHA-256 & Pháp chế)</option>
                    </select>
                  </div>

                  <button
                    type="button"
                    className="ai-verify-submit-btn pulse-glow"
                    onMouseEnter={playHoverTick}
                    onClick={() => handleStartVerification()}
                  >
                    <span>🛡️ XÁC MINH DANH TÍNH MASTER (VERIFY IDENTITY)</span>
                  </button>
                </div>
              ) : (
                <form onSubmit={handleStartVerification} className="ai-credentials-form">
                  <div className="ai-form-row">
                    <div className="ai-field">
                      <label>EMAIL QUẢN TRỊ VIÊN</label>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="admin@tournament.local"
                      />
                    </div>
                    <div className="ai-field">
                      <label>MẬT KHẨU</label>
                      <input
                        type="password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••••••"
                      />
                    </div>
                  </div>
                  <div className="ai-form-row">
                    <div className="ai-field">
                      <label>PHẠM VI QUYỀN MFA</label>
                      <select
                        value={mfaScope}
                        onChange={(e) => setMfaScope(e.target.value as AdminMfaScope)}
                      >
                        <option value="STAFF">STAFF (Finance & Season)</option>
                        <option value="OPERATOR_REVIEWER">OPERATOR_REVIEWER</option>
                        <option value="RULES_ADMIN">RULES_ADMIN</option>
                      </select>
                    </div>
                    <div className="ai-field">
                      <label>MÃ TOTP 6 SỐ</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={mfaCode}
                        onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ''))}
                        placeholder="123456"
                        className="font-mono"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="ai-verify-submit-btn pulse-glow"
                    onMouseEnter={playHoverTick}
                  >
                    <span>🔐 GỬI THÔNG TIN XÁC THỰC (AUTHENTICATE)</span>
                  </button>
                </form>
              )}
            </div>
          )}

          {/* PHASE 03: AUTHENTICATION PROCESSING (Frameless Laser Line & Inline Ticker) */}
          {phase === 3 && (
            <div className="ai-frameless-hud phase-03-hud">
              <div className="ai-hud-float-title">{currentDialogue.title}</div>
              <div className="ai-hud-laser-progress">
                <div className="ai-hud-laser-fill" style={{ width: `${processingPct}%` }} />
              </div>
              <div className="ai-hud-inline-steps font-mono">
                {PROCESSING_LOGS.map((item, idx) => (
                  <span
                    key={item}
                    className={`ai-hud-step-token ${
                      idx < processingStep
                        ? 'done'
                        : idx === processingStep
                          ? 'active'
                          : 'pending'
                    }`}
                  >
                    {idx < processingStep ? '✓' : idx === processingStep ? '◉' : '○'} {item}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* PHASE 04: AUTHENTICATION COMPLETED (Frameless Emerald Aura) */}
          {phase === 4 && (
            <div className="ai-frameless-hud phase-04-hud">
              <div className="ai-hud-divider-line emerald" />
              <div className="ai-hud-float-title emerald">{currentDialogue.title}</div>
              <div className="ai-hud-float-sub font-mono">{currentDialogue.subtitle}</div>
            </div>
          )}

          {/* PHASE 05: IDENTITY CONFIRMED (Sleek Floating Bracket Signature, No Heavy Box) */}
          {phase === 5 && (
            <div className="ai-frameless-hud phase-05-hud">
              <div className="ai-hud-float-title">{currentDialogue.title}</div>
              <div className="ai-holo-signature-strip">
                <span className="holo-bracket font-mono">[</span>
                <span className="holo-sig-badge font-mono">HN</span>
                <span className="holo-sig-name">{verifiedMasterName}</span>
                <span className="holo-sig-sep">•</span>
                <span className="holo-sig-role font-mono">{verifiedMasterRole}</span>
                <span className="holo-sig-ok font-mono">✓ VERIFIED</span>
                <span className="holo-bracket font-mono">]</span>
              </div>
            </div>
          )}

          {/* PHASE 06: ACCESS GRANTED (Frameless Radial Tags) */}
          {phase === 6 && (
            <div className="ai-frameless-hud phase-06-hud">
              <div className="ai-hud-divider-line crimson" />
              <div className="ai-hud-float-title crimson">{currentDialogue.title}</div>
              <div className="ai-hud-minimal-tags font-mono">
                <span>DOUBLE-ENTRY LEDGER</span>
                <i>•</i>
                <span>L2 ARBITRATION</span>
                <i>•</i>
                <span>MAKER-CHECKER</span>
              </div>
            </div>
          )}

          {/* PHASE 07: SYSTEM INITIALIZATION (Frameless Orbital Node Stream) */}
          {phase === 7 && (
            <div className="ai-frameless-hud phase-07-hud">
              <div className="ai-hud-float-title crimson">
                {currentDialogue.title}{' '}
                <span className="ai-hud-pct-inline font-mono">{initPct}%</span>
              </div>
              <div className="ai-hud-laser-progress crimson">
                <div className="ai-hud-laser-fill" style={{ width: `${initPct}%` }} />
              </div>
              <div className="ai-hud-orbital-nodes font-mono">
                {INITIALIZATION_MODULES.map((m, idx) => {
                  const isDone = idx <= initStep;
                  const isCurrent = idx === initStep;
                  return (
                    <span
                      key={m.id}
                      className={`ai-orbital-node-pill ${
                        isCurrent ? 'current' : isDone ? 'online' : 'waiting'
                      }`}
                    >
                      <i>{isDone ? '●' : '○'}</i> {m.text}
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          {/* PHASE 08: MASTER WELCOME (Cinematic Floating Title Over the Core) */}
          {phase === 8 && (
            <div className="ai-frameless-hud phase-08-hud">
              <div className="ai-welcome-eyebrow font-mono">TVP COMMAND OS // ONLINE</div>
              <h1 className="ai-welcome-title">WELCOME BACK</h1>
              <div className="ai-welcome-master">
                MASTER • <span>{verifiedMasterName}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
