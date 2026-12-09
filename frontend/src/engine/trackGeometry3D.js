import * as THREE from 'three';

/**
 * Pure 3D circuit geometry & typing-driven car physics engine.
 * Translates Addendum A1 `trackProfile` segments:
 *   - STRAIGHT -> long open high-speed plains
 *   - KINK     -> gentle directional sweep
 *   - CORNER   -> medium apex bend with banking
 *   - HAIRPIN  -> tight technical switchback with elevation/banking
 */

const SEG_ANGLE = {
  STRAIGHT: 0,
  KINK: 0.38,
  CORNER: 0.95,
  HAIRPIN: 1.75,
};

const SEG_SPEED_MULT = {
  STRAIGHT: 1.18,
  KINK: 1.0,
  CORNER: 0.85,
  HAIRPIN: 0.7,
};

/**
 * Generate control points and a smooth 3D Catmull-Rom curve from trackProfile.
 * @param {{ totalChars: number, segments: Array<{ i: number, type: string, from: number, to: number, difficulty: number, dir?: 'L'|'R'|null }> } | null} profile
 */
export function buildTrackSpline(profile) {
  const totalChars = Math.max(1, profile?.totalChars || 200);
  const segments =
    profile?.segments?.length > 0
      ? profile.segments
      : [{ i: 0, type: 'STRAIGHT', from: 0, to: totalChars, difficulty: 0.1, dir: null }];

  const controlPoints = [new THREE.Vector3(0, 0, 0)];
  let x = 0;
  let y = 0;
  let z = 0;
  let heading = 0; // radians in XZ plane

  const segmentMeta = [];

  for (const seg of segments) {
    const spanChars = Math.max(1, seg.to - seg.from);
    const len = Math.max(14, spanChars * 1.45);
    const sign = seg.dir === 'R' ? -1 : seg.dir === 'L' ? 1 : 0;
    const totalTurn = (SEG_ANGLE[seg.type] || 0) * sign;
    const steps = seg.type === 'STRAIGHT' ? 2 : 4;
    const stepLen = len / steps;

    for (let s = 1; s <= steps; s += 1) {
      heading += totalTurn / steps;
      x += Math.sin(heading) * stepLen;
      z -= Math.cos(heading) * stepLen;
      // Subtle elevation undulation on corners/hairpins while STRAIGHT plains stay level
      if (seg.type === 'HAIRPIN') y += 0.65;
      else if (seg.type === 'CORNER') y += 0.25 * sign;
      else y *= 0.85;
      controlPoints.push(new THREE.Vector3(x, y, z));
    }

    segmentMeta.push({
      ...seg,
      sStart: seg.from / totalChars,
      sEnd: seg.to / totalChars,
    });
  }

  const curve = new THREE.CatmullRomCurve3(controlPoints, false, 'catmullrom', 0.45);
  const totalLength = curve.getLength();

  const findSegmentAtS = (s) => {
    const clamped = Math.max(0, Math.min(1, s));
    for (const seg of segmentMeta) {
      if (clamped >= seg.sStart && clamped <= seg.sEnd) return seg;
    }
    return segmentMeta[segmentMeta.length - 1];
  };

  return {
    curve,
    totalLength,
    segmentMeta,
    findSegmentAtS,
  };
}

/**
 * Update a car's visual kinematics at 60 fps.
 * - Spline position `s` advances smoothly via lerp toward authoritative `targetS` and NEVER jumps backwards.
 * - Instantaneous `speedKmh` accelerates with fast typing (`rollingWpm`), coasts/decelerates when idle,
 *   and dips + shakes laterally on uncorrected typing errors.
 *
 * @param {{ s: number, speedKmh: number, throttle: number, slip: number }} prev
 * @param {number} targetS Normalized progress [0..1]
 * @param {number} rollingWpm Live WPM
 * @param {boolean} hasError Active error in buffer
 * @param {string} segType STRAIGHT | KINK | CORNER | HAIRPIN
 * @param {number} dtSeconds Frame delta in seconds
 * @param {number} msSinceLastKey
 */
export function computeCarKinematics(
  prev,
  targetS,
  rollingWpm,
  hasError,
  segType = 'STRAIGHT',
  dtSeconds = 0.016,
  msSinceLastKey = 0
) {
  const dt = Math.min(0.1, Math.max(0.001, dtSeconds));

  // Authoritative progress never moves backwards
  const clampedTarget = Math.max(prev.s, Math.min(1, targetS));
  const lerpAlpha = 1 - Math.exp(-10 * dt);
  const nextS = Math.max(prev.s, prev.s + (clampedTarget - prev.s) * lerpAlpha);

  // Idle drag if no keystroke for > 350 ms
  const idleFactor = msSinceLastKey > 350 ? Math.exp(-(msSinceLastKey - 350) / 900) : 1;
  const segMult = SEG_SPEED_MULT[segType] || 1;
  const errorPenalty = hasError ? 0.45 : 1;

  // Map 0..180 WPM -> 0..320 km/h
  const targetKmh = Math.min(340, rollingWpm * 1.95 * segMult * idleFactor * errorPenalty);
  const accelRate = targetKmh > prev.speedKmh ? 5.5 : 3.2; // Brake/coast faster on idle/error
  const speedKmh = prev.speedKmh + (targetKmh - prev.speedKmh) * (1 - Math.exp(-accelRate * dt));

  const throttle = Math.max(0, Math.min(1, (rollingWpm / 140) * idleFactor * errorPenalty));
  const targetSlip = hasError ? 1 : segType === 'HAIRPIN' && rollingWpm > 90 ? 0.25 : 0;
  const slip = prev.slip + (targetSlip - prev.slip) * (1 - Math.exp(-12 * dt));

  return { s: nextS, speedKmh, throttle, slip };
}
