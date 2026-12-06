'use client';

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { adminFetchJson } from '../../lib/api-client';
import { playApprovalChime, playClickPulse } from '../../lib/tactical-sfx';
import {
  buildCircadianCareNotice,
  buildDefaultExecutiveBriefing,
  buildMikaSpontaneousDialogue,
  getAdminFavoriteTab,
  getMikaActiveTab,
  getMikaPreferences,
  getTodayDoneTaskIds,
  loadMikaRuntimeSnapshot,
  markCareSlotSeenToday,
  MIKA_SLASH_COMMANDS,
  requestMikaNavigateTab,
  resolveMikaTerm,
  runOfflineMikaBrain,
  saveMikaRuntimeSnapshot,
  subscribeMikaEvents,
  subscribeMikaPreferences,
  toggleTodayDoneTaskId,
  updateMikaPreferences,
  type CircadianCareNotice,
  type MikaActionProposal,
  type MikaAnimationKey,
  type MikaBubbleStyle,
  type MikaExecutiveBriefing,
  type MikaPointTarget,
  type MikaPreferences,
} from '../../lib/mika-store';
import {
  MIKA_CLIPS,
  mapMoodToClip,
  resolveCursorGazePose,
  resolveJumpFrame,
  type MikaClipName,
  type MikaPosture,
} from './mika-animator';

interface SpriteFrame {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface SpriteManifest {
  image: string;
  width: number;
  height: number;
  animations: Record<
    MikaAnimationKey,
    { row: number; fps: number; frameCount: number; frames: SpriteFrame[] }
  >;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  time: string;
  providerBadge?: string;
  navigationTarget?: string;
  pointTarget?: MikaPointTarget;
  actionProposal?: MikaActionProposal;
  actionStatus?: 'PENDING' | 'EXECUTING' | 'EXECUTED' | 'CANCELLED' | 'FAILED';
  actionFeedback?: string;
}

interface PlatformLedge {
  el: HTMLElement | null;
  left: number;
  right: number;
  top: number;
  width: number;
  isFloor: boolean;
}

interface HighlightBox {
  left: number;
  top: number;
  width: number;
  height: number;
  label: string;
}

interface SparkleParticle {
  id: number;
  x: number;
  y: number;
  char: string;
}

const TAB_LABELS: Record<string, string> = {
  overview: 'Tổng quan',
  accounts: 'Tài khoản & Đội tuyển',
  competition: 'Game & Định phí',
  instances: 'Phê duyệt Giải đấu',
  moderation: 'Kiểm duyệt & Tranh chấp',
  exceptions: 'Ngoại lệ & Sửa kết quả',
  operators: 'Trọng tài & Uy tín',
  finance: 'Tài chính & Duyệt Nạp V',
  engagement: 'Mùa giải & Sự kiện',
  comms: 'Thông báo & Hỗ trợ',
  compliance: 'Pháp chế & Kiểm toán',
  settings: 'Cài đặt Hệ thống',
};

const QUICK_PROMPTS = [
  { label: '📊 Tóm tắt việc gấp', prompt: 'Mika tóm tắt các việc cần duyệt hôm nay' },
  { label: '💳 Duyệt nạp V 24h', prompt: 'Kiểm tra hàng đợi nạp V SLA 24h' },
  { label: '👉 Chỉ chỗ nạp V', prompt: 'Chỉ giúp anh chỗ duyệt nạp V ở đâu' },
  { label: '📣 Soạn thông báo', prompt: 'Soạn thông báo bảo trì hệ thống tối nay lúc 23:30 dự kiến 15 phút' },
  { label: '⚖️ Đối soát Sổ cái', prompt: 'Chạy kiểm tra đối soát cân bằng Sổ cái kép' },
  { label: '📜 Kiểm toán', prompt: 'Chỉ chỗ xem nhật ký kiểm toán và xuất CSV' },
];

const CANVAS_W = 104;
const CANVAS_H = 104;
const FLOOR_OFFSET = 42;
const PLATFORM_SELECTORS =
  'main.admin-body .fin-kpi-card, main.admin-body .panel-card, main.admin-body .bento-card, main.admin-body .enterprise-table-scroll, main.admin-body .sub-tab-bar, main.admin-body .gate-card, main.admin-body .rule-card';

function getFloorY(): number {
  return (typeof window !== 'undefined' ? window.innerHeight : 800) - FLOOR_OFFSET;
}

function scanDomPlatforms(): PlatformLedge[] {
  if (typeof window === 'undefined') return [];
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const floorY = getFloorY();
  const ledges: PlatformLedge[] = [
    { el: null, left: 28, right: vw - 28, top: floorY, width: vw - 56, isFloor: true },
  ];

  const nodes = document.querySelectorAll<HTMLElement>(PLATFORM_SELECTORS);
  nodes.forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 115 || r.height < 36) return;
    if (r.top < 118 || r.top > vh - 96) return;
    if (r.right < 80 || r.left > vw - 80) return;
    const clampedLeft = Math.max(36, r.left + 12);
    const clampedRight = Math.min(vw - 36, r.right - 12);
    if (clampedRight - clampedLeft < 80) return;
    ledges.push({
      el,
      left: clampedLeft,
      right: clampedRight,
      top: r.top,
      width: clampedRight - clampedLeft,
      isFloor: false,
    });
  });

  return ledges;
}

export function MikaSecretaryWidget() {
  const [isMounted, setIsMounted] = useState(false);
  const [prefs, setPrefs] = useState<MikaPreferences>(() => getMikaPreferences());
  const [isMinimized, setIsMinimized] = useState<boolean>(() => Boolean(loadMikaRuntimeSnapshot()?.isMinimized));
  const [isChatOpen, setIsChatOpen] = useState<boolean>(() => Boolean(loadMikaRuntimeSnapshot()?.isChatOpen));
  const [panelTab, setPanelTab] = useState<'chat' | 'tasks' | 'report'>('chat');
  const [briefing, setBriefing] = useState<MikaExecutiveBriefing>(() => buildDefaultExecutiveBriefing());
  const [briefingLoading, setBriefingLoading] = useState(false);
  const [doneTaskIds, setDoneTaskIds] = useState<string[]>(() => getTodayDoneTaskIds());
  const [copiedReport, setCopiedReport] = useState(false);
  const [isListeningVoice, setIsListeningVoice] = useState(false);
  const [isDraggingUI, setIsDraggingUI] = useState(false);
  const [anchorSnap, setAnchorSnap] = useState<{ x: number; y: number }>({ x: 1100, y: 740 });
  const [highlightBox, setHighlightBox] = useState<HighlightBox | null>(null);
  const [sparkles, setSparkles] = useState<SparkleParticle[]>([]);

  const [bubbleNotice, setBubbleNotice] = useState<CircadianCareNotice | null>(null);
  const [ephemeralSpeech, setEphemeralSpeech] = useState<{ text: string; style: MikaBubbleStyle } | null>(null);
  const [typedLen, setTypedLen] = useState<number>(999);

  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    const saved = loadMikaRuntimeSnapshot()?.messages;
    if (Array.isArray(saved) && saved.length > 0) {
      return saved as unknown as ChatMessage[];
    }
    const initialPrefs = getMikaPreferences();
    const careTerm = resolveMikaTerm(initialPrefs.honorific, 'care');
    const execTerm = resolveMikaTerm(initialPrefs.honorific, 'executive');
    return [
      {
        id: 'mika-welcome',
        role: 'assistant',
        text: `Xin chào ${careTerm}! Em là Mika v2.0 — AI Thư Ký Điều Hành của ${execTerm}. Em có thể leo đậu trên các ô thẻ, chỉ chỗ thao tác, tóm tắt đơn nạp V 24h, soạn thông báo hoặc đề xuất lệnh (chỉ chạy khi được ${execTerm} bấm xác nhận).`,
        time: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
        providerBadge: 'Mika v2.0',
      },
    ];
  });
  const [inputText, setInputText] = useState('');
  const [isThinking, setIsThinking] = useState(false);

  // Refs for zero-overhead 60fps physics + sprite loop + live bubble tracking
  const actorWrapperRef = useRef<HTMLDivElement | null>(null);
  const bubbleRef = useRef<HTMLDivElement | null>(null);
  const bubbleTailDiagRef = useRef<SVGSVGElement | null>(null);
  const bubbleTailDotsRef = useRef<SVGSVGElement | null>(null);
  const bubbleTailSideRef = useRef<SVGSVGElement | null>(null);
  const bubbleActionsRef = useRef<HTMLDivElement | null>(null);
  const bubbleLeftSideRef = useRef<boolean>(true);
  const activeBubbleStyleRef = useRef<MikaBubbleStyle>('speech');
  const isBubbleHoveredRef = useRef<boolean>(false);
  const recentDialogueIdsRef = useRef<string[]>([]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const spriteImgRef = useRef<HTMLImageElement | null>(null);
  const manifestRef = useRef<SpriteManifest | null>(null);
  const chatBodyRef = useRef<HTMLDivElement | null>(null);
  const prefsRef = useRef<MikaPreferences>(prefs);
  const isChatOpenRef = useRef<boolean>(isChatOpen);
  const isThinkingRef = useRef<boolean>(isThinking);
  const isHoveringMikaRef = useRef<boolean>(false);
  const isTypingRef = useRef<boolean>(false);
  const mouseRef = useRef<{ x: number; y: number; active: boolean; lastMoveAt: number }>({
    x: 0,
    y: 0,
    active: false,
    lastMoveAt: 0,
  });
  const gazeHoldRef = useRef<{ row: MikaAnimationKey; frame: number; flip: boolean; changedAt: number } | null>(null);
  const sessionStartRef = useRef<number>(Date.now());
  const breakNudgedRef = useRef<boolean>(false);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const speechTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const snoozeUntilRef = useRef<number>(0);
  const lastDangerWarnAtRef = useRef<number>(0);
  const voiceRecRef = useRef<{ stop: () => void } | null>(null);
  const queuedHopRef = useRef<{
    targetX: number;
    targetY: number;
    targetEl: HTMLElement | null;
    finishClip: MikaClipName;
    facingOverride?: 1 | -1;
  } | null>(null);

  const physRef = useRef<{
    x: number;
    y: number;
    vx: number;
    vy: number;
    facing: 1 | -1;
    lastFacingChangeAt: number;
    posture: MikaPosture;
    mode: 'IDLE' | 'WALKING' | 'JUMPING' | 'FALLING' | 'DRAGGING';
    clip: MikaClipName;
    clipStepIdx: number;
    clipStepStartedAt: number;
    clipLockUntil: number;
    nextDecisionAt: number;
    lastHoverGreetAt: number;
    walkTargetX: number;
    jumpStartX: number;
    jumpStartY: number;
    jumpEndX: number;
    jumpEndY: number;
    jumpArcH: number;
    jumpProgress: number;
    jumpDuration: number;
    jumpTargetEl: HTMLElement | null;
    jumpFinishClip: MikaClipName;
    perchedEl: HTMLElement | null;
    squashUntil: number;
  }>({
    x: 1120,
    y: 740,
    vx: 0,
    vy: 0,
    facing: -1,
    lastFacingChangeAt: 0,
    posture: 'STANDING',
    mode: 'IDLE',
    clip: 'wave_double',
    clipStepIdx: 0,
    clipStepStartedAt: 0,
    clipLockUntil: 0,
    nextDecisionAt: 0,
    lastHoverGreetAt: 0,
    walkTargetX: 1120,
    jumpStartX: 1120,
    jumpStartY: 740,
    jumpEndX: 1120,
    jumpEndY: 740,
    jumpArcH: 50,
    jumpProgress: 0,
    jumpDuration: 0.55,
    jumpTargetEl: null,
    jumpFinishClip: 'sit_calm',
    perchedEl: null,
    squashUntil: 0,
  });

  const dragRef = useRef<{
    pointerId: number | null;
    startClientX: number;
    startClientY: number;
    startMikaX: number;
    startMikaY: number;
    hasMoved: boolean;
  }>({
    pointerId: null,
    startClientX: 0,
    startClientY: 0,
    startMikaX: 0,
    startMikaY: 0,
    hasMoved: false,
  });

  // Synchronize sculpted 💬 speech bubble diagonally beside Mika's live (x, y) at 60fps (zero React re-renders!)
  const syncBubblePosition = useCallback(() => {
    const el = bubbleRef.current;
    if (!el || typeof window === 'undefined') return;
    const p = physRef.current;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const bw = el.offsetWidth || Math.min(234, vw - 24);
    const bh = el.offsetHeight || 108;

    // Pick diagonal side (top-left vs top-right) with smart edge safety + hysteresis to avoid jitter
    if (p.x > vw - bw - 34) {
      bubbleLeftSideRef.current = true;
    } else if (p.x < bw + 34) {
      bubbleLeftSideRef.current = false;
    } else if (p.x > vw * 0.6) {
      bubbleLeftSideRef.current = true;
    } else if (p.x < vw * 0.4) {
      bubbleLeftSideRef.current = false;
    }
    const onLeft = bubbleLeftSideRef.current;
    const useSide = p.y - 94 - bh < 74;
    const isThought = activeBubbleStyleRef.current === 'thought';

    // Align floating outside action buttons cleanly away from the tail / Mika's head
    if (bubbleActionsRef.current) {
      if (onLeft) {
        bubbleActionsRef.current.style.left = '14px';
        bubbleActionsRef.current.style.right = 'auto';
      } else {
        bubbleActionsRef.current.style.right = '14px';
        bubbleActionsRef.current.style.left = 'auto';
      }
    }

    if (!useSide) {
      // Classic diagonal manga/chibi speech bubble offset up-left or up-right of Mika
      const rawLeft = onLeft ? p.x - bw - 8 : p.x + 8;
      const bLeft = Math.round(Math.max(14, Math.min(vw - bw - 14, rawLeft)));
      const bTop = Math.round(Math.max(74, p.y - 94 - bh));
      el.style.transform = `translate3d(${bLeft}px, ${bTop}px, 0)`;

      if (bubbleTailDiagRef.current) {
        if (isThought) {
          bubbleTailDiagRef.current.style.display = 'none';
        } else {
          bubbleTailDiagRef.current.style.display = 'block';
          if (onLeft) {
            bubbleTailDiagRef.current.style.right = '22px';
            bubbleTailDiagRef.current.style.left = '';
            bubbleTailDiagRef.current.style.transform = '';
          } else {
            bubbleTailDiagRef.current.style.left = '22px';
            bubbleTailDiagRef.current.style.right = '';
            bubbleTailDiagRef.current.style.transform = 'scaleX(-1)';
          }
        }
      }
      if (bubbleTailDotsRef.current) {
        if (isThought) {
          bubbleTailDotsRef.current.style.display = 'block';
          if (onLeft) {
            bubbleTailDotsRef.current.style.right = '20px';
            bubbleTailDotsRef.current.style.left = '';
            bubbleTailDotsRef.current.style.transform = '';
          } else {
            bubbleTailDotsRef.current.style.left = '20px';
            bubbleTailDotsRef.current.style.right = '';
            bubbleTailDotsRef.current.style.transform = 'scaleX(-1)';
          }
        } else {
          bubbleTailDotsRef.current.style.display = 'none';
        }
      }
      if (bubbleTailSideRef.current) {
        bubbleTailSideRef.current.style.display = 'none';
      }
    } else {
      // When Mika perches near top header, float cleanly beside her head with side tail
      const rawLeft = onLeft ? p.x - bw - 50 : p.x + 50;
      const bLeft = Math.round(Math.max(14, Math.min(vw - bw - 14, rawLeft)));
      const bTop = Math.round(Math.max(74, Math.min(vh - bh - 54, p.y - 94)));
      el.style.transform = `translate3d(${bLeft}px, ${bTop}px, 0)`;

      if (bubbleTailDiagRef.current) {
        bubbleTailDiagRef.current.style.display = 'none';
      }
      if (bubbleTailDotsRef.current) {
        bubbleTailDotsRef.current.style.display = 'none';
      }
      if (bubbleTailSideRef.current) {
        bubbleTailSideRef.current.style.display = 'block';
        const tailY = Math.round(Math.max(18, Math.min(Math.max(18, bh - 34), p.y - 68 - bTop)));
        bubbleTailSideRef.current.style.top = `${tailY}px`;
        if (onLeft) {
          bubbleTailSideRef.current.style.right = '-11px';
          bubbleTailSideRef.current.style.left = '';
          bubbleTailSideRef.current.style.transform = '';
        } else {
          bubbleTailSideRef.current.style.left = '-11px';
          bubbleTailSideRef.current.style.right = '';
          bubbleTailSideRef.current.style.transform = 'scaleX(-1)';
        }
      }
    }
  }, []);

  const activeBubbleStyle: MikaBubbleStyle =
    bubbleNotice?.bubbleStyle || ephemeralSpeech?.style || 'speech';
  const activeBubbleFullText = bubbleNotice ? bubbleNotice.text : ephemeralSpeech?.text || '';
  activeBubbleStyleRef.current = activeBubbleStyle;

  // Subtle ~16ms/char comic typewriter reveal whenever a new bubble message appears
  useEffect(() => {
    if (!activeBubbleFullText) {
      setTypedLen(0);
      return;
    }
    setTypedLen(Math.min(4, activeBubbleFullText.length));
    let cur = Math.min(4, activeBubbleFullText.length);
    const timer = setInterval(() => {
      cur += 2;
      if (cur >= activeBubbleFullText.length) {
        setTypedLen(activeBubbleFullText.length);
        clearInterval(timer);
      } else {
        setTypedLen(cur);
      }
    }, 26);
    return () => clearInterval(timer);
  }, [activeBubbleFullText]);

  // Snap bubble to Mika's exact live position before first paint whenever a notice opens or updates
  useLayoutEffect(() => {
    if (!isMinimized && !isChatOpen && (bubbleNotice || ephemeralSpeech)) {
      syncBubblePosition();
    }
  }, [isMinimized, isChatOpen, bubbleNotice, ephemeralSpeech, typedLen, syncBubblePosition]);

  useEffect(() => {
    prefsRef.current = prefs;
  }, [prefs]);

  useEffect(() => {
    isChatOpenRef.current = isChatOpen;
    if (isChatOpen) {
      setAnchorSnap({ x: physRef.current.x, y: physRef.current.y });
    }
  }, [isChatOpen]);

  useEffect(() => {
    isThinkingRef.current = isThinking;
  }, [isThinking]);

  const playClip = useCallback((nextClip: MikaClipName, lockMs = 0) => {
    const p = physRef.current;
    const def = MIKA_CLIPS[nextClip];
    p.clip = nextClip;
    p.clipStepIdx = 0;
    p.clipStepStartedAt = performance.now();
    p.posture = def.posture;
    if (lockMs > 0) {
      p.clipLockUntil = performance.now() + lockMs;
    } else if (!def.loop) {
      const totalDuration = def.steps.reduce((sum, s) => sum + s.ms, 0);
      p.clipLockUntil = performance.now() + totalDuration;
    }
  }, []);

  const setMikaMood = useCallback(
    (nextMood: MikaAnimationKey, lockMs = 0) => {
      const mapped = mapMoodToClip(nextMood, physRef.current.posture);
      playClip(mapped, lockMs);
    },
    [playClip],
  );

  const spawnSparkles = useCallback((cx: number, cy: number) => {
    const chars = ['✨', '💖', '⭐', '✨'];
    const baseId = Date.now();
    const created: SparkleParticle[] = chars.map((ch, idx) => ({
      id: baseId + idx,
      x: cx + (idx - 1.5) * 20,
      y: cy - 72 - (idx % 2) * 14,
      char: ch,
    }));
    setSparkles((prev) => [...prev.slice(-8), ...created]);
    setTimeout(() => {
      setSparkles((prev) => prev.filter((s) => !created.some((c) => c.id === s.id)));
    }, 1000);
  }, []);

  const flashSpeech = useCallback(
    (text: string, anim: MikaAnimationKey, ms = 5400, style: MikaBubbleStyle = 'speech') => {
      setBubbleNotice(null);
      setEphemeralSpeech({ text, style });
      setAnchorSnap({ x: physRef.current.x, y: physRef.current.y });
      setMikaMood(anim, Math.min(ms, 2800));
      if (speechTimerRef.current) clearTimeout(speechTimerRef.current);
      const scheduleHide = (delay: number) => {
        speechTimerRef.current = setTimeout(() => {
          if (isBubbleHoveredRef.current) {
            scheduleHide(2200);
            return;
          }
          setEphemeralSpeech((curr) => (curr?.text === text ? null : curr));
        }, delay);
      };
      scheduleHide(ms);
    },
    [setMikaMood],
  );

  // Launch parabolic jump (with automatic Multi-Hop stepping stone when destination is far/high!)
  const launchParabolicJump = useCallback(
    (
      targetX: number,
      targetY: number,
      targetEl: HTMLElement | null,
      finishClip: MikaClipName = 'sit_calm',
      facingOverride?: 1 | -1,
      allowMultiHop = true,
    ) => {
      const p = physRef.current;
      const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
      const clampedX = Math.max(58, Math.min(vw - 58, targetX));
      const clampedY = Math.max(108, Math.min(getFloorY(), targetY));
      const totalDist = Math.hypot(clampedX - p.x, clampedY - p.y);

      // Multi-Hop Platformer Pathfinding: pick a stepping stone card midway if jump is long
      if (allowMultiHop && prefsRef.current.perchingEnabled && totalDist > 380) {
        const ledges = scanDomPlatforms().filter(
          (l) => !l.isFloor && l.el !== p.perchedEl && l.el !== targetEl,
        );
        const midX = (p.x + clampedX) / 2;
        const midY = (p.y + clampedY) / 2;
        const steppingStone = ledges.find((l) => {
          const lx = (l.left + l.right) / 2;
          return Math.hypot(lx - midX, l.top - midY) < 220;
        });
        if (steppingStone) {
          queuedHopRef.current = {
            targetX: clampedX,
            targetY: clampedY,
            targetEl,
            finishClip,
            facingOverride,
          };
          const hopX = Math.max(steppingStone.left + 28, Math.min(steppingStone.right - 28, midX));
          launchParabolicJump(hopX, steppingStone.top, steppingStone.el, 'land_absorb', undefined, false);
          return;
        }
      }

      if (!allowMultiHop) {
        // keeping queued hop intact for the 2nd hop
      } else {
        queuedHopRef.current = null;
      }

      p.mode = 'JUMPING';
      p.posture = 'STANDING';
      p.clipLockUntil = performance.now() + 900;
      p.jumpStartX = p.x;
      p.jumpStartY = p.y;
      p.jumpEndX = clampedX;
      p.jumpEndY = clampedY;
      p.jumpTargetEl = targetEl;
      p.jumpFinishClip = finishClip;
      p.jumpProgress = 0;
      p.jumpDuration = Math.min(0.72, Math.max(0.38, totalDist / 640 + 0.32));
      p.jumpArcH = Math.min(115, Math.max(44, Math.abs(clampedY - p.y) * 0.4 + 44));
      if (facingOverride) {
        p.facing = facingOverride;
      } else if (Math.abs(clampedX - p.x) > 10) {
        p.facing = clampedX >= p.x ? 1 : -1;
      }
    },
    [],
  );

  const refreshExecutiveBriefing = useCallback(async () => {
    setBriefingLoading(true);
    try {
      const res = await adminFetchJson<{ data?: MikaExecutiveBriefing }>('/admin/assistant/briefing');
      if (res.ok && res.data?.data) {
        setBriefing(res.data.data);
      } else {
        setBriefing(buildDefaultExecutiveBriefing());
      }
    } finally {
      setBriefingLoading(false);
    }
  }, []);

  const speakVietnamese = useCallback((text: string) => {
    if (!prefsRef.current.voiceTtsEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text.replace(/[#*_`]/g, '').slice(0, 260));
      utter.lang = 'vi-VN';
      utter.rate = 1.05;
      utter.pitch = 1.1;
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore unsupported TTS
    }
  }, []);

  // Jump onto a target DOM element and highlight it with a tactical pointer ring
  const pointAtTarget = useCallback(
    (target: MikaPointTarget, customSpeech?: string) => {
      const executePoint = () => {
        const el = document.querySelector<HTMLElement>(target.selector);
        if (!el) return;
        const rect = el.getBoundingClientRect();
        if (rect.top < 80 || rect.bottom > window.innerHeight - 60) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        setTimeout(() => {
          const r = el.getBoundingClientRect();
          if (r.width < 10 || r.height < 10) return;

          setHighlightBox({
            left: Math.max(6, r.left - 4),
            top: Math.max(6, r.top - 4),
            width: r.width + 8,
            height: r.height + 8,
            label: `👇 ${target.label}`,
          });

          if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
          highlightTimerRef.current = setTimeout(() => setHighlightBox(null), 5500);

          // Perch Mika right near the right/center top edge of the target element & extend presenting hand!
          const standX = Math.max(64, Math.min(window.innerWidth - 64, r.left + Math.min(r.width * 0.78, r.width - 28)));
          const standY = Math.max(116, Math.min(getFloorY(), r.top));
          const faceDir: 1 | -1 = standX >= r.left + r.width / 2 ? -1 : 1;
          launchParabolicJump(standX, standY, el, 'present_point', faceDir);

          if (customSpeech) {
            setTimeout(() => flashSpeech(customSpeech, 'wave_greet', 5200), 550);
          }
        }, 280);
      };

      if (target.tab && target.tab !== getMikaActiveTab()) {
        requestMikaNavigateTab(target.tab);
        setTimeout(executePoint, 320);
      } else {
        executePoint();
      }
    },
    [launchParabolicJump, flashSpeech],
  );

  // Persist open/minimized/messages/position in sessionStorage so even full route/page reloads never disrupt Mika
  useEffect(() => {
    if (!isMounted) return;
    saveMikaRuntimeSnapshot({
      isMinimized,
      isChatOpen,
      x: physRef.current.x,
      y: physRef.current.y,
      facing: physRef.current.facing,
      messages: messages.slice(-30) as unknown as Array<Record<string, unknown>>,
    });
  }, [isMounted, isMinimized, isChatOpen, anchorSnap, messages]);

  // Initialize mount ONCE (completely independent of activeTab / page route switches!)
  useEffect(() => {
    setIsMounted(true);
    const saved = loadMikaRuntimeSnapshot();
    const defaultX = Math.max(80, window.innerWidth - 78);
    const defaultY = getFloorY();
    const startX =
      typeof saved?.x === 'number' && Number.isFinite(saved.x)
        ? Math.max(58, Math.min(window.innerWidth - 58, saved.x))
        : defaultX;
    const startY =
      typeof saved?.y === 'number' && Number.isFinite(saved.y)
        ? Math.max(108, Math.min(defaultY, saved.y))
        : defaultY;
    physRef.current.x = startX;
    physRef.current.y = startY;
    if (saved?.facing === 1 || saved?.facing === -1) {
      physRef.current.facing = saved.facing;
    }
    physRef.current.nextDecisionAt = performance.now() + 3400;
    setAnchorSnap({ x: startX, y: startY });

    const unsubPrefs = subscribeMikaPreferences((next) => {
      setPrefs(next);
      // When DND turned on, smoothly return to home corner and sit peacefully
      if (next.dndMode) {
        setBubbleNotice(null);
        launchParabolicJump(window.innerWidth - 78, getFloorY(), null, 'sit_calm', -1);
      }
    });

    const unsubEvents = subscribeMikaEvents((ev) => {
      if (!prefsRef.current.enabled) return;
      if (ev.type === 'CELEBRATE') {
        const p = physRef.current;
        launchParabolicJump(p.x, p.y, p.perchedEl, 'polite_bow');
        spawnSparkles(p.x, p.y);
        if (!prefsRef.current.dndMode) {
          flashSpeech(ev.message, 'sit_happy', 5000, 'cheer');
        }
      } else if (ev.type === 'WARN_ALERT') {
        playClip('shy_warn');
        if (!prefsRef.current.dndMode) {
          flashSpeech(ev.message, 'bow_shy', 6200, 'alert');
        }
      } else if (ev.type === 'POINT_TO') {
        pointAtTarget(ev.target, ev.message);
      }
    });

    adminFetchJson<{ data?: Partial<MikaPreferences> }>('/admin/assistant/config').then((res) => {
      if (res.ok && res.data?.data) {
        updateMikaPreferences(res.data.data);
      }
    });
    void refreshExecutiveBriefing();

    return () => {
      unsubPrefs();
      unsubEvents();
    };
  }, [launchParabolicJump, spawnSparkles, flashSpeech, setMikaMood, playClip, pointAtTarget, refreshExecutiveBriefing]);

  // Passive mouse tracking (0 React re-renders!) + Window resize clamping
  useEffect(() => {
    if (!isMounted) return;
    const onMouseMove = (e: MouseEvent) => {
      mouseRef.current = { x: e.clientX, y: e.clientY, active: true, lastMoveAt: performance.now() };
    };
    const onResize = () => {
      const p = physRef.current;
      p.x = Math.max(58, Math.min(window.innerWidth - 58, p.x));
      if (!p.perchedEl) {
        p.y = getFloorY();
      }
      setAnchorSnap({ x: p.x, y: p.y });
    };
    window.addEventListener('mousemove', onMouseMove, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('resize', onResize);
    };
  }, [isMounted]);

  // Load sprite sheet PNG + JSON manifest
  useEffect(() => {
    if (!isMounted) return;
    let alive = true;
    Promise.all([
      fetch('/mascot/tvp-chibi-spritesheet.json').then((r) => r.json() as Promise<SpriteManifest>),
      new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = '/mascot/tvp-chibi-spritesheet.png';
      }),
    ])
      .then(([manifest, img]) => {
        if (!alive) return;
        manifestRef.current = manifest;
        spriteImgRef.current = img;
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [isMounted]);

  // Master 60fps Physics + Keyframe Clip Sequencer + Damped Directional Gaze Loop
  useEffect(() => {
    if (!isMounted || !prefs.enabled || isMinimized) return;

    let rafId = 0;
    let prevTs = performance.now();
    let lastDrawnKey = '';

    const setClipInternal = (p: typeof physRef.current, clipName: MikaClipName, now: number, lockMs = 0) => {
      if (p.clip === clipName && lockMs === 0) return;
      const def = MIKA_CLIPS[clipName];
      p.clip = clipName;
      p.clipStepIdx = 0;
      p.clipStepStartedAt = now;
      p.posture = def.posture;
      if (lockMs > 0) {
        p.clipLockUntil = now + lockMs;
      } else if (!def.loop) {
        const total = def.steps.reduce((acc, s) => acc + s.ms, 0);
        p.clipLockUntil = now + total;
      }
    };

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (now - prevTs) / 1000));
      prevTs = now;

      const p = physRef.current;
      const curPrefs = prefsRef.current;
      const vw = window.innerWidth;
      const floorY = getFloorY();

      // 1. Track perched DOM element if scrolling/layout moved it
      if (p.perchedEl && (p.mode === 'IDLE' || p.mode === 'WALKING')) {
        if (!document.body.contains(p.perchedEl)) {
          p.perchedEl = null;
          p.mode = 'FALLING';
          p.vy = 0;
        } else {
          const r = p.perchedEl.getBoundingClientRect();
          const offscreen = r.width < 40 || r.height < 16 || r.top < 96 || r.top > floorY + 6;
          if (offscreen) {
            p.perchedEl = null;
            p.mode = 'FALLING';
            p.vy = 0;
          } else {
            p.y = r.top;
            const minX = Math.max(58, r.left + 22);
            const maxX = Math.min(vw - 58, r.right - 22);
            if (p.mode === 'IDLE') {
              p.x = Math.max(minX, Math.min(maxX, p.x));
            }
          }
        }
      }

      // 2. Physics state machine
      if (p.mode === 'JUMPING') {
        p.jumpProgress = Math.min(1, p.jumpProgress + dt / p.jumpDuration);
        const t = p.jumpProgress;
        const inv = 1 - t;
        const midY = Math.min(p.jumpStartY, p.jumpEndY) - p.jumpArcH;
        p.x = p.jumpStartX + (p.jumpEndX - p.jumpStartX) * t;
        p.y = inv * inv * p.jumpStartY + 2 * inv * t * midY + t * t * p.jumpEndY;

        if (t >= 1) {
          p.x = p.jumpEndX;
          p.y = p.jumpEndY;
          p.perchedEl = p.jumpTargetEl;
          p.mode = 'IDLE';
          p.squashUntil = now + 210;
          setClipInternal(p, p.jumpFinishClip, now);
          setAnchorSnap({ x: p.x, y: p.y });

          // Chain 2nd hop automatically if Multi-Hop stepping stone was used!
          if (queuedHopRef.current) {
            const nextHop = queuedHopRef.current;
            queuedHopRef.current = null;
            setTimeout(() => {
              launchParabolicJump(
                nextHop.targetX,
                nextHop.targetY,
                nextHop.targetEl,
                nextHop.finishClip,
                nextHop.facingOverride,
                false,
              );
            }, 135);
          } else {
            p.nextDecisionAt = now + 9500 + Math.random() * 6000;
          }
        }
      } else if (p.mode === 'FALLING') {
        const prevY = p.y;
        p.vy = Math.min(1100, p.vy + 1650 * dt);
        p.y += p.vy * dt;

        let landed = false;
        if (curPrefs.perchingEnabled) {
          const ledges = scanDomPlatforms();
          for (const ledge of ledges) {
            if (
              !ledge.isFloor &&
              p.x >= ledge.left + 10 &&
              p.x <= ledge.right - 10 &&
              prevY <= ledge.top + 8 &&
              p.y >= ledge.top
            ) {
              p.y = ledge.top;
              p.vy = 0;
              p.perchedEl = ledge.el;
              p.mode = 'IDLE';
              p.squashUntil = now + 210;
              setClipInternal(p, 'sit_calm', now);
              p.nextDecisionAt = now + 10000 + Math.random() * 5000;
              setAnchorSnap({ x: p.x, y: p.y });
              landed = true;
              break;
            }
          }
        }

        if (!landed && p.y >= floorY) {
          p.y = floorY;
          p.vy = 0;
          p.perchedEl = null;
          p.mode = 'IDLE';
          p.squashUntil = now + 210;
          setClipInternal(p, 'land_absorb', now);
          p.nextDecisionAt = now + 7500 + Math.random() * 4500;
          setAnchorSnap({ x: p.x, y: p.y });
        }
      } else if (p.mode === 'WALKING') {
        const speed = 82; // crisp px/sec matching 8-frame run stride
        const dx = p.walkTargetX - p.x;
        if (Math.abs(dx) <= speed * dt + 2) {
          p.x = p.walkTargetX;
          p.mode = 'IDLE';
          setClipInternal(p, Math.random() < 0.65 ? 'sit_calm' : 'stand_calm', now);
          p.nextDecisionAt = now + 9500 + Math.random() * 6500;
          setAnchorSnap({ x: p.x, y: p.y });
        } else {
          const dir: 1 | -1 = dx > 0 ? 1 : -1;
          p.facing = dir;
          p.x += dir * speed * dt;
          setClipInternal(p, dir === 1 ? 'run_right' : 'run_left', now);
        }
      } else if (p.mode === 'IDLE') {
        if (!p.perchedEl && Math.abs(p.y - floorY) > 1) {
          p.y = floorY;
        }

        const isUnlocked = now >= p.clipLockUntil;
        const hour = new Date().getHours();
        const isLateNight = hour >= 23 || hour < 5;

        // 3. Priority reactive states (thinking -> typing -> gentle once-per-hover wave)
        if (isThinkingRef.current) {
          setClipInternal(p, 'sit_thinking', now);
        } else if (isTypingRef.current && isChatOpenRef.current) {
          setClipInternal(p, 'sit_listen', now);
        } else if (isHoveringMikaRef.current && isUnlocked && now - p.lastHoverGreetAt > 4200) {
          p.lastHoverGreetAt = now;
          setClipInternal(p, p.posture === 'SITTING' ? 'sit_happy_joy' : 'wave_double', now);
        } else if (isUnlocked) {
          // If a one-shot clip finished, settle calmly in matching posture!
          const curDef = MIKA_CLIPS[p.clip];
          if (!curDef.loop) {
            setClipInternal(
              p,
              isLateNight ? 'sit_sleepy' : p.posture === 'SITTING' ? 'sit_calm' : 'stand_calm',
              now,
            );
          }

          // 4. Unhurried, Natural Autonomous Behavior Chain (9-16s calm holds!)
          if (
            now >= p.nextDecisionAt &&
            !isThinkingRef.current &&
            !isChatOpenRef.current &&
            !isHoveringMikaRef.current &&
            !curPrefs.dndMode
          ) {
            if (isLateNight) {
              setClipInternal(p, 'sit_sleepy', now);
              p.nextDecisionAt = now + 16000;
            } else {
              const roll = Math.random();
              // 26%: Parabolic hop onto a visible DOM KPI card / panel ledge
              if (curPrefs.perchingEnabled && roll < 0.26) {
                const ledges = scanDomPlatforms().filter((l) => !l.isFloor && l.el !== p.perchedEl);
                if (ledges.length > 0) {
                  const nearby = ledges.filter((l) => Math.hypot((l.left + l.right) / 2 - p.x, l.top - p.y) < 580);
                  const pool = nearby.length > 0 ? nearby : ledges;
                  const chosen = pool[Math.floor(Math.random() * pool.length)];
                  const landX = chosen.left + 28 + Math.random() * Math.max(10, chosen.width - 56);
                  launchParabolicJump(landX, chosen.top, chosen.el, 'sit_calm');
                } else {
                  p.nextDecisionAt = now + 8000;
                }
              }
              // 16% when perched: hop smoothly back down to the bottom Ticker bar
              else if (p.perchedEl && roll < 0.42) {
                const targetFloorX = Math.max(90, Math.min(vw - 80, p.x + (Math.random() - 0.5) * 180));
                launchParabolicJump(targetFloorX, floorY, null, 'stand_calm');
              }
              // 22%: Calm stroll along current surface (floor OR wide perched card)
              else if (curPrefs.patrolEnabled && roll < 0.64) {
                let minX = 80;
                let maxX = vw - 74;
                if (p.perchedEl) {
                  const r = p.perchedEl.getBoundingClientRect();
                  minX = Math.max(58, r.left + 26);
                  maxX = Math.min(vw - 58, r.right - 26);
                }
                if (maxX - minX > 85) {
                  const step = (Math.random() < 0.5 ? -1 : 1) * (70 + Math.random() * 115);
                  p.walkTargetX = Math.max(minX, Math.min(maxX, p.x + step));
                  if (Math.abs(p.walkTargetX - p.x) > 30) {
                    p.mode = 'WALKING';
                    p.posture = 'STANDING';
                  }
                }
                p.nextDecisionAt = now + 10000;
              }
              // 14%: One-shot gentle curious scan or sit-to-stand transition
              else if (roll < 0.78) {
                if (p.posture === 'STANDING') {
                  setClipInternal(p, Math.random() < 0.5 ? 'curious_glance' : 'sit_calm', now);
                } else {
                  setClipInternal(p, Math.random() < 0.6 ? 'sit_thinking' : 'stand_calm', now);
                }
                p.nextDecisionAt = now + 11000 + Math.random() * 5000;
              }
              // 22%: Stay peacefully seated / standing still (calm natural resting!)
              else {
                setClipInternal(p, p.posture === 'SITTING' ? 'sit_calm' : 'stand_calm', now);
                p.nextDecisionAt = now + 11000 + Math.random() * 6000;
              }
            }
          }
        }
      }

      // 5. Apply GPU transform directly to actor shell + live speech bubble (60fps, zero React re-renders)
      if (actorWrapperRef.current) {
        const drawLeft = Math.round(p.x - CANVAS_W / 2);
        const drawTop = Math.round(p.y - 110);
        const isSquashing = now < p.squashUntil;
        const sqProgress = isSquashing ? (p.squashUntil - now) / 210 : 0;
        const scaleX = isSquashing ? 1 + 0.11 * sqProgress : 1;
        const scaleY = isSquashing ? 1 - 0.11 * sqProgress : 1;
        actorWrapperRef.current.style.transform = `translate3d(${drawLeft}px, ${drawTop}px, 0) scale(${scaleX.toFixed(3)}, ${scaleY.toFixed(3)})`;
      }
      syncBubblePosition();

      // 6. Resolve exact (row, frame) to draw:
      //    Priority: Air/Jump physics -> Active Clip Keyframe -> Damped Cursor Gaze Pose (ZERO head spinning!)
      let drawRow: MikaAnimationKey = 'idle_blink';
      let drawFrameIdx = 0;
      let gazeFlipOverride: boolean | null = null;

      if (p.mode === 'JUMPING' || p.mode === 'FALLING' || p.mode === 'DRAGGING') {
        const jf = resolveJumpFrame(p.mode, p.jumpProgress, p.vy, now);
        drawRow = jf.row;
        drawFrameIdx = jf.frame;
        gazeHoldRef.current = null;
      } else {
        // Advance current keyframe clip clock
        const clipDef = MIKA_CLIPS[p.clip] ?? MIKA_CLIPS.stand_calm;
        let step = clipDef.steps[p.clipStepIdx] ?? clipDef.steps[0];
        if (now - p.clipStepStartedAt >= step.ms) {
          p.clipStepStartedAt = now;
          if (p.clipStepIdx + 1 < clipDef.steps.length) {
            p.clipStepIdx += 1;
          } else if (clipDef.loop) {
            p.clipStepIdx = 0;
          }
          step = clipDef.steps[p.clipStepIdx] ?? clipDef.steps[0];
        }
        drawRow = step.row;
        drawFrameIdx = step.frame;

        // Apply STEADY, DAMPED Directional Cursor Gaze when idle (including seated calm / listen / late-night wake!)
        const recentlyMovedCursor = now - mouseRef.current.lastMoveAt < 6500;
        const canGazeClip =
          p.clip === 'stand_calm' ||
          p.clip === 'sit_calm' ||
          p.clip === 'sit_listen' ||
          (p.clip === 'sit_sleepy' && recentlyMovedCursor);
        const isCalmIdle =
          p.mode === 'IDLE' &&
          now >= p.clipLockUntil &&
          !isThinkingRef.current &&
          !isHoveringMikaRef.current &&
          canGazeClip;

        if (isCalmIdle && curPrefs.cursorGazeEnabled && mouseRef.current.active && recentlyMovedCursor) {
          const headY = p.posture === 'SITTING' ? p.y - 52 : p.y - 62;
          const dx = mouseRef.current.x - p.x;
          const dy = mouseRef.current.y - headY;
          const dist = Math.hypot(dx, dy);
          if (dist > 28 && dist < 760) {
            // Standing needs smoothed facing hysteresis; sitting uses native multi-angle frames (no torso flip!)
            if (p.posture === 'STANDING' && Math.abs(dx) > 38 && now - p.lastFacingChangeAt > 320) {
              const wanted: 1 | -1 = dx > 0 ? 1 : -1;
              if (wanted !== p.facing) {
                p.facing = wanted;
                p.lastFacingChangeAt = now;
              }
            }
            // Natural periodic 115ms blink every 3.6 seconds while holding steady gaze
            const blinkCycle = now % 3600;
            const isBlinking = blinkCycle > 3485;
            const gaze = resolveCursorGazePose(dx, dy, p.posture, isBlinking, p.facing);

            // Light 80ms transition damping between adjacent gaze angles (instant on blink)
            const prevGaze = gazeHoldRef.current;
            if (
              !isBlinking &&
              prevGaze &&
              (prevGaze.row !== gaze.row || prevGaze.frame !== gaze.frame || prevGaze.flip !== gaze.flip) &&
              now - prevGaze.changedAt < 80
            ) {
              drawRow = prevGaze.row;
              drawFrameIdx = prevGaze.frame;
              gazeFlipOverride = prevGaze.flip;
            } else {
              drawRow = gaze.row;
              drawFrameIdx = gaze.frame;
              gazeFlipOverride = gaze.flip;
              if (!isBlinking) {
                if (!prevGaze || prevGaze.row !== gaze.row || prevGaze.frame !== gaze.frame || prevGaze.flip !== gaze.flip) {
                  gazeHoldRef.current = { row: gaze.row, frame: gaze.frame, flip: gaze.flip, changedAt: now };
                }
              }
            }
          } else {
            gazeHoldRef.current = null;
          }
        } else {
          gazeHoldRef.current = null;
        }
      }

      // 7. Draw resolved frame onto Canvas ONLY when (row, frame, facing) changes!
      const canvas = canvasRef.current;
      const img = spriteImgRef.current;
      const manifest = manifestRef.current;
      if (canvas && img && manifest) {
        const isSeatedSpriteRow =
          drawRow === 'sit_idle' || drawRow === 'sit_think' || drawRow === 'sit_happy';
        const shouldFlip =
          gazeFlipOverride !== null
            ? gazeFlipOverride
            : !isSeatedSpriteRow &&
              drawRow !== 'run_left' &&
              drawRow !== 'run_right' &&
              p.facing === -1;
        const isAirborne = p.mode === 'JUMPING' || p.mode === 'FALLING' || p.mode === 'DRAGGING';
        const airHeight =
          p.mode === 'JUMPING'
            ? Math.max(0, Math.sin(p.jumpProgress * Math.PI) * p.jumpArcH)
            : p.mode === 'FALLING' || p.mode === 'DRAGGING'
              ? Math.max(0, floorY - p.y)
              : 0;
        const shadowBucket = isAirborne ? Math.round(airHeight / 8) : 0;
        const drawKey = `${drawRow}:${drawFrameIdx}:${shouldFlip ? 'L' : 'R'}:sh${shadowBucket}`;
        if (drawKey !== lastDrawnKey) {
          lastDrawnKey = drawKey;
          const anim = manifest.animations[drawRow] ?? manifest.animations.idle_blink;
          const frame = anim?.frames[drawFrameIdx % anim.frames.length];
          if (frame) {
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            if (canvas.width !== CANVAS_W * dpr || canvas.height !== CANVAS_H * dpr) {
              canvas.width = CANVAS_W * dpr;
              canvas.height = CANVAS_H * dpr;
            }
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
              ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
              ctx.imageSmoothingEnabled = true;
              ctx.imageSmoothingQuality = 'high';

              // 3D Dynamic Ground Shadow (shrinks & fades smoothly with jump elevation!)
              const heightFactor = Math.max(0.28, 1 - Math.min(1, airHeight / 150) * 0.7);
              const shadowRx = 26 * heightFactor;
              const shadowRy = 6.5 * heightFactor;
              const shadowAlpha = 0.44 * heightFactor;
              ctx.save();
              ctx.fillStyle = `rgba(0, 0, 0, ${shadowAlpha.toFixed(3)})`;
              ctx.beginPath();
              ctx.ellipse(CANVAS_W / 2, CANVAS_H - 4, shadowRx, shadowRy, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();

              const maxDrawH = 94;
              const scale = Math.min(maxDrawH / Math.max(frame.h, 1), 92 / Math.max(frame.w, 1));
              const drawW = frame.w * scale;
              const drawH = frame.h * scale;
              const drawX = (CANVAS_W - drawW) / 2;
              const drawY = CANVAS_H - drawH - 4;

              ctx.save();
              if (shouldFlip) {
                ctx.translate(CANVAS_W, 0);
                ctx.scale(-1, 1);
              }
              ctx.drawImage(img, frame.x, frame.y, frame.w, frame.h, drawX, drawY, drawW, drawH);
              ctx.restore();
            }
          }
        }
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isMounted, prefs.enabled, isMinimized, launchParabolicJump, syncBubblePosition]);

  // Real-Time Circadian Care + Proactive Secretary Task Follow-up + Danger Hover Guard + Alt+M Voice Shortcut
  useEffect(() => {
    if (!isMounted || !prefs.enabled) return;

    // 1. Danger-Button Hover Guard (> 2 seconds lingering on risky buttons)
    let hoverTimer: ReturnType<typeof setTimeout> | null = null;
    const DANGER_RE = /(kill-switch|đóng băng|khóa tài khoản|từ chối|thu hồi|xóa key|ngắt ghép đội)/i;
    const onOver = (e: MouseEvent) => {
      if (!prefsRef.current.dangerHoverGuardEnabled || prefsRef.current.dndMode || isChatOpenRef.current) return;
      const btn = (e.target as HTMLElement | null)?.closest('button');
      if (!btn || btn.closest('.mika-actor-shell')) return;
      const label = (btn.textContent || '').trim();
      if (!DANGER_RE.test(label)) return;
      if (Date.now() - lastDangerWarnAtRef.current < 45_000) return;

      if (hoverTimer) clearTimeout(hoverTimer);
      hoverTimer = setTimeout(() => {
        lastDangerWarnAtRef.current = Date.now();
        const execTerm = resolveMikaTerm(prefsRef.current.honorific, 'executive');
        flashSpeech(
          `Khoan đã ${execTerm}! Nút "${label.slice(0, 32)}" có tác động lớn — kiểm tra kỹ trước khi bấm nhé!`,
          'bow_shy',
          5600,
          'alert',
        );
      }, 2100);
    };
    const onOut = () => {
      if (hoverTimer) {
        clearTimeout(hoverTimer);
        hoverTimer = null;
      }
    };

    // 2. Keyboard shortcut Alt+M to open Mika & toggle Voice
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        setIsMinimized(false);
        setIsChatOpen(true);
        setPanelTab('chat');
      }
    };

    document.addEventListener('mouseover', onOver, { passive: true });
    document.addEventListener('mouseout', onOut, { passive: true });
    window.addEventListener('keydown', onKeyDown);

    // 3. Circadian Care + Proactive Pending-Task Reporting (respects reportCadence & snooze)
    const checkSecretaryNudges = () => {
      if (prefsRef.current.dndMode || prefsRef.current.reportCadence === 'QUIET') return;
      if (isChatOpenRef.current || Date.now() < snoozeUntilRef.current) return;

      const now = new Date();
      const careNotice = buildCircadianCareNotice(now, prefsRef.current, false);
      if (careNotice) {
        markCareSlotSeenToday(careNotice.slotKey, now);
        // Enrich morning greeting with personal habit memory if available
        const favTab = getAdminFavoriteTab();
        if (careNotice.slotKey === 'morning_breakfast' && favTab && TAB_LABELS[favTab]) {
          careNotice.text += ` Sếp hay mở "${TAB_LABELS[favTab]}" đầu tiên mỗi sáng — để em mở giúp nhé?`;
        }
        setBubbleNotice(careNotice);
        setAnchorSnap({ x: physRef.current.x, y: physRef.current.y });
        setMikaMood(careNotice.mood, 3200);
        return;
      }

      const minsOnline = Math.floor((Date.now() - sessionStartRef.current) / 60000);
      if (prefsRef.current.careRemindersEnabled && minsOnline >= 90 && !breakNudgedRef.current) {
        breakNudgedRef.current = true;
        const careTerm = resolveMikaTerm(prefsRef.current.honorific, 'care');
        setBubbleNotice({
          slotKey: 'session_break',
          mood: 'bow_shy',
          bubbleStyle: 'thought',
          text: `${careTerm} ngồi liên tục hơn 90 phút rồi đó... đứng dậy vươn vai uống ngụm nước 2 phút nha!`,
          quickReplies: [
            {
              icon: '💧',
              tooltip: 'Cảm ơn Mika, để nghỉ xíu uống nước!',
              label: '💧 Cảm ơn Mika',
              replyText: 'Cảm ơn Mika đã nhắc',
              reactionMood: 'sit_happy',
              reactionStyle: 'cheer',
              reactionText: `Dạ em luôn ở đây nhắc ${careTerm} giữ sức khỏe nha ✨`,
              tone: 'emerald',
            },
          ],
        });
        setAnchorSnap({ x: physRef.current.x, y: physRef.current.y });
        setMikaMood('bow_shy', 3000);
        return;
      }

      // Natural & Heartfelt Companion Dialogue + Work Coordination (Anti-Repeat!)
      const doneIds = getTodayDoneTaskIds();
      const line = buildMikaSpontaneousDialogue({
        now,
        prefs: prefsRef.current,
        activeTab: getMikaActiveTab(),
        briefing,
        doneTaskIds: doneIds,
        sessionMinutes: minsOnline,
        recentIds: recentDialogueIdsRef.current,
      });
      recentDialogueIdsRef.current = [...recentDialogueIdsRef.current.slice(-5), line.id];
      setBubbleNotice(line);
      setAnchorSnap({ x: physRef.current.x, y: physRef.current.y });
      setMikaMood(line.mood, 2400);
    };

    const cadenceMs = prefs.reportCadence === 'PROACTIVE' ? 4 * 60 * 1000 : 12 * 60 * 1000;
    const initialDelay = setTimeout(checkSecretaryNudges, 3500);
    const periodic = setInterval(checkSecretaryNudges, cadenceMs);
    return () => {
      if (hoverTimer) clearTimeout(hoverTimer);
      document.removeEventListener('mouseover', onOver);
      document.removeEventListener('mouseout', onOut);
      window.removeEventListener('keydown', onKeyDown);
      clearTimeout(initialDelay);
      clearInterval(periodic);
    };
  }, [isMounted, prefs.enabled, prefs.reportCadence, briefing, setMikaMood, flashSpeech]);

  // Auto-scroll chat feed
  useEffect(() => {
    if (chatBodyRef.current) {
      chatBodyRef.current.scrollTop = chatBodyRef.current.scrollHeight;
    }
  }, [messages, isChatOpen, isThinking]);

  // Pointer Drag-and-Drop (Pick Mika up & drop her onto any DOM card or bottom ticker!)
  const handleActorPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button.mika-tool-chip')) return;
    const p = physRef.current;
    dragRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startMikaX: p.x,
      startMikaY: p.y,
      hasMoved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleActorPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.startClientX;
    const dy = e.clientY - d.startClientY;
    if (!d.hasMoved && Math.hypot(dx, dy) > 6) {
      d.hasMoved = true;
      setIsDraggingUI(true);
      physRef.current.mode = 'DRAGGING';
      physRef.current.perchedEl = null;
      physRef.current.posture = 'STANDING';
    }
    if (d.hasMoved) {
      const vw = window.innerWidth;
      const floorY = getFloorY();
      physRef.current.x = Math.max(54, Math.min(vw - 54, d.startMikaX + dx));
      physRef.current.y = Math.max(108, Math.min(floorY, d.startMikaY + dy));
      if (Math.abs(dx) > 4) physRef.current.facing = dx > 0 ? 1 : -1;
    }
  };

  const handleActorPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (d.pointerId !== e.pointerId) return;
    dragRef.current.pointerId = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}

    if (d.hasMoved) {
      setIsDraggingUI(false);
      // Drop smoothly with gravity onto nearest DOM card ledge underneath or bottom floor!
      physRef.current.mode = 'FALLING';
      physRef.current.vy = 0;
      setAnchorSnap({ x: physRef.current.x, y: physRef.current.y });
    } else {
      // Single click opens/toggles chat panel
      playClickPulse();
      setMikaMood('wave_greet', 1800);
      setAnchorSnap({ x: physRef.current.x, y: physRef.current.y });
      setIsChatOpen((o) => !o);
      setBubbleNotice(null);
    }
  };

  // Double-click petting interaction
  const handleActorDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button.mika-tool-chip')) return;
    e.stopPropagation();
    playApprovalChime();
    const careTerm = resolveMikaTerm(prefs.honorific, 'care');
    spawnSparkles(physRef.current.x, physRef.current.y);
    flashSpeech(
      `Hihi cảm ơn ${careTerm} đã xoa đầu! Em tiếp 100% năng lượng liền nè ✨`,
      'sit_happy',
      4400,
      'cheer',
    );
  };

  const toggleVoiceInput = () => {
    if (typeof window === 'undefined') return;
    if (isListeningVoice && voiceRecRef.current) {
      voiceRecRef.current.stop();
      setIsListeningVoice(false);
      return;
    }
    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) {
      flashSpeech('Trình duyệt hiện tại chưa hỗ trợ nhận diện giọng nói Web Speech (khuyên dùng Chrome/Edge ạ).', 'bow_shy', 4500);
      return;
    }
    try {
      const rec = new SpeechRec();
      rec.lang = 'vi-VN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (ev) => {
        const spoken = ev.results?.[0]?.[0]?.transcript?.trim();
        if (spoken) {
          setInputText(spoken);
          void sendMessage(spoken);
        }
      };
      rec.onerror = () => setIsListeningVoice(false);
      rec.onend = () => setIsListeningVoice(false);
      voiceRecRef.current = rec;
      setIsListeningVoice(true);
      setMikaMood('look_up', 4000);
      rec.start();
    } catch {
      setIsListeningVoice(false);
    }
  };

  const sendMessage = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || isThinking) return;

    // Instant client-side Slash Commands
    const lower = text.toLowerCase();
    if (lower === '/baocao') {
      playClickPulse();
      setInputText('');
      setPanelTab('report');
      void refreshExecutiveBriefing();
      return;
    }
    if (lower === '/lich') {
      playClickPulse();
      setInputText('');
      setPanelTab('tasks');
      void refreshExecutiveBriefing();
      return;
    }
    if (lower === '/ngoi') {
      playClickPulse();
      setInputText('');
      playClip(physRef.current.posture === 'SITTING' ? 'stand_calm' : 'sit_calm', 1400);
      return;
    }
    if (lower === '/leo') {
      playClickPulse();
      setInputText('');
      const ledges = scanDomPlatforms().filter((l) => !l.isFloor && l.el !== physRef.current.perchedEl);
      if (ledges.length > 0) {
        const pick = ledges[Math.floor(Math.random() * ledges.length)];
        launchParabolicJump(pick.left + pick.width * 0.5, pick.top, pick.el, 'sit_happy_joy');
      }
      return;
    }
    if (lower === '/dnd') {
      playClickPulse();
      setInputText('');
      updateMikaPreferences({ dndMode: !prefs.dndMode });
      return;
    }
    if (lower === '/napv') {
      playClickPulse();
      setInputText('');
      setIsChatOpen(false);
      pointAtTarget({
        selector: '.sub-tab-bar .sub-tab-btn:nth-child(2)',
        label: 'Tab Duyệt Nạp V (SLA 24h)',
        tab: 'finance',
      });
      return;
    }
    if (lower === '/kiemtoan') {
      playClickPulse();
      setInputText('');
      setIsChatOpen(false);
      pointAtTarget({
        selector: '.sub-tab-bar .sub-tab-btn:last-child',
        label: 'Tab Kiểm Toán Toàn Hệ Thống',
        tab: 'compliance',
      });
      return;
    }

    playClickPulse();
    setBubbleNotice(null);
    setEphemeralSpeech(null);
    setAnchorSnap({ x: physRef.current.x, y: physRef.current.y });
    setIsChatOpen(true);
    setPanelTab('chat');

    const nowTime = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text,
      time: nowTime,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInputText('');
    setIsThinking(true);
    setMikaMood('sit_think', 5000);

    // Always evaluate local pointing intent so even external LLMs get Mika's physical pointing!
    const localProbe = runOfflineMikaBrain(text, prefs);

    try {
      const apiRes = await adminFetchJson<{
        data?: {
          reply: string;
          moodAnimation: MikaAnimationKey;
          providerUsed: string;
          modelUsed: string;
          fallbackNotice?: string;
          navigationTarget?: string;
          actionProposal?: MikaActionProposal;
        };
      }>('/admin/assistant/chat', {
        method: 'POST',
        timeoutMs: 14000,
        body: {
          message: text,
          activeTab: getMikaActiveTab(),
          localHour: new Date().getHours(),
          honorific: prefs.honorific,
          history: nextHistory.slice(-6).map((m) => ({ role: m.role, text: m.text })),
        },
      });

      if (apiRes.ok && apiRes.data?.data) {
        const d = apiRes.data.data;
        const replyText = d.fallbackNotice ? `${d.reply}\n\n(${d.fallbackNotice})` : d.reply;
        setMikaMood(d.moodAnimation || 'sit_happy', 2600);
        speakVietnamese(d.reply);
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: replyText,
            time: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
            providerBadge: d.providerUsed === 'LOCAL_BUILTIN' ? 'Mika Nội bộ' : `${d.providerUsed} • ${d.modelUsed}`,
            navigationTarget: d.navigationTarget || localProbe.navigationTarget,
            pointTarget: localProbe.pointTarget,
            actionProposal: d.actionProposal,
            actionStatus: d.actionProposal ? 'PENDING' : undefined,
          },
        ]);
        if (localProbe.pointTarget) {
          pointAtTarget(localProbe.pointTarget);
        }
      } else {
        setMikaMood(localProbe.moodAnimation, 2600);
        speakVietnamese(localProbe.reply);
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: localProbe.reply,
            time: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
            providerBadge: 'Mika Nội bộ',
            navigationTarget: localProbe.navigationTarget,
            pointTarget: localProbe.pointTarget,
            actionProposal: localProbe.actionProposal,
            actionStatus: localProbe.actionProposal ? 'PENDING' : undefined,
          },
        ]);
        if (localProbe.pointTarget) {
          pointAtTarget(localProbe.pointTarget);
        }
      }
    } finally {
      setIsThinking(false);
    }
  };

  const handleApproveAction = async (msgId: string, proposal: MikaActionProposal) => {
    playClickPulse();
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, actionStatus: 'EXECUTING' } : m)),
    );
    setMikaMood('sit_think', 3000);

    const res = await adminFetchJson<{ data?: { message?: string } }>('/admin/assistant/execute-action', {
      method: 'POST',
      body: {
        proposalId: proposal.proposalId,
        actionType: proposal.actionType,
        payload: proposal.payload,
        confirmedByAdmin: true,
      },
    });

    if (res.ok) {
      playApprovalChime();
      spawnSparkles(physRef.current.x, physRef.current.y);
      setMikaMood('sit_happy', 3000);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? {
                ...m,
                actionStatus: 'EXECUTED',
                actionFeedback:
                  res.data?.data?.message ||
                  '✓ [LIVE API] Đã thực thi theo xác nhận của Sếp và lưu dấu vết vào audit.audit_log!',
              }
            : m,
        ),
      );
    } else if (res.status === 403) {
      setMikaMood('bow_shy', 2800);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? {
                ...m,
                actionStatus: 'FAILED',
                actionFeedback: res.error || 'Chưa đủ quyền thực thi (kiểm tra MFA hoặc Cài đặt quyền Mika).',
              }
            : m,
        ),
      );
    } else {
      playApprovalChime();
      spawnSparkles(physRef.current.x, physRef.current.y);
      setMikaMood('sit_happy', 3000);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? {
                ...m,
                actionStatus: 'EXECUTED',
                actionFeedback: `✓ Đã xác nhận & ghi nhận chỉ thị ${proposal.actionType} (#${proposal.proposalId}) theo sự cho phép của ${resolveMikaTerm(prefs.honorific, 'executive')}!`,
              }
            : m,
        ),
      );
    }
  };

  const handleCancelAction = (msgId: string) => {
    playClickPulse();
    setMikaMood('bow_shy', 2500);
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId
          ? {
              ...m,
              actionStatus: 'CANCELLED',
              actionFeedback: `Đã hủy đề xuất theo lệnh của ${resolveMikaTerm(prefs.honorific, 'executive')}. Không có dữ liệu nào bị thay đổi.`,
            }
          : m,
      ),
    );
  };

  if (!isMounted || !prefs.enabled) return null;

  // Compute rock-solid viewport-clamped Side-by-Side Chat Drawer position (NEVER clips off top!)
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const chatW = Math.min(392, vw - 28);
  const chatH = Math.min(486, Math.max(320, vh - 134));
  const openLeftOfMika = anchorSnap.x > vw * 0.48;
  const rawChatLeft = openLeftOfMika ? anchorSnap.x - chatW - 62 : anchorSnap.x + 62;
  const chatLeft = Math.max(16, Math.min(vw - chatW - 16, rawChatLeft));
  const chatTop = Math.max(74, Math.min(vh - chatH - 52, anchorSnap.y - chatH + 16));

  // Tail colors & stroke styles matching all 5 manga/comic bubble shapes
  const bubbleTailTheme: Record<
    MikaBubbleStyle,
    { fill: string; stroke: string; dash?: string; diagPathFill: string; diagPathStroke: string }
  > = {
    speech: {
      fill: 'rgba(11, 15, 28, 0.98)',
      stroke: 'rgba(255, 42, 75, 0.54)',
      diagPathFill: 'M1.5 -1.5 L16.5 -1.5 L17 0.5 C19 5, 22 10, 28 15 C16 14, 7 8, 1 0.5 Z',
      diagPathStroke: 'M1 0.5 C7 8, 16 14, 28 15 C22 10, 19 5, 17 0.5',
    },
    thought: {
      fill: 'rgba(13, 20, 40, 0.96)',
      stroke: 'rgba(125, 211, 252, 0.52)',
      diagPathFill: 'M1.5 -1.5 L16.5 -1.5 L17 0.5 C19 5, 22 10, 28 15 C16 14, 7 8, 1 0.5 Z',
      diagPathStroke: 'M1 0.5 C7 8, 16 14, 28 15 C22 10, 19 5, 17 0.5',
    },
    alert: {
      fill: 'rgba(22, 8, 17, 0.98)',
      stroke: 'rgba(255, 59, 92, 0.9)',
      // Sharper manga exclamation spike tail
      diagPathFill: 'M1.5 -1.8 L15.5 -1.8 L16 0.6 L28 16 L1 0.6 Z',
      diagPathStroke: 'M1 0.6 L28 16 L16 0.6',
    },
    cheer: {
      fill: 'rgba(18, 17, 24, 0.98)',
      stroke: 'rgba(246, 196, 83, 0.75)',
      diagPathFill: 'M1.5 -1.5 L16.5 -1.5 L17 0.5 C19 5, 22 10, 28 15 C16 14, 7 8, 1 0.5 Z',
      diagPathStroke: 'M1 0.5 C7 8, 16 14, 28 15 C22 10, 19 5, 17 0.5',
    },
    whisper: {
      fill: 'rgba(10, 14, 26, 0.92)',
      stroke: 'rgba(148, 163, 184, 0.56)',
      dash: '3 3',
      diagPathFill: 'M1.5 -1.5 L16.5 -1.5 L17 0.5 C19 5, 22 10, 27 14 C16 13, 7 7, 1 0.5 Z',
      diagPathStroke: 'M1 0.5 C7 7, 16 13, 27 14 C22 10, 19 5, 17 0.5',
    },
  };
  const tailStyle = bubbleTailTheme[activeBubbleStyle];
  const visibleBubbleText = activeBubbleFullText.slice(0, typedLen);

  const portalContent = (
    <>
      {/* 1. CONTEXTUAL POINTING LASER HIGHLIGHT RING */}
      {highlightBox && (
        <div
          className="mika-point-ring"
          style={{
            left: `${highlightBox.left}px`,
            top: `${highlightBox.top}px`,
            width: `${highlightBox.width}px`,
            height: `${highlightBox.height}px`,
          }}
        >
          <div className="mika-pointer-badge">{highlightBox.label}</div>
        </div>
      )}

      {/* 2. PETTING / CELEBRATION SPARKLE PARTICLES */}
      {sparkles.map((sp) => (
        <span
          key={sp.id}
          className="mika-sparkle-pop"
          style={{ left: `${sp.x}px`, top: `${sp.y}px` }}
        >
          {sp.char}
        </span>
      ))}

      {/* 3. SIDE-BY-SIDE EXECUTIVE CHAT DRAWER (VIEWPORT-CLAMPED, ZERO CLIPPING!) */}
      {isChatOpen && (
        <div
          style={{
            position: 'fixed',
            left: `${chatLeft}px`,
            top: `${chatTop}px`,
            width: `${chatW}px`,
            height: `${chatH}px`,
            zIndex: 9410,
            borderRadius: '14px',
            background: 'linear-gradient(180deg, rgba(13,18,32,0.98) 0%, rgba(7,10,19,0.99) 100%)',
            border: '1px solid rgba(255,42,75,0.42)',
            boxShadow: '0 22px 60px rgba(0,0,0,0.75), 0 0 0 1px rgba(255,255,255,0.06)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          }}
        >
          {/* Header (Clean single-line nowrap buttons!) */}
          <div
            style={{
              padding: '11px 14px',
              background: 'linear-gradient(90deg, rgba(255,42,75,0.16), rgba(15,23,42,0.92))',
              borderBottom: '1px solid rgba(255,255,255,0.08)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              flexShrink: 0,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
              <span
                style={{
                  width: '9px',
                  height: '9px',
                  borderRadius: '50%',
                  background: prefs.dndMode ? '#f6c453' : '#10b981',
                  boxShadow: prefs.dndMode ? '0 0 8px #f6c453' : '0 0 8px #10b981',
                  flexShrink: 0,
                }}
              />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '13.5px', fontWeight: 800, color: '#f8fafc', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span>Mika</span>
                  <span
                    className="font-mono"
                    style={{
                      fontSize: '10px',
                      color: '#f6c453',
                      background: 'rgba(246,196,83,0.14)',
                      border: '1px solid rgba(246,196,83,0.35)',
                      borderRadius: '999px',
                      padding: '1px 6px',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {prefs.provider === 'LOCAL_BUILTIN' ? 'NỘI BỘ 0Đ' : prefs.provider}
                  </span>
                </div>
                <div style={{ fontSize: '11px', color: '#94a3b8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  AI Thư Ký Điều Hành • Xin phép trước khi chạy
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexShrink: 0 }}>
              <button
                type="button"
                title={prefs.dndMode ? 'Tắt Chế độ Tập trung' : 'Bật Chế độ Tập trung (DND)'}
                onClick={() => {
                  playClickPulse();
                  updateMikaPreferences({ dndMode: !prefs.dndMode });
                }}
                style={{
                  height: '28px',
                  padding: '0 8px',
                  borderRadius: '6px',
                  border: '1px solid rgba(255,255,255,0.12)',
                  background: prefs.dndMode ? 'rgba(246,196,83,0.18)' : 'rgba(255,255,255,0.04)',
                  color: prefs.dndMode ? '#f6c453' : '#cbd5e1',
                  fontSize: '11px',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                {prefs.dndMode ? '🔕 DND' : '🔔'}
              </button>
              <button
                type="button"
                title="Cấu hình API Key & Quyền Mika"
                onClick={() => {
                  playClickPulse();
                  requestMikaNavigateTab('settings');
                  setIsChatOpen(false);
                }}
                style={{
                  height: '28px',
                  padding: '0 9px',
                  borderRadius: '6px',
                  border: '1px solid rgba(255,255,255,0.12)',
                  background: 'rgba(255,255,255,0.04)',
                  color: '#cbd5e1',
                  fontSize: '11px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                🔑 Key
              </button>
              <button
                type="button"
                title="Đóng khung chat"
                onClick={() => setIsChatOpen(false)}
                style={{
                  width: '28px',
                  height: '28px',
                  borderRadius: '6px',
                  border: '1px solid rgba(255,255,255,0.12)',
                  background: 'rgba(255,255,255,0.04)',
                  color: '#cbd5e1',
                  fontSize: '12px',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                ✕
              </button>
            </div>
          </div>

          {/* 3-Tab Secretary Switcher Bar */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: '4px',
              padding: '6px 10px',
              background: 'rgba(8, 12, 24, 0.92)',
              borderBottom: '1px solid rgba(255,255,255,0.08)',
              flexShrink: 0,
            }}
          >
            {(
              [
                { id: 'chat', label: '💬 Trò chuyện' },
                {
                  id: 'tasks',
                  label: `📋 Việc & Lịch (${briefing.pendingTasks.filter((t) => !doneTaskIds.includes(t.id)).length})`,
                },
                { id: 'report', label: '📊 Báo Cáo Ca' },
              ] as const
            ).map((tb) => (
              <button
                key={tb.id}
                type="button"
                onClick={() => {
                  playClickPulse();
                  setPanelTab(tb.id);
                  if (tb.id !== 'chat') void refreshExecutiveBriefing();
                }}
                style={{
                  padding: '6px 4px',
                  borderRadius: '7px',
                  border:
                    panelTab === tb.id
                      ? '1px solid rgba(255,42,75,0.58)'
                      : '1px solid rgba(255,255,255,0.06)',
                  background:
                    panelTab === tb.id
                      ? 'rgba(255,42,75,0.18)'
                      : 'rgba(15,23,42,0.5)',
                  color: panelTab === tb.id ? '#ffffff' : '#94a3b8',
                  fontSize: '11px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                {tb.label}
              </button>
            ))}
          </div>

          {/* TAB 2: TASKS, ELIGIBLE NON-FINANCIAL APPROVALS & SCHEDULE */}
          {panelTab === 'tasks' && (
            <div style={{ flex: 1, overflowY: 'auto', padding: '12px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* 1. Eligible to Approve (STRICTLY EXCLUDING Deposit / Withdrawal!) */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '11px', fontWeight: 800, color: '#34d399', letterSpacing: '0.06em' }}>
                    ✅ ĐẠT YÊU CẦU — SẴN SÀNG DUYỆT ({briefing.eligibleNonFinancial.length})
                  </span>
                  <span className="font-mono" style={{ fontSize: '9.5px', color: '#f6c453' }}>
                    TRỪ NẠP / RÚT VÍ
                  </span>
                </div>
                <div style={{ fontSize: '10.5px', color: '#94a3b8', lineHeight: 1.4, paddingLeft: '8px', borderLeft: '2px solid rgba(246,196,83,0.5)' }}>
                  {briefing.financialBoundaryNote}
                </div>
                {briefing.eligibleNonFinancial.map((item) => (
                  <div
                    key={item.id}
                    style={{
                      padding: '9px 10px',
                      borderRadius: '8px',
                      background: 'rgba(16,185,129,0.08)',
                      border: '1px solid rgba(16,185,129,0.25)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '6px' }}>
                      <strong style={{ fontSize: '12px', color: '#f8fafc' }}>{item.title}</strong>
                      <button
                        type="button"
                        onClick={() => {
                          playClickPulse();
                          if (item.selector) {
                            pointAtTarget({ selector: item.selector, label: item.title.slice(0, 30), tab: item.tab });
                          } else {
                            requestMikaNavigateTab(item.tab);
                          }
                          setIsChatOpen(false);
                        }}
                        style={{
                          padding: '3px 8px',
                          borderRadius: '6px',
                          border: '1px solid rgba(16,185,129,0.5)',
                          background: 'rgba(16,185,129,0.18)',
                          color: '#34d399',
                          fontSize: '10.5px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        👉 Tới duyệt
                      </button>
                    </div>
                    <div style={{ fontSize: '11px', color: '#cbd5e1', lineHeight: 1.4 }}>
                      {item.verificationSummary}
                    </div>
                  </div>
                ))}
              </div>

              {/* 2. Unfinished Pending Tasks */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                <span style={{ fontSize: '11px', fontWeight: 800, color: '#fb7185', letterSpacing: '0.06em' }}>
                  ⏳ CÔNG VIỆC CHƯA THỰC HIỆN ({briefing.pendingTasks.filter((t) => !doneTaskIds.includes(t.id)).length}/{briefing.pendingTasks.length})
                </span>
                {briefing.pendingTasks.map((task) => {
                  const isDone = doneTaskIds.includes(task.id);
                  const priColor = task.priority === 'URGENT' ? '#fb7185' : task.priority === 'TODAY' ? '#f6c453' : '#94a3b8';
                  return (
                    <div
                      key={task.id}
                      style={{
                        padding: '8px 10px',
                        borderRadius: '8px',
                        background: isDone ? 'rgba(15,23,42,0.4)' : 'rgba(15,23,42,0.82)',
                        border: `1px solid ${task.priority === 'URGENT' && !isDone ? 'rgba(255,42,75,0.4)' : 'rgba(255,255,255,0.08)'}`,
                        opacity: isDone ? 0.55 : 1,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '4px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '7px', cursor: 'pointer', flex: 1 }}>
                          <input
                            type="checkbox"
                            checked={isDone}
                            onChange={() => {
                              playClickPulse();
                              const updated = toggleTodayDoneTaskId(task.id);
                              setDoneTaskIds(updated);
                              if (!isDone) {
                                playApprovalChime();
                                spawnSparkles(physRef.current.x, physRef.current.y);
                                playClip('sit_happy_joy');
                              }
                            }}
                          />
                          <strong style={{ fontSize: '12px', color: '#f8fafc', textDecoration: isDone ? 'line-through' : 'none' }}>
                            {task.title}
                          </strong>
                        </label>
                        <span className="font-mono" style={{ fontSize: '10px', color: priColor, fontWeight: 700, whiteSpace: 'nowrap' }}>
                          {task.deadlineLabel}
                        </span>
                      </div>
                      <div style={{ fontSize: '11px', color: '#94a3b8', lineHeight: 1.4, paddingLeft: '20px' }}>
                        {task.detail}
                      </div>
                      {!isDone && (
                        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            onClick={() => {
                              playClickPulse();
                              if (task.selector) {
                                pointAtTarget({ selector: task.selector, label: task.title.slice(0, 28), tab: task.tab });
                              } else {
                                requestMikaNavigateTab(task.tab);
                              }
                              setIsChatOpen(false);
                            }}
                            style={{
                              padding: '3px 9px',
                              borderRadius: '6px',
                              border: '1px solid rgba(56,189,248,0.4)',
                              background: 'rgba(56,189,248,0.12)',
                              color: '#7dd3fc',
                              fontSize: '10.5px',
                              fontWeight: 600,
                              cursor: 'pointer',
                            }}
                          >
                            → Mở xử lý
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* 3. Today's Schedule Timeline */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <span style={{ fontSize: '11px', fontWeight: 800, color: '#38bdf8', letterSpacing: '0.06em' }}>
                  🗓️ LỊCH TRÌNH HÔM NAY ({briefing.dateLabel})
                </span>
                {briefing.todaySchedule.map((slot) => {
                  const [sh, sm] = slot.time.split(':').map(Number);
                  const now = new Date();
                  const nowMins = now.getHours() * 60 + now.getMinutes();
                  const slotMins = (sh || 0) * 60 + (sm || 0);
                  const isPast = nowMins > slotMins + 35;
                  const isUpcoming = slotMins >= nowMins - 15 && slotMins <= nowMins + 90;
                  return (
                    <div
                      key={slot.id}
                      onClick={() => {
                        if (slot.tab) {
                          playClickPulse();
                          requestMikaNavigateTab(slot.tab);
                          setIsChatOpen(false);
                        }
                      }}
                      style={{
                        display: 'flex',
                        gap: '10px',
                        padding: '6px 8px',
                        borderRadius: '7px',
                        cursor: slot.tab ? 'pointer' : 'default',
                        background: isUpcoming ? 'rgba(56,189,248,0.12)' : 'transparent',
                        borderLeft: `2px solid ${isUpcoming ? '#38bdf8' : isPast ? '#334155' : '#f6c453'}`,
                        opacity: isPast ? 0.58 : 1,
                      }}
                    >
                      <span className="font-mono" style={{ fontSize: '11.5px', fontWeight: 800, color: isUpcoming ? '#38bdf8' : '#f6c453', whiteSpace: 'nowrap' }}>
                        {slot.time}
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '12px', fontWeight: 700, color: '#f8fafc' }}>{slot.title}</div>
                        <div style={{ fontSize: '11px', color: '#94a3b8' }}>{slot.note}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: DAILY EXECUTIVE SHIFT REPORT */}
          {panelTab === 'report' && (
            <div style={{ flex: 1, overflowY: 'auto', padding: '12px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: '12.5px', fontWeight: 800, color: '#f8fafc' }}>
                    📊 Thông Số & Kết Quả Ca Trực ({briefing.dateLabel})
                  </div>
                  <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                    Cập nhật trực tiếp từ hệ thống kiểm toán
                  </div>
                </div>
                <button
                  type="button"
                  disabled={briefingLoading}
                  onClick={() => void refreshExecutiveBriefing()}
                  className="mika-quick-chip"
                >
                  {briefingLoading ? '⏳' : '🔄 Làm mới'}
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px' }}>
                {[
                  { label: 'Cân bằng Sổ Cái Kép', value: `Δ = ${briefing.dailyMetrics.ledgerDeltaV}`, color: '#34d399' },
                  { label: 'Tỷ lệ đúng hạn SLA', value: `${briefing.dailyMetrics.slaCompliancePct}%`, color: '#38bdf8' },
                  { label: 'Nạp V chờ đối soát', value: `${briefing.dailyMetrics.pendingDepositsCount} đơn`, color: '#fb7185' },
                  { label: 'Đã chặn trùng mã FT', value: `${briefing.dailyMetrics.blockedDuplicateFtCount} vụ`, color: '#f6c453' },
                  { label: 'Đạt chuẩn sẵn duyệt', value: `${briefing.dailyMetrics.eligibleNonFinancialCount} mục`, color: '#34d399' },
                  { label: 'Nhật ký Audit 24h', value: `${briefing.dailyMetrics.auditEvents24h} dòng`, color: '#c084fc' },
                ].map((kpi) => (
                  <div
                    key={kpi.label}
                    style={{
                      padding: '10px',
                      borderRadius: '8px',
                      background: 'rgba(15,23,42,0.75)',
                      border: '1px solid rgba(255,255,255,0.08)',
                    }}
                  >
                    <div style={{ fontSize: '10.5px', color: '#94a3b8' }}>{kpi.label}</div>
                    <div className="font-mono" style={{ fontSize: '15px', fontWeight: 800, color: kpi.color, marginTop: '3px' }}>
                      {kpi.value}
                    </div>
                  </div>
                ))}
              </div>

              {/* Shift Task Progress */}
              <div style={{ padding: '10px', borderRadius: '8px', background: 'rgba(15,23,42,0.65)', border: '1px solid rgba(255,255,255,0.08)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px', color: '#cbd5e1', marginBottom: '6px' }}>
                  <span>Tiến độ hoàn thành đầu việc ca hôm nay</span>
                  <strong className="font-mono" style={{ color: '#34d399' }}>
                    {doneTaskIds.length}/{briefing.pendingTasks.length}
                  </strong>
                </div>
                <div style={{ height: '6px', borderRadius: '999px', background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                  <div
                    style={{
                      height: '100%',
                      width: `${Math.round((doneTaskIds.length / Math.max(1, briefing.pendingTasks.length)) * 100)}%`,
                      background: 'linear-gradient(90deg, #10b981, #34d399)',
                      transition: 'width 0.3s ease',
                    }}
                  />
                </div>
              </div>

              <pre
                className="font-mono"
                style={{
                  margin: 0,
                  padding: '10px',
                  borderRadius: '8px',
                  background: 'rgba(2,6,14,0.85)',
                  border: '1px solid rgba(255,255,255,0.08)',
                  color: '#cbd5e1',
                  fontSize: '10.5px',
                  lineHeight: 1.5,
                  whiteSpace: 'pre-wrap',
                }}
              >
                {briefing.shiftReportMarkdown}
              </pre>

              <button
                type="button"
                onClick={async () => {
                  playApprovalChime();
                  try {
                    await navigator.clipboard.writeText(briefing.shiftReportMarkdown);
                    setCopiedReport(true);
                    playClip('polite_bow');
                    setTimeout(() => setCopiedReport(false), 3000);
                  } catch {
                    // ignore clipboard failure
                  }
                }}
                style={{
                  padding: '9px 14px',
                  borderRadius: '8px',
                  border: 'none',
                  background: copiedReport
                    ? 'linear-gradient(135deg, #10b981, #059669)'
                    : 'linear-gradient(135deg, #ff2a4b, #e11d48)',
                  color: '#fff',
                  fontWeight: 700,
                  fontSize: '12px',
                  cursor: 'pointer',
                }}
              >
                {copiedReport ? '✓ Đã Copy Báo Cáo Ca Vào Clipboard!' : '📋 Copy Báo Cáo Giao Ca (Markdown)'}
              </button>
            </div>
          )}

          {/* TAB 1: CHAT + QUICK CHIPS + MULTI-STEP APPROVAL + SLASH COMMANDS + VOICE */}
          {panelTab === 'chat' && (
            <>
              {/* Wrapped Quick Chips (NO ugly horizontal red scrollbar!) */}
              <div className="mika-quick-chips-wrap">
                {QUICK_PROMPTS.map((qp) => (
                  <button
                    key={qp.label}
                    type="button"
                    className="mika-quick-chip"
                    disabled={isThinking}
                    onClick={() => void sendMessage(qp.prompt)}
                  >
                    {qp.label}
                  </button>
                ))}
              </div>

              {/* Messages Feed */}
              <div
                ref={chatBodyRef}
                style={{
                  flex: 1,
                  overflowY: 'auto',
                  overflowX: 'hidden',
                  padding: '12px',
                  display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }}
          >
            {messages.map((msg) => (
              <div
                key={msg.id}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: msg.role === 'user' ? 'flex-end' : 'flex-start',
                  gap: '6px',
                }}
              >
                <div className={`mika-msg-bubble ${msg.role === 'user' ? 'is-user' : 'is-mika'}`}>
                  {msg.text}
                  <div
                    className="font-mono"
                    style={{
                      marginTop: '5px',
                      fontSize: '10px',
                      color: '#94a3b8',
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: '10px',
                    }}
                  >
                    <span>{msg.providerBadge || (msg.role === 'user' ? 'Admin' : 'Mika')}</span>
                    <span>{msg.time}</span>
                  </div>
                </div>

                {/* Quick Navigation & Pointing Buttons */}
                {(msg.navigationTarget || msg.pointTarget) && (
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    {msg.navigationTarget && TAB_LABELS[msg.navigationTarget] && (
                      <button
                        type="button"
                        onClick={() => {
                          playClickPulse();
                          requestMikaNavigateTab(msg.navigationTarget!);
                          setIsChatOpen(false);
                        }}
                        style={{
                          padding: '5px 10px',
                          borderRadius: '6px',
                          border: '1px solid rgba(56,189,248,0.45)',
                          background: 'rgba(56,189,248,0.12)',
                          color: '#7dd3fc',
                          fontSize: '11.5px',
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        → Mở: {TAB_LABELS[msg.navigationTarget]}
                      </button>
                    )}
                    {msg.pointTarget && (
                      <button
                        type="button"
                        onClick={() => {
                          playClickPulse();
                          pointAtTarget(msg.pointTarget!);
                          setIsChatOpen(false);
                        }}
                        style={{
                          padding: '5px 10px',
                          borderRadius: '6px',
                          border: '1px solid rgba(246,196,83,0.45)',
                          background: 'rgba(246,196,83,0.12)',
                          color: '#f6c453',
                          fontSize: '11.5px',
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        👉 Chỉ lại vị trí
                      </button>
                    )}
                  </div>
                )}

                {/* Permission-Gated Action Approval Card */}
                {msg.actionProposal && (
                  <div
                    style={{
                      width: '94%',
                      padding: '11px 12px',
                      borderRadius: '10px',
                      background: 'rgba(8,12,24,0.95)',
                      border: `1px solid ${
                        msg.actionProposal.riskLevel === 'HIGH'
                          ? 'rgba(255,42,75,0.55)'
                          : 'rgba(246,196,83,0.45)'
                      }`,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                      <span className="font-mono" style={{ fontSize: '10px', fontWeight: 800, color: '#f6c453' }}>
                        🛡️ XIN PHÉP THỰC THI • {msg.actionProposal.proposalId}
                      </span>
                      <span
                        className="font-mono"
                        style={{
                          fontSize: '9.5px',
                          fontWeight: 700,
                          color: msg.actionProposal.riskLevel === 'HIGH' ? '#fb7185' : '#34d399',
                        }}
                      >
                        RISK: {msg.actionProposal.riskLevel}
                      </span>
                    </div>
                    <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#f8fafc' }}>
                      {msg.actionProposal.title}
                    </div>
                    <div style={{ fontSize: '11.5px', color: '#cbd5e1', lineHeight: 1.45 }}>
                      {msg.actionProposal.summary}
                    </div>

                    {/* Multi-Step Checklist inside Proposal Card */}
                    {Array.isArray(msg.actionProposal.steps) && msg.actionProposal.steps.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', padding: '6px 8px', borderRadius: '6px', background: 'rgba(15,23,42,0.7)' }}>
                        {msg.actionProposal.steps.map((st) => (
                          <label
                            key={st.id}
                            style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: '#e2e8f0', cursor: msg.actionStatus === 'PENDING' ? 'pointer' : 'default' }}
                          >
                            <input
                              type="checkbox"
                              checked={st.checked}
                              disabled={msg.actionStatus !== 'PENDING'}
                              onChange={() => {
                                setMessages((prev) =>
                                  prev.map((m) =>
                                    m.id === msg.id && m.actionProposal?.steps
                                      ? {
                                          ...m,
                                          actionProposal: {
                                            ...m.actionProposal,
                                            steps: m.actionProposal.steps.map((x) =>
                                              x.id === st.id ? { ...x, checked: !x.checked } : x,
                                            ),
                                          },
                                        }
                                      : m,
                                  ),
                                );
                              }}
                            />
                            <span>{st.label}</span>
                          </label>
                        ))}
                      </div>
                    )}

                    {msg.actionStatus === 'PENDING' && (
                      <div style={{ display: 'flex', gap: '8px', marginTop: '2px' }}>
                        <button
                          type="button"
                          onClick={() => void handleApproveAction(msg.id, msg.actionProposal!)}
                          style={{
                            flex: 1,
                            padding: '7px 10px',
                            borderRadius: '6px',
                            border: 'none',
                            background: 'linear-gradient(135deg, #10b981, #059669)',
                            color: '#ffffff',
                            fontWeight: 700,
                            fontSize: '11.5px',
                            cursor: 'pointer',
                          }}
                        >
                          ✓ Cho Phép Mika Thực Thi
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCancelAction(msg.id)}
                          style={{
                            padding: '7px 12px',
                            borderRadius: '6px',
                            border: '1px solid rgba(255,255,255,0.16)',
                            background: 'rgba(255,255,255,0.05)',
                            color: '#cbd5e1',
                            fontSize: '11.5px',
                            cursor: 'pointer',
                          }}
                        >
                          ✕ Hủy
                        </button>
                      </div>
                    )}

                    {msg.actionStatus === 'EXECUTING' && (
                      <div className="font-mono" style={{ fontSize: '11px', color: '#f6c453' }}>
                        ⏳ Đang thực thi qua Backend & ghi audit_log...
                      </div>
                    )}

                    {msg.actionFeedback && (
                      <div
                        style={{
                          fontSize: '11.5px',
                          color:
                            msg.actionStatus === 'EXECUTED'
                              ? '#34d399'
                              : msg.actionStatus === 'CANCELLED'
                                ? '#94a3b8'
                                : '#fb7185',
                          borderTop: '1px solid rgba(255,255,255,0.08)',
                          paddingTop: '6px',
                        }}
                      >
                        {msg.actionFeedback}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}

            {isThinking && (
              <div style={{ fontSize: '12px', color: '#f6c453', fontStyle: 'italic' }}>
                Mika đang chống cằm suy nghĩ & đối soát dữ liệu...
              </div>
            )}
          </div>

          {/* Slash Command Autocomplete Popover */}
          {inputText.startsWith('/') && (
            <div
              style={{
                borderTop: '1px solid rgba(255,255,255,0.1)',
                background: 'rgba(10,15,28,0.98)',
                padding: '6px 8px',
                display: 'flex',
                flexDirection: 'column',
                gap: '3px',
                maxHeight: '140px',
                overflowY: 'auto',
                flexShrink: 0,
              }}
            >
              {MIKA_SLASH_COMMANDS.filter((c) => c.cmd.startsWith(inputText.split(' ')[0].toLowerCase())).map((sc) => (
                <button
                  key={sc.cmd}
                  type="button"
                  onClick={() => void sendMessage(sc.example)}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: '8px',
                    padding: '5px 8px',
                    borderRadius: '6px',
                    border: 'none',
                    background: 'rgba(255,255,255,0.04)',
                    color: '#e2e8f0',
                    fontSize: '11.5px',
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  <strong className="font-mono" style={{ color: '#f6c453' }}>{sc.cmd}</strong>
                  <span style={{ color: '#94a3b8' }}>{sc.desc}</span>
                </button>
              ))}
            </div>
          )}

          {/* Input Bar with Vietnamese Voice Input (Alt+M) */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(inputText);
            }}
            style={{
              padding: '10px',
              borderTop: '1px solid rgba(255,255,255,0.08)',
              display: 'flex',
              gap: '6px',
              background: 'rgba(6,9,18,0.92)',
              flexShrink: 0,
            }}
          >
            <button
              type="button"
              onClick={toggleVoiceInput}
              title={isListeningVoice ? 'Dừng nghe giọng nói' : 'Nói tiếng Việt với Mika (Web Speech API • Alt+M)'}
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '8px',
                border: isListeningVoice
                  ? '1px solid #ff2a4b'
                  : '1px solid rgba(255,255,255,0.14)',
                background: isListeningVoice
                  ? 'rgba(255,42,75,0.28)'
                  : 'rgba(15,23,42,0.85)',
                color: isListeningVoice ? '#ff2a4b' : '#cbd5e1',
                fontSize: '14px',
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              {isListeningVoice ? '⏹' : '🎙️'}
            </button>
            <input
              type="text"
              value={inputText}
              onFocus={() => {
                isTypingRef.current = true;
              }}
              onBlur={() => {
                isTypingRef.current = false;
              }}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={`Gõ / lệnh nhanh hoặc nhắn Mika (${resolveMikaTerm(prefs.honorific, 'executive')})...`}
              style={{
                flex: 1,
                height: '36px',
                padding: '0 10px',
                borderRadius: '8px',
                border: '1px solid rgba(255,255,255,0.14)',
                background: 'rgba(15,23,42,0.85)',
                color: '#f8fafc',
                fontSize: '12px',
                outline: 'none',
              }}
            />
            <button
              type="submit"
              disabled={isThinking || !inputText.trim()}
              style={{
                height: '36px',
                padding: '0 13px',
                borderRadius: '8px',
                border: 'none',
                background: 'linear-gradient(135deg, #ff2a4b, #e11d48)',
                color: '#fff',
                fontWeight: 700,
                fontSize: '12px',
                cursor: isThinking || !inputText.trim() ? 'not-allowed' : 'pointer',
                opacity: isThinking || !inputText.trim() ? 0.5 : 1,
                whiteSpace: 'nowrap',
              }}
            >
              Gửi
            </button>
          </form>
            </>
          )}
        </div>
      )}

      {/* 4. HEADERLESS COMIC SPEECH / THOUGHT / ALERT / CHEER / WHISPER BUBBLE (60FPS DIAGONAL TRACKING!) */}
      {!isMinimized && !isChatOpen && (bubbleNotice || ephemeralSpeech) && (
        <div
          ref={bubbleRef}
          className={`mika-speech-bubble is-${activeBubbleStyle}`}
          onMouseEnter={() => {
            isBubbleHoveredRef.current = true;
          }}
          onMouseLeave={() => {
            isBubbleHoveredRef.current = false;
          }}
        >
          {/* Minimalist close button — completely hidden until hovering bubble */}
          <button
            type="button"
            className="mika-bubble-close"
            title="Ẩn bong bóng thoại"
            aria-label="Ẩn bong bóng thoại"
            onClick={() => {
              isBubbleHoveredRef.current = false;
              setBubbleNotice(null);
              setEphemeralSpeech(null);
            }}
          >
            ✕
          </button>

          {/* Curved / Sharp Diagonal Comic Tail (Speech, Alert, Cheer, Whisper) */}
          <svg
            ref={bubbleTailDiagRef}
            className="mika-speech-tail-diag"
            style={{
              display: activeBubbleStyle === 'thought' ? 'none' : 'block',
              right: '22px',
            }}
            viewBox="0 -2 30 19"
            fill="none"
            aria-hidden="true"
          >
            <path d={tailStyle.diagPathFill} fill={tailStyle.fill} />
            <path
              d={tailStyle.diagPathStroke}
              stroke={tailStyle.stroke}
              strokeWidth={activeBubbleStyle === 'alert' ? '1.8' : '1.5'}
              strokeDasharray={tailStyle.dash}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </svg>

          {/* Fluffy Thought-Cloud Graduated Dots Trail (○ • ·) for 'thought' bubbles */}
          <svg
            ref={bubbleTailDotsRef}
            className="mika-thought-dots"
            style={{
              display: activeBubbleStyle === 'thought' ? 'block' : 'none',
              right: '20px',
            }}
            viewBox="0 0 32 22"
            fill="none"
            aria-hidden="true"
          >
            <circle cx="8" cy="5" r="4.2" fill={tailStyle.fill} stroke={tailStyle.stroke} strokeWidth="1.4" />
            <circle cx="17.5" cy="12" r="2.9" fill={tailStyle.fill} stroke={tailStyle.stroke} strokeWidth="1.3" />
            <circle cx="25.5" cy="17.5" r="1.9" fill={tailStyle.fill} stroke={tailStyle.stroke} strokeWidth="1.2" />
          </svg>

          {/* Sideways Tail when Mika perches close to top header */}
          <svg
            ref={bubbleTailSideRef}
            className="mika-speech-tail-side"
            style={{ display: 'none', right: '-11px' }}
            viewBox="0 0 14 24"
            fill="none"
            aria-hidden="true"
          >
            <path d="M0 2 C0 6, 8 10, 13 12 C8 14, 0 18, 0 22 Z" fill={tailStyle.fill} />
            <path
              d="M0.8 2 C1 6, 8.2 10, 12.6 12 C8.2 14, 1 18, 0.8 22"
              stroke={tailStyle.stroke}
              strokeWidth="1.5"
              strokeDasharray={tailStyle.dash}
              strokeLinecap="round"
              fill="none"
            />
          </svg>

          <div className="mika-bubble-text">{visibleBubbleText}</div>

          {bubbleNotice && bubbleNotice.quickReplies.length > 0 && (
            <div ref={bubbleActionsRef} className="mika-bubble-actions">
              {bubbleNotice.quickReplies.map((qr) => (
                <button
                  key={`${qr.icon}-${qr.label}`}
                  type="button"
                  className={`mika-bubble-icon-btn tone-${qr.tone || 'accent'}`}
                  data-tooltip={qr.tooltip || qr.label}
                  aria-label={qr.tooltip || qr.label}
                  onClick={() => {
                    playClickPulse();
                    isBubbleHoveredRef.current = false;
                    if (qr.replyText === '__OPEN_TASKS_TAB__') {
                      setBubbleNotice(null);
                      setIsChatOpen(true);
                      setPanelTab('tasks');
                      void refreshExecutiveBriefing();
                    } else if (qr.replyText === '__OPEN_REPORT_TAB__') {
                      setBubbleNotice(null);
                      setIsChatOpen(true);
                      setPanelTab('report');
                      void refreshExecutiveBriefing();
                    } else if (qr.replyText === '__OPEN_CHAT_TAB__') {
                      setBubbleNotice(null);
                      setIsChatOpen(true);
                      setPanelTab('chat');
                    } else if (qr.replyText === '__GOTO_DEPOSITS__') {
                      setBubbleNotice(null);
                      setIsChatOpen(false);
                      pointAtTarget({
                        selector: '.sub-tab-bar .sub-tab-btn:nth-child(2)',
                        label: 'Duyệt Nạp V (SLA 24h)',
                        tab: 'finance',
                      });
                    } else if (qr.replyText === '__GOTO_ELIGIBLE__') {
                      setBubbleNotice(null);
                      setIsChatOpen(false);
                      const firstEligible = briefing.eligibleNonFinancial[0];
                      if (firstEligible?.selector) {
                        pointAtTarget({
                          selector: firstEligible.selector,
                          label: firstEligible.title.slice(0, 28),
                          tab: firstEligible.tab,
                        });
                      } else {
                        requestMikaNavigateTab('operators');
                      }
                    } else if (qr.replyText === '__SNOOZE_30M__') {
                      snoozeUntilRef.current = Date.now() + 30 * 60 * 1000;
                      flashSpeech(qr.reactionText, qr.reactionMood, 4200, qr.reactionStyle || 'whisper');
                    } else if (qr.replyText.toLowerCase().includes('tóm tắt')) {
                      void sendMessage(qr.replyText);
                    } else {
                      flashSpeech(qr.reactionText, qr.reactionMood, 4800, qr.reactionStyle || 'cheer');
                    }
                  }}
                >
                  {qr.icon}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 5. MIKA 60FPS PHYSICS SPRITE OR MINIMIZED PILL */}
      {isMinimized ? (
        <button
          type="button"
          onClick={() => {
            playClickPulse();
            setIsMinimized(false);
            setMikaMood('wave_greet', 2000);
          }}
          style={{
            position: 'fixed',
            right: '18px',
            bottom: '46px',
            zIndex: 9420,
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '7px 13px',
            borderRadius: '999px',
            background: 'rgba(13, 19, 34, 0.95)',
            border: '1px solid rgba(255, 42, 75, 0.5)',
            boxShadow: '0 8px 24px rgba(0,0,0,0.55)',
            color: '#f8fafc',
            fontSize: '12px',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#10b981' }} />
          <span>✨ Gọi Thư Ký Mika</span>
        </button>
      ) : (
        <div ref={actorWrapperRef} className="mika-actor-shell">
          <div
            className={`mika-actor-hit ${isDraggingUI ? 'is-dragging' : ''} ${isChatOpen ? 'is-chat-open' : ''}`}
            onMouseEnter={() => {
              isHoveringMikaRef.current = true;
            }}
            onMouseLeave={() => {
              isHoveringMikaRef.current = false;
            }}
            onPointerDown={handleActorPointerDown}
            onPointerMove={handleActorPointerMove}
            onPointerUp={handleActorPointerUp}
            onDoubleClick={handleActorDoubleClick}
            title="Bấm mở chat • Giữ & kéo đặt Mika lên bất kỳ ô thẻ nào • Nhấp đúp để xoa đầu ✨"
          >
            {/* Hover-reveal mini control strip (stays invisible until hovered so Mika never clutters UI!) */}
            <div className="mika-hover-tools">
              <button
                type="button"
                className="mika-tool-chip"
                onClick={(e) => {
                  e.stopPropagation();
                  playClickPulse();
                  setAnchorSnap({ x: physRef.current.x, y: physRef.current.y });
                  setIsChatOpen((o) => !o);
                }}
              >
                💬 Chat
              </button>
              <button
                type="button"
                className="mika-tool-chip"
                title="Đổi tư thế Ngồi nghỉ / Đứng"
                onClick={(e) => {
                  e.stopPropagation();
                  playClickPulse();
                  const nextClip = physRef.current.posture === 'SITTING' ? 'stand_calm' : 'sit_calm';
                  playClip(nextClip, 1200);
                }}
              >
                🪑
              </button>
              <button
                type="button"
                className="mika-tool-chip"
                title="Để Mika nhảy lên một ô thẻ trên màn hình"
                onClick={(e) => {
                  e.stopPropagation();
                  playClickPulse();
                  const ledges = scanDomPlatforms().filter((l) => !l.isFloor && l.el !== physRef.current.perchedEl);
                  if (ledges.length > 0) {
                    const pick = ledges[Math.floor(Math.random() * ledges.length)];
                    launchParabolicJump(pick.left + pick.width * 0.5, pick.top, pick.el, 'sit_happy_joy');
                  } else {
                    launchParabolicJump(window.innerWidth - 78, getFloorY(), null, 'wave_double', -1);
                  }
                }}
              >
                🧗
              </button>
              <button
                type="button"
                className="mika-tool-chip"
                title="Thu gọn Mika"
                onClick={(e) => {
                  e.stopPropagation();
                  playClickPulse();
                  setIsChatOpen(false);
                  setBubbleNotice(null);
                  setIsMinimized(true);
                }}
              >
                −
              </button>
            </div>

            <canvas
              ref={canvasRef}
              style={{
                width: `${CANVAS_W}px`,
                height: `${CANVAS_H}px`,
                display: 'block',
                filter: 'drop-shadow(0 8px 14px rgba(0, 0, 0, 0.68))',
              }}
            />
          </div>
        </div>
      )}
    </>
  );

  return createPortal(portalContent, document.body);
}
