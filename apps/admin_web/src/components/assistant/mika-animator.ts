import type { MikaAnimationKey } from '../../lib/mika-store';

export type MikaPosture = 'STANDING' | 'SITTING';

export type MikaClipName =
  | 'stand_calm'
  | 'run_right'
  | 'run_left'
  | 'wave_double'
  | 'polite_bow'
  | 'present_point'
  | 'shy_warn'
  | 'sit_calm'
  | 'sit_thinking'
  | 'sit_sleepy'
  | 'sit_happy_joy'
  | 'sit_listen'
  | 'curious_glance'
  | 'land_absorb';

export interface KeyframeStep {
  row: MikaAnimationKey;
  frame: number;
  ms: number;
}

export interface MikaClipDefinition {
  posture: MikaPosture;
  loop: boolean;
  steps: KeyframeStep[];
}

/**
 * Hand-tuned keyframe sequencer exploiting all 73 frames across 11 sprite rows:
 * - Natural long hold poses + crisp 90-120ms blinks (never frantic 6fps metronome loops!)
 * - Strict posture continuity (STANDING vs SITTING)
 * - Directional gaze poses handled separately by resolveGazePose() so her head NEVER spins!
 */
export const MIKA_CLIPS: Record<MikaClipName, MikaClipDefinition> = {
  // Row 1 (idle_blink 0..5): Calm breathing stance with realistic 3-second blink cadence
  stand_calm: {
    posture: 'STANDING',
    loop: true,
    steps: [
      { row: 'idle_blink', frame: 0, ms: 2600 },
      { row: 'idle_blink', frame: 1, ms: 85 },
      { row: 'idle_blink', frame: 2, ms: 115 },
      { row: 'idle_blink', frame: 3, ms: 90 },
      { row: 'idle_blink', frame: 4, ms: 2100 },
      { row: 'idle_blink', frame: 5, ms: 520 },
      { row: 'idle_blink', frame: 0, ms: 1800 },
      { row: 'idle_blink', frame: 1, ms: 80 },
      { row: 'idle_blink', frame: 2, ms: 105 },
      { row: 'idle_blink', frame: 3, ms: 90 },
    ],
  },

  // Row 2 (run_right 0..7): Full 8-frame running stride
  run_right: {
    posture: 'STANDING',
    loop: true,
    steps: [0, 1, 2, 3, 4, 5, 6, 7].map((frame) => ({ row: 'run_right', frame, ms: 92 })),
  },

  // Row 3 (run_left 0..7): Full 8-frame running stride (symmetrical)
  run_left: {
    posture: 'STANDING',
    loop: true,
    steps: [0, 1, 2, 3, 4, 5, 6, 7].map((frame) => ({ row: 'run_left', frame, ms: 92 })),
  },

  // Row 4 (wave_greet 0..3): Friendly natural double-wave, settles cleanly back to warm stance
  wave_double: {
    posture: 'STANDING',
    loop: false,
    steps: [
      { row: 'wave_greet', frame: 0, ms: 110 },
      { row: 'wave_greet', frame: 1, ms: 110 },
      { row: 'wave_greet', frame: 2, ms: 170 },
      { row: 'wave_greet', frame: 1, ms: 110 },
      { row: 'wave_greet', frame: 2, ms: 170 },
      { row: 'wave_greet', frame: 3, ms: 160 },
      { row: 'wave_greet', frame: 0, ms: 420 },
    ],
  },

  // Row 6 (bow_shy 0..7): Respectful executive bow after completing an approved order
  polite_bow: {
    posture: 'STANDING',
    loop: false,
    steps: [
      { row: 'bow_shy', frame: 0, ms: 140 },
      { row: 'bow_shy', frame: 1, ms: 130 },
      { row: 'bow_shy', frame: 2, ms: 130 },
      { row: 'bow_shy', frame: 3, ms: 700 },
      { row: 'bow_shy', frame: 4, ms: 150 },
      { row: 'bow_shy', frame: 5, ms: 160 },
      { row: 'bow_shy', frame: 7, ms: 580 },
    ],
  },

  // Row 6 (bow_shy 5..7): Presenting / pointing gesture toward a highlighted UI element!
  present_point: {
    posture: 'STANDING',
    loop: false,
    steps: [
      { row: 'bow_shy', frame: 5, ms: 130 },
      { row: 'bow_shy', frame: 6, ms: 130 },
      { row: 'bow_shy', frame: 7, ms: 2600 },
      { row: 'bow_shy', frame: 6, ms: 160 },
      { row: 'bow_shy', frame: 5, ms: 300 },
    ],
  },

  // Row 6 (bow_shy 1..4): Apologetic / warning concern (duplicate FT, error, late-night caution)
  shy_warn: {
    posture: 'STANDING',
    loop: false,
    steps: [
      { row: 'bow_shy', frame: 1, ms: 220 },
      { row: 'bow_shy', frame: 2, ms: 240 },
      { row: 'bow_shy', frame: 3, ms: 1050 },
      { row: 'bow_shy', frame: 2, ms: 240 },
      { row: 'bow_shy', frame: 4, ms: 450 },
    ],
  },

  // Row 7 + Row 8: CALM, STILL, NATURAL SITTING (holds centered pose for 3+ seconds with soft blinks!)
  sit_calm: {
    posture: 'SITTING',
    loop: true,
    steps: [
      { row: 'sit_idle', frame: 2, ms: 3200 },
      { row: 'sit_think', frame: 2, ms: 125 }, // gentle seated blink
      { row: 'sit_idle', frame: 2, ms: 2800 },
      { row: 'sit_think', frame: 5, ms: 2600 }, // hands folded peacefully in lap
      { row: 'sit_think', frame: 2, ms: 120 },
      { row: 'sit_think', frame: 5, ms: 2200 },
      { row: 'sit_idle', frame: 1, ms: 420 },  // subtle relaxed head tilt
      { row: 'sit_idle', frame: 2, ms: 1800 },
    ],
  },

  // Row 8 (sit_think 0..5): Contemplative hand-on-chin while LLM thinks / analyzes
  sit_thinking: {
    posture: 'SITTING',
    loop: true,
    steps: [
      { row: 'sit_think', frame: 5, ms: 220 },
      { row: 'sit_think', frame: 0, ms: 260 },
      { row: 'sit_think', frame: 1, ms: 1150 },
      { row: 'sit_think', frame: 2, ms: 620 },
      { row: 'sit_think', frame: 3, ms: 980 },
      { row: 'sit_think', frame: 4, ms: 980 },
      { row: 'sit_think', frame: 1, ms: 850 },
    ],
  },

  // Row 8 (sit_think): Slow peaceful late-night dozing (22:30 - 04:30)
  sit_sleepy: {
    posture: 'SITTING',
    loop: true,
    steps: [
      { row: 'sit_think', frame: 5, ms: 2600 },
      { row: 'sit_think', frame: 0, ms: 460 },
      { row: 'sit_think', frame: 2, ms: 3200 }, // eyes softly closed dozing
      { row: 'sit_think', frame: 0, ms: 540 },
      { row: 'sit_idle', frame: 2, ms: 1400 },
    ],
  },

  // Row 9 (sit_happy 0..5): Joyful closed-eye smile (^ ^) on petting, approval, or meal check!
  sit_happy_joy: {
    posture: 'SITTING',
    loop: false,
    steps: [
      { row: 'sit_happy', frame: 1, ms: 160 },
      { row: 'sit_happy', frame: 2, ms: 160 },
      { row: 'sit_happy', frame: 3, ms: 1150 }, // happy ^ ^ closed-eye smile hold
      { row: 'sit_happy', frame: 4, ms: 380 },
      { row: 'sit_happy', frame: 1, ms: 650 },
    ],
  },

  // Row 9 + Row 8: Calm attentive seated listening when Admin is typing in chat
  sit_listen: {
    posture: 'SITTING',
    loop: true,
    steps: [
      { row: 'sit_happy', frame: 1, ms: 2400 },
      { row: 'sit_think', frame: 2, ms: 115 },
      { row: 'sit_happy', frame: 4, ms: 2200 },
      { row: 'sit_think', frame: 2, ms: 115 },
      { row: 'sit_happy', frame: 1, ms: 1800 },
    ],
  },

  // Row 10 + Row 11: Gentle one-shot curious glance (smooth ping-pong, NEVER spins in circles!)
  curious_glance: {
    posture: 'STANDING',
    loop: false,
    steps: [
      { row: 'look_around', frame: 0, ms: 360 },
      { row: 'look_around', frame: 2, ms: 420 },
      { row: 'look_around', frame: 3, ms: 850 },
      { row: 'look_around', frame: 2, ms: 320 },
      { row: 'look_around', frame: 0, ms: 360 },
    ],
  },

  // Row 5 (jump[4]): Brief 140ms landing recovery crouch
  land_absorb: {
    posture: 'STANDING',
    loop: false,
    steps: [{ row: 'jump', frame: 4, ms: 145 }],
  },
};

/**
 * Physics-synchronized jump/fall frame resolver using all 5 frames of Row 5 (jump 0..4):
 * 0 = crouch takeoff, 1 = rising, 2 = apex float, 3 = falling, 4 = landing absorb.
 */
export function resolveJumpFrame(
  mode: 'JUMPING' | 'FALLING' | 'DRAGGING',
  jumpProgress: number,
  vy: number,
  nowMs: number,
): { row: MikaAnimationKey; frame: number } {
  if (mode === 'DRAGGING') {
    const dangle = Math.floor(nowMs / 360) % 2 === 0 ? 2 : 1;
    return { row: 'jump', frame: dangle };
  }
  if (mode === 'FALLING') {
    return { row: 'jump', frame: vy < 210 ? 2 : 3 };
  }
  if (jumpProgress < 0.14) return { row: 'jump', frame: 0 };
  if (jumpProgress < 0.38) return { row: 'jump', frame: 1 };
  if (jumpProgress < 0.68) return { row: 'jump', frame: 2 };
  if (jumpProgress < 0.92) return { row: 'jump', frame: 3 };
  return { row: 'jump', frame: 4 };
}

/**
 * Exact Directional Cursor Gaze Pose Mapper (ZERO head spinning & ZERO seated body flipping!):
 * - SITTING: Uses ALL native left/center/right/up/down seated frames across Rows 7, 8, 9
 *   with `flip: false` so Mika's seated torso stays 100% grounded while her head pans smoothly!
 * - STANDING: Maps true elevation & lateral angle onto Row 10/11 with damped facing flip.
 */
export function resolveCursorGazePose(
  dx: number,
  dy: number, // negative = cursor is ABOVE Mika's head; positive = cursor is BELOW
  posture: MikaPosture,
  isBlinking: boolean,
  standingFacing: 1 | -1 = dx >= 0 ? 1 : -1,
): { row: MikaAnimationKey; frame: number; desiredFacing: 1 | -1; flip: boolean } {
  const desiredFacing: 1 | -1 = dx >= 0 ? 1 : -1;
  const absX = Math.abs(dx);
  // Elevation angle in degrees: +90 straight up, 0 eye-level, -90 straight down
  const elevDeg = Math.atan2(-dy, Math.max(absX, 1)) * (180 / Math.PI);

  if (posture === 'SITTING') {
    // Seated sprite rows (Row 7 sit_idle 0..5, Row 8 sit_think 0..5, Row 9 sit_happy 0..5)
    // ALREADY have true native Right -> Center -> Left -> Up -> Down head angles!
    // Never flip the seated body (`flip: false`) so her head turns naturally without snapping!
    if (isBlinking) {
      return { row: 'sit_think', frame: 2, desiredFacing, flip: false };
    }

    // 1. Cursor ABOVE seated Mika (Row 9: sit_happy[1]=up-center, [2]=up-right, [4]=up-left, [5]=high up-left)
    if (elevDeg >= 18) {
      if (dx <= -115 && elevDeg >= 36) {
        return { row: 'sit_happy', frame: 5, desiredFacing, flip: false }; // High up-left
      }
      if (dx <= -46) {
        return { row: 'sit_happy', frame: 4, desiredFacing, flip: false }; // Mid up-left
      }
      if (dx >= 46) {
        return { row: 'sit_happy', frame: 2, desiredFacing, flip: false }; // Up-right
      }
      return { row: 'sit_happy', frame: 1, desiredFacing, flip: false }; // Warm up-center
    }

    // 2. Cursor BELOW perched seated Mika (Row 7 [5]=down-left, [0]=down-right; Row 8 [5]=down-center)
    if (elevDeg <= -20) {
      if (dx <= -46) {
        return { row: 'sit_idle', frame: 5, desiredFacing, flip: false }; // Looking down-left
      }
      if (dx >= 46) {
        return { row: 'sit_idle', frame: 0, desiredFacing, flip: false }; // Looking down-right
      }
      return { row: 'sit_think', frame: 5, desiredFacing, flip: false }; // Looking calmly down-center
    }

    // 3. Eye-level full 5-angle smooth horizontal head pan across Row 7 (sit_idle 0..4)!
    //    [4] Far Left -> [3] Slight Left -> [2] Center -> [1] Slight Right -> [0] Far Right
    if (dx >= 150) {
      return { row: 'sit_idle', frame: 0, desiredFacing, flip: false };
    }
    if (dx >= 46) {
      return { row: 'sit_idle', frame: 1, desiredFacing, flip: false };
    }
    if (dx <= -150) {
      return { row: 'sit_idle', frame: 4, desiredFacing, flip: false };
    }
    if (dx <= -46) {
      return { row: 'sit_idle', frame: 3, desiredFacing, flip: false };
    }
    return { row: 'sit_idle', frame: 2, desiredFacing, flip: false };
  }

  // STANDING directional gaze using Row 10 (look_up 0..7) & Row 11 (look_around 0..7)
  const standFlip = standingFacing === -1;
  if (isBlinking) {
    return { row: 'idle_blink', frame: 2, desiredFacing, flip: standFlip };
  }
  if (elevDeg >= 62) {
    return { row: 'look_around', frame: 7, desiredFacing, flip: standFlip }; // Looking almost straight overhead
  }
  if (elevDeg >= 44) {
    return { row: 'look_around', frame: 5, desiredFacing, flip: standFlip }; // Looking high diagonal up
  }
  if (elevDeg >= 24) {
    return { row: 'look_around', frame: 3, desiredFacing, flip: standFlip }; // Looking medium up-side
  }
  if (elevDeg >= 6) {
    return { row: 'look_around', frame: 1, desiredFacing, flip: standFlip }; // Gentle up-side glance
  }
  if (elevDeg >= -16) {
    return { row: 'look_up', frame: absX > 160 ? 3 : 2, desiredFacing, flip: standFlip }; // Eye-level side glance
  }
  // Cursor is BELOW Mika (e.g. Mika is perched high on a KPI card watching Admin click the table below!)
  return { row: 'look_up', frame: 5, desiredFacing, flip: standFlip };
}

/** Map legacy high-level mood names from Backend/Store into rich semantic clips */
export function mapMoodToClip(mood: MikaAnimationKey, currentPosture: MikaPosture): MikaClipName {
  switch (mood) {
    case 'wave_greet':
      return currentPosture === 'SITTING' ? 'sit_happy_joy' : 'wave_double';
    case 'bow_shy':
      return 'shy_warn';
    case 'sit_happy':
      return 'sit_happy_joy';
    case 'sit_think':
      return 'sit_thinking';
    case 'sit_idle':
      return 'sit_calm';
    case 'look_up':
    case 'look_around':
      return currentPosture === 'SITTING' ? 'sit_listen' : 'curious_glance';
    case 'run_right':
      return 'run_right';
    case 'run_left':
      return 'run_left';
    default:
      return currentPosture === 'SITTING' ? 'sit_calm' : 'stand_calm';
  }
}

