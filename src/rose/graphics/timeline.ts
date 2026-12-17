import * as THREE from 'three';

export type PhaseId = 'bud' | 'stem' | 'bloom' | 'quote';

export interface PhaseInfo {
  id: PhaseId;
  label: string;
  startSec: number;
}

export const TOTAL_DURATION = 7.0;

export const PHASES: PhaseInfo[] = [
  { id: 'bud', label: 'bud', startSec: 0.0 },
  { id: 'stem', label: 'stem', startSec: 1.12 },
  { id: 'bloom', label: 'bloom', startSec: 2.24 },
  { id: 'quote', label: 'quote', startSec: 5.95 },
];

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function quintic(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

interface CameraKeyframe {
  time: number;
  pos: THREE.Vector3;
  target: THREE.Vector3;
}

const CAMERA_KEYFRAMES: CameraKeyframe[] = [
  // A relaxed seven-second reveal: gather, stem, opening bloom, then a raised hero view.
  { time: 0.0, pos: new THREE.Vector3(0.0, 0.75, 8.6), target: new THREE.Vector3(0.0, 0.58, 0.0) },
  { time: 1.4, pos: new THREE.Vector3(0.18, 0.95, 7.3), target: new THREE.Vector3(0.0, 0.45, 0.0) },
  { time: 2.8, pos: new THREE.Vector3(2.85, 4.15, 6.15), target: new THREE.Vector3(0.0, -0.35, 0.0) },
  { time: 4.2, pos: new THREE.Vector3(-3.15, 3.15, 8.15), target: new THREE.Vector3(0.0, -0.62, 0.0) },
  { time: 5.6, pos: new THREE.Vector3(3.05, 2.75, 8.45), target: new THREE.Vector3(0.0, -0.62, 0.0) },
  { time: 7.0, pos: new THREE.Vector3(0.0, 5.1, 9.8), target: new THREE.Vector3(0.0, -0.65, 0.0) },
];

const posCurve = new THREE.CatmullRomCurve3(
  CAMERA_KEYFRAMES.map((k) => k.pos),
  false,
  'catmullrom',
  0.42
);

const targetCurve = new THREE.CatmullRomCurve3(
  CAMERA_KEYFRAMES.map((k) => k.target),
  false,
  'catmullrom',
  0.42
);

/**
 * Maps elapsed seconds [0..7] to normalized curve parameter u [0..1]
 * matching the exact keyframe timestamps smoothly.
 */
function timeToCurveU(elapsed: number): number {
  const t = clamp(elapsed, 0, TOTAL_DURATION);
  const n = CAMERA_KEYFRAMES.length;
  for (let i = 0; i < n - 1; i++) {
    const k0 = CAMERA_KEYFRAMES[i];
    const k1 = CAMERA_KEYFRAMES[i + 1];
    if (t <= k1.time) {
      const local = (t - k0.time) / Math.max(0.0001, k1.time - k0.time);
      const u0 = i / (n - 1);
      const u1 = (i + 1) / (n - 1);
      return u0 + (u1 - u0) * local;
    }
  }
  return 1.0;
}

export interface TimelineSnapshot {
  elapsed: number;
  progress: number; // 0..1
  activePhase: PhaseId;
  gatherProgress: number; // 0..1
  stemProgress: number; // 0..1
  bloomProgress: number; // 0..1
  macroDim: number; // 0..1
  sentenceCount: number; // 0..22186
  languageCount: number; // 0..117
  quoteOpacity: number; // 0..1
  isComplete: boolean;
}

export function evaluateTimeline(elapsedRaw: number): TimelineSnapshot {
  const elapsed = clamp(elapsedRaw, 0, TOTAL_DURATION);
  const progress = elapsed / TOTAL_DURATION;

  let activePhase: PhaseId = 'bud';
  if (elapsed >= 5.95) activePhase = 'quote';
  else if (elapsed >= 2.24) activePhase = 'bloom';
  else if (elapsed >= 1.12) activePhase = 'stem';

  // Seven-second reveal: the words gather first, the stem follows, then the petals
  // open from the outside inward and settle into the finished rose.
  const gatherProgress = 0.12 + 0.88 * quintic(elapsed / 1.89);
  const stemProgress = quintic((elapsed - 0.77) / 2.52);
  const bloomProgress = quintic((elapsed - 2.03) / 3.92);

  // Keep the rose evenly illuminated; there is no macro typography pass.
  const macroDim = 0.0;

  // Let the counters finish with the flower rather than stretching the intro.
  let sentenceCount = 0;
  if (elapsed <= 2.52) {
    sentenceCount = Math.round(20500 * Math.pow(smoothstep(0.0, 2.52, elapsed), 0.78));
  } else if (elapsed <= 3.64) {
    sentenceCount = Math.round(20500 + (22186 - 20500) * smoothstep(2.52, 3.64, elapsed));
  } else {
    sentenceCount = 22186;
  }

  const languageCount = elapsed <= 0.07 ? 1 : Math.min(117, Math.round(1 + 116 * smoothstep(0.07, 2.24, elapsed)));

  // The final message appears as the rose finishes opening.
  const quoteOpacity = smoothstep(5.95, 7.0, elapsed);

  return {
    elapsed,
    progress,
    activePhase,
    gatherProgress,
    stemProgress,
    bloomProgress,
    macroDim,
    sentenceCount,
    languageCount,
    quoteOpacity,
    isComplete: elapsed >= TOTAL_DURATION,
  };
}

export function sampleCameraCurve(
  elapsed: number,
  outPos: THREE.Vector3,
  outTarget: THREE.Vector3
): void {
  const u = timeToCurveU(elapsed);
  posCurve.getPointAt(u, outPos);
  targetCurve.getPointAt(u, outTarget);
}
