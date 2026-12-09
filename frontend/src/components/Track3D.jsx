import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { buildTrackSpline, computeCarKinematics } from '../engine/trackGeometry3D.js';
import { getCarIdentity } from '../engine/carLivery.js';
import { liveProgressMap } from '../stores/raceStore.js';
import {
  CAMERA_MODES,
  CAR_MODELS,
  TRACK_SCENES,
  useSettingsStore,
} from '../stores/settingsStore.js';

const SCENE_PRESETS = {
  suzuka: {
    label: 'Night Suzuka',
    skyTop: '#060913',
    skyBottom: '#111a2e',
    sunColor: null,
    horizonGlow: 'rgba(0, 229, 255, 0.22)',
    mountainDark: '#0b101e',
    mountainEdge: 'rgba(0, 229, 255, 0.35)',
    roadFill: '#121723',
    railColor: '#00E5FF',
    centerColor: 'rgba(241, 245, 249, 0.32)',
    curbA: '#00E5FF',
    curbB: '#FF4D6D',
    stars: true,
    snow: false,
    skyline: true,
  },
  monaco: {
    label: 'Monaco Sunset',
    skyTop: '#160b24',
    skyBottom: '#6d213c',
    sunColor: '#ff7a38',
    horizonGlow: 'rgba(255, 122, 56, 0.34)',
    mountainDark: '#1c1026',
    mountainEdge: 'rgba(255, 166, 94, 0.45)',
    roadFill: '#181421',
    railColor: '#FF7A38',
    centerColor: 'rgba(255, 232, 200, 0.35)',
    curbA: '#FF7A38',
    curbB: '#F8FAFC',
    stars: false,
    snow: false,
    skyline: true,
  },
  cyber: {
    label: 'Neon Cybergrid',
    skyTop: '#080416',
    skyBottom: '#2d0c4e',
    sunColor: '#ff2e93',
    horizonGlow: 'rgba(255, 46, 147, 0.3)',
    mountainDark: '#120726',
    mountainEdge: 'rgba(255, 46, 147, 0.65)',
    roadFill: '#0e0b1a',
    railColor: '#d946ef',
    centerColor: 'rgba(0, 229, 255, 0.45)',
    curbA: '#00E5FF',
    curbB: '#ff2e93',
    stars: true,
    snow: false,
    skyline: false,
  },
  alpine: {
    label: 'Alpine Pass',
    skyTop: '#0c1829',
    skyBottom: '#26415e',
    sunColor: '#bae6fd',
    horizonGlow: 'rgba(186, 230, 253, 0.25)',
    mountainDark: '#17273b',
    mountainEdge: 'rgba(224, 242, 254, 0.55)',
    roadFill: '#151c27',
    railColor: '#7dd3fc',
    centerColor: 'rgba(224, 242, 254, 0.4)',
    curbA: '#38bdf8',
    curbB: '#f1f5f9',
    stars: false,
    snow: true,
    skyline: false,
  },
};

function computeGear(speedKmh) {
  if (speedKmh < 8) return 'N';
  if (speedKmh < 55) return 'G1';
  if (speedKmh < 105) return 'G2';
  if (speedKmh < 160) return 'G3';
  if (speedKmh < 220) return 'G4';
  if (speedKmh < 280) return 'G5';
  return 'G6';
}

function getDriverTag(name = '') {
  const clean = String(name).replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return (clean.slice(0, 3) || 'DRV').padEnd(3, 'X');
}

/**
 * Draw sculpted 2.5D/3D projected car silhouette based on `carModel`:
 * 'formula' | 'gt3' | 'hypercar' | 'interceptor'
 */
function drawProjectedCar(ctx, { cx, cy, scale, yawRoll, identity, isYou, isGhost, carModel, drsOpen, hasError, idleBrake }) {
  const w = Math.max(12, 46 * scale);
  const h = Math.max(6, 20 * scale);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(yawRoll * 0.35);
  if (isGhost) {
    ctx.globalAlpha = 0.45;
  }

  // Soft ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.fillRect(-w * 0.62, h * 0.18, w * 1.24, h * 0.42);

  // Player underglow pulse
  if (isYou && !isGhost) {
    ctx.fillStyle = drsOpen ? 'rgba(168, 85, 247, 0.28)' : 'rgba(0, 229, 255, 0.22)';
    ctx.fillRect(-w * 0.68, h * 0.08, w * 1.36, h * 0.48);
  }

  const primary = isYou ? '#00E5FF' : identity.primary;
  const trim = isYou ? '#FFFFFF' : identity.stripe;

  // Wide rear tyres
  ctx.fillStyle = '#090b10';
  ctx.fillRect(-w * 0.56, -h * 0.1, w * 0.16, h * 0.48);
  ctx.fillRect(w * 0.4, -h * 0.1, w * 0.16, h * 0.48);

  if (carModel === 'gt3') {
    // GT3 Coupe: wide front splitter, muscular fenders, roof canopy, tall swan-neck rear wing
    ctx.fillStyle = primary;
    ctx.beginPath();
    ctx.moveTo(-w * 0.46, h * 0.25);
    ctx.lineTo(-w * 0.38, -h * 0.42);
    ctx.lineTo(w * 0.38, -h * 0.42);
    ctx.lineTo(w * 0.46, h * 0.25);
    ctx.closePath();
    ctx.fill();

    // Windshield / cabin roof
    ctx.fillStyle = '#0c1220';
    ctx.fillRect(-w * 0.28, -h * 0.56, w * 0.56, h * 0.38);

    // Tall rear GT wing
    ctx.fillStyle = trim;
    ctx.fillRect(-w * 0.54, -h * 0.78, w * 1.08, Math.max(2, h * 0.16));
    ctx.fillRect(-w * 0.32, -h * 0.62, Math.max(1.5, w * 0.05), h * 0.24);
    ctx.fillRect(w * 0.27, -h * 0.62, Math.max(1.5, w * 0.05), h * 0.24);
  } else if (carModel === 'hypercar') {
    // Le Mans Hypercar: sleek widebody + dorsal fin + continuous LED lightbar
    ctx.fillStyle = primary;
    ctx.beginPath();
    ctx.moveTo(-w * 0.52, h * 0.22);
    ctx.lineTo(-w * 0.32, -h * 0.35);
    ctx.lineTo(0, -h * 0.62);
    ctx.lineTo(w * 0.32, -h * 0.35);
    ctx.lineTo(w * 0.52, h * 0.22);
    ctx.closePath();
    ctx.fill();

    // Bubble canopy & dorsal shark fin
    ctx.fillStyle = '#090e1a';
    ctx.fillRect(-w * 0.2, -h * 0.5, w * 0.4, h * 0.32);
    ctx.fillStyle = trim;
    ctx.fillRect(-Math.max(1, w * 0.03), -h * 0.72, Math.max(2, w * 0.06), h * 0.4);
  } else if (carModel === 'interceptor') {
    // Cyber Wedge: stealth faceted delta silhouette + neon wingtips
    ctx.fillStyle = '#111624';
    ctx.strokeStyle = primary;
    ctx.lineWidth = Math.max(1.2, 2 * scale);
    ctx.beginPath();
    ctx.moveTo(-w * 0.58, h * 0.2);
    ctx.lineTo(0, -h * 0.68);
    ctx.lineTo(w * 0.58, h * 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = drsOpen ? '#a855f7' : trim;
    ctx.fillRect(-w * 0.42, -h * 0.18, w * 0.84, Math.max(1.5, h * 0.1));
  } else {
    // Default Formula Open-Wheel: narrow monocoque, halo cockpit, twin wing endplates
    ctx.fillStyle = primary;
    ctx.beginPath();
    ctx.moveTo(-w * 0.42, h * 0.22);
    ctx.lineTo(-w * 0.22, -h * 0.36);
    ctx.lineTo(w * 0.22, -h * 0.36);
    ctx.lineTo(w * 0.42, h * 0.22);
    ctx.closePath();
    ctx.fill();

    // Airbox & halo
    ctx.fillStyle = '#0c111d';
    ctx.fillRect(-w * 0.13, -h * 0.56, w * 0.26, h * 0.34);

    // DRS-reactive rear wing
    ctx.fillStyle = drsOpen ? '#a855f7' : trim;
    ctx.fillRect(-w * 0.5, -h * 0.66, w, Math.max(2, h * 0.15));
    ctx.fillStyle = primary;
    ctx.fillRect(-w * 0.52, -h * 0.7, Math.max(2, w * 0.06), h * 0.5);
    ctx.fillRect(w * 0.46, -h * 0.7, Math.max(2, w * 0.06), h * 0.5);
  }

  // Rear rain light / twin brake lights + DRS afterburner flame
  ctx.fillStyle = hasError || idleBrake ? '#FF4D6D' : drsOpen ? '#a855f7' : '#10b981';
  if (carModel === 'hypercar') {
    ctx.fillRect(-w * 0.36, -h * 0.04, w * 0.72, Math.max(2, h * 0.11));
  } else {
    ctx.fillRect(-w * 0.07, -h * 0.02, w * 0.14, Math.max(2, h * 0.14));
  }

  if (drsOpen && !isGhost) {
    ctx.fillStyle = 'rgba(0, 229, 255, 0.75)';
    ctx.beginPath();
    ctx.moveTo(-w * 0.16, h * 0.1);
    ctx.lineTo(0, h * 0.65);
    ctx.lineTo(w * 0.16, h * 0.1);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Track3D — Hyper-fast zero-WebGL-lag 60 fps 3D Perspective Projection Track.
 * Projects the real `buildTrackSpline(trackProfile)` 3D coordinates through a camera basis,
 * renders changeable environments (`Night Suzuka`, `Monaco Sunset`, `Neon Cybergrid`, `Alpine Pass`),
 * changeable car models (`F1 Aero`, `GT3 Coupe`, `Le Mans Hyper`, `Cyber Wedge`),
 * DRS speed streaks, cornering slip sparks, floating callsign tags, and SVG minimap.
 */
export function Track3D({
  trackProfile,
  participants = [],
  currentUserId,
  totalChars = 200,
  onFallbackUnavailable,
}) {
  const canvasRef = useRef(null);
  const gearRef = useRef(null);
  const sectorRef = useRef(null);
  const drsRef = useRef(null);
  const slipRef = useRef(null);
  const throttleBarRef = useRef(null);
  const speedRef = useRef(null);
  const dotRefs = useRef(new Map());

  const carModel = useSettingsStore((s) => s.carModel);
  const trackScene = useSettingsStore((s) => s.trackScene);
  const cameraMode = useSettingsStore((s) => s.cameraMode);
  const updateLocal = useSettingsStore((s) => s.updateLocal);

  const settingsRef = useRef({ carModel, trackScene, cameraMode });
  settingsRef.current = { carModel, trackScene, cameraMode };

  const participantsRef = useRef(participants);
  participantsRef.current = participants;
  const trackProfileRef = useRef(trackProfile);
  trackProfileRef.current = trackProfile;
  const onFallbackRef = useRef(onFallbackUnavailable);
  onFallbackRef.current = onFallbackUnavailable;

  // Precompute spline samples once per trackProfile (Race/Practice memoize it stably)
  const trackData = useMemo(() => {
    const spline = buildTrackSpline(trackProfile);
    const sampleCount = 140;
    const roadSamples = [];
    const up = new THREE.Vector3(0, 1, 0);

    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;

    for (let i = 0; i <= sampleCount; i += 1) {
      const s = i / sampleCount;
      const pt = spline.curve.getPointAt(s);
      const tan = spline.curve.getTangentAt(s).normalize();
      const right = new THREE.Vector3().crossVectors(tan, up).normalize();
      const seg = spline.findSegmentAtS(s);
      roadSamples.push({
        s,
        pt,
        tan,
        right,
        segType: seg?.type || 'STRAIGHT',
        segDir: seg?.dir || null,
      });
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.z < minZ) minZ = pt.z;
      if (pt.z > maxZ) maxZ = pt.z;
    }

    const spanX = Math.max(10, maxX - minX);
    const spanZ = Math.max(10, maxZ - minZ);
    const mapX = (x) => 10 + ((x - minX) / spanX) * 100;
    const mapY = (z) => 10 + ((z - minZ) / spanZ) * 52;
    const minimapPath = roadSamples
      .filter((_, i) => i % 3 === 0)
      .map((r, i) => `${i === 0 ? 'M' : 'L'} ${mapX(r.pt.x).toFixed(1)} ${mapY(r.pt.z).toFixed(1)}`)
      .join(' ');

    return { spline, roadSamples, minimapPath, mapX, mapY };
  }, [trackProfile]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) {
      onFallbackRef.current?.();
      return undefined;
    }

    const height = 290;
    let width = Math.max(320, canvas.parentElement?.clientWidth || 800);
    const applySize = () => {
      const parentW = canvas.parentElement?.clientWidth || 800;
      width = Math.max(320, parentW);
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    applySize();
    window.addEventListener('resize', applySize);

    // Precomputed decorative stars / snow / city towers (zero allocation in animate)
    const stars = Array.from({ length: 42 }, (_, i) => ({
      rx: ((i * 73) % 100) / 100,
      ry: ((i * 37) % 42) / 100,
      r: (i % 3) * 0.5 + 0.6,
    }));
    const streaks = Array.from({ length: 18 }, (_, i) => ({
      ang: (i / 18) * Math.PI * 2,
      phase: (i * 0.19) % 1,
    }));

    const carPhysics = new Map();
    const camPos = new THREE.Vector3(0, 6, 14);
    const camLook = new THREE.Vector3(0, 0, -20);
    const camForward = new THREE.Vector3();
    const camRight = new THREE.Vector3();
    const camUp = new THREE.Vector3();
    const worldUp = new THREE.Vector3(0, 1, 0);
    const tmp = new THREE.Vector3();
    const tmpL = new THREE.Vector3();
    const tmpR = new THREE.Vector3();

    const projectPt = (v, out) => {
      tmp.copy(v).sub(camPos);
      const cz = tmp.dot(camForward);
      if (cz <= 0.6) return false;
      const cx = tmp.dot(camRight);
      const cy = tmp.dot(camUp);
      const fovScale = height * 1.15;
      out.sx = width * 0.5 + (cx / cz) * fovScale;
      out.sy = height * 0.45 - (cy / cz) * fovScale;
      out.cz = cz;
      out.scale = fovScale / cz;
      return true;
    };

    const pL0 = { sx: 0, sy: 0, cz: 0, scale: 1 };
    const pR0 = { sx: 0, sy: 0, cz: 0, scale: 1 };
    const pL1 = { sx: 0, sy: 0, cz: 0, scale: 1 };
    const pR1 = { sx: 0, sy: 0, cz: 0, scale: 1 };
    const pCar = { sx: 0, sy: 0, cz: 0, scale: 1 };

    let rafId = 0;
    let lastTs = performance.now();
    let lastDomSync = 0;

    const animate = (now) => {
      const dt = Math.min(0.08, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const { carModel: activeCar, trackScene: activeScene, cameraMode: activeCam } =
        settingsRef.current;
      const preset = SCENE_PRESETS[activeScene] || SCENE_PRESETS.suzuka;
      const list = participantsRef.current;
      const denom = Math.max(1, trackProfileRef.current?.totalChars || totalChars);

      let focusS = 0;
      let focusSpeed = 0;
      let focusThrottle = 0;
      let focusSegType = 'STRAIGHT';
      let focusSegDir = null;
      let focusError = false;
      let focusDrs = false;
      const projectedCars = [];
      const syncDom = now - lastDomSync > 60;

      // 1. Advance kinematics for every participant
      for (let idx = 0; idx < list.length; idx += 1) {
        const p = list[idx];
        const live = liveProgressMap.get(p.userId);
        const rawPos = live?.pos ?? p.pos ?? 0;
        const targetS = Math.min(1, rawPos / denom);
        const wpm = live?.rollingWpm ?? live?.wpm ?? p.wpm ?? 0;
        const hasError = Boolean(live?.hasError);
        const msIdle = live?.lastKeyAt ? now - live.lastKeyAt : 900;

        const prev = carPhysics.get(p.userId) || { s: 0, speedKmh: 0, throttle: 0, slip: 0 };
        const seg = trackData.spline.findSegmentAtS(prev.s);
        const nextPhys = computeCarKinematics(
          prev,
          targetS,
          wpm,
          hasError,
          seg?.type || 'STRAIGHT',
          dt,
          msIdle
        );
        carPhysics.set(p.userId, nextPhys);

        const isYou = p.userId === currentUserId || (!currentUserId && idx === 0);
        if (isYou) {
          focusS = nextPhys.s;
          focusSpeed = nextPhys.speedKmh;
          focusThrottle = nextPhys.throttle;
          focusSegType = seg?.type || 'STRAIGHT';
          focusSegDir = seg?.dir || null;
          focusError = hasError;
          focusDrs = wpm >= 85 && !hasError && msIdle < 650;
        }

        if (syncDom) {
          const dotEl = dotRefs.current.get(p.userId);
          if (dotEl) {
            const ptMin = trackData.spline.curve.getPointAt(nextPhys.s, tmp);
            dotEl.setAttribute('cx', trackData.mapX(ptMin.x).toFixed(1));
            dotEl.setAttribute('cy', trackData.mapY(ptMin.z).toFixed(1));
          }
        }
      }

      // 2. Smooth 3D camera rig following player car along spline
      const fIdx = Math.min(
        trackData.roadSamples.length - 1,
        Math.max(0, Math.round(focusS * (trackData.roadSamples.length - 1)))
      );
      const focusSample = trackData.roadSamples[fIdx];
      const camBack = activeCam === 'heli' ? 22 : activeCam === 'bumper' ? 6.5 : 13.5;
      const camHeight = activeCam === 'heli' ? 14 : activeCam === 'bumper' ? 2.6 : 5.4;

      const desiredX = focusSample.pt.x - focusSample.tan.x * camBack;
      const desiredY = focusSample.pt.y + camHeight;
      const desiredZ = focusSample.pt.z - focusSample.tan.z * camBack;
      const camAlpha = 1 - Math.exp(-8 * dt);
      camPos.x += (desiredX - camPos.x) * camAlpha;
      camPos.y += (desiredY - camPos.y) * camAlpha;
      camPos.z += (desiredZ - camPos.z) * camAlpha;

      const lookX = focusSample.pt.x + focusSample.tan.x * 20;
      const lookY = focusSample.pt.y + 1.1;
      const lookZ = focusSample.pt.z + focusSample.tan.z * 20;
      camLook.x += (lookX - camLook.x) * camAlpha;
      camLook.y += (lookY - camLook.y) * camAlpha;
      camLook.z += (lookZ - camLook.z) * camAlpha;

      camForward.copy(camLook).sub(camPos).normalize();
      camRight.crossVectors(camForward, worldUp).normalize();
      camUp.crossVectors(camRight, camForward).normalize();

      // 3. Draw changeable sky + horizon + scenery backdrop
      const horizonY = height * 0.44;
      const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
      skyGrad.addColorStop(0, preset.skyTop);
      skyGrad.addColorStop(1, preset.skyBottom);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, width, horizonY);

      const groundGrad = ctx.createLinearGradient(0, horizonY, 0, height);
      groundGrad.addColorStop(0, preset.mountainDark);
      groundGrad.addColorStop(1, '#080b12');
      ctx.fillStyle = groundGrad;
      ctx.fillRect(0, horizonY, width, height - horizonY);

      if (preset.stars) {
        ctx.fillStyle = 'rgba(241, 245, 249, 0.55)';
        for (let i = 0; i < stars.length; i += 1) {
          ctx.fillRect(stars[i].rx * width, stars[i].ry * height, stars[i].r, stars[i].r);
        }
      }

      if (preset.sunColor) {
        ctx.fillStyle = preset.sunColor;
        ctx.beginPath();
        ctx.arc(width * 0.5, horizonY - 8, 34, 0, Math.PI * 2);
        ctx.fill();
      }

      // Parallax horizon mountains / skyline shifted by camera heading
      const headingShift = Math.atan2(camForward.x, camForward.z) * 90;
      ctx.fillStyle = preset.mountainDark;
      ctx.strokeStyle = preset.mountainEdge;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      for (let mx = 0; mx <= width + 60; mx += 48) {
        const peak =
          18 +
          Math.abs(Math.sin((mx + headingShift) * 0.015)) * 28 +
          Math.abs(Math.cos((mx + headingShift) * 0.032)) * 12;
        ctx.lineTo(mx, horizonY - peak);
      }
      ctx.lineTo(width, horizonY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (preset.skyline) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
        for (let bx = 0; bx < width; bx += 34) {
          const bh = 8 + ((Math.round(bx + headingShift) * 19) % 24);
          ctx.fillRect(bx, horizonY - bh, 18, bh);
        }
      }

      // Horizon atmospheric glow band
      ctx.fillStyle = preset.horizonGlow;
      ctx.fillRect(0, horizonY - 4, width, 10);

      // 4. Project & render 3D track segments (far-to-near painter's order around player)
      const startSample = Math.max(0, fIdx - 6);
      const endSample = Math.min(trackData.roadSamples.length - 1, fIdx + 54);
      const halfW = 7.4;

      for (let i = endSample - 1; i >= startSample; i -= 1) {
        const a = trackData.roadSamples[i];
        const b = trackData.roadSamples[i + 1];

        tmpL.copy(a.pt).addScaledVector(a.right, -halfW);
        tmpR.copy(a.pt).addScaledVector(a.right, halfW);
        if (!projectPt(tmpL, pL0) || !projectPt(tmpR, pR0)) continue;

        tmpL.copy(b.pt).addScaledVector(b.right, -halfW);
        tmpR.copy(b.pt).addScaledVector(b.right, halfW);
        if (!projectPt(tmpL, pL1) || !projectPt(tmpR, pR1)) continue;

        // Tarmac surface quad
        ctx.fillStyle = preset.roadFill;
        ctx.beginPath();
        ctx.moveTo(pL0.sx, pL0.sy);
        ctx.lineTo(pR0.sx, pR0.sy);
        ctx.lineTo(pR1.sx, pR1.sy);
        ctx.lineTo(pL1.sx, pL1.sy);
        ctx.closePath();
        ctx.fill();

        // Corner apex rumble curbs & telemetry side rails
        const isCorner = a.segType !== 'STRAIGHT';
        ctx.strokeStyle = isCorner ? (i % 2 === 0 ? preset.curbA : preset.curbB) : preset.railColor;
        ctx.lineWidth = isCorner ? Math.max(1.5, 3.2 * (pL0.scale / 220)) : 1.3;
        ctx.beginPath();
        ctx.moveTo(pL0.sx, pL0.sy);
        ctx.lineTo(pL1.sx, pL1.sy);
        ctx.moveTo(pR0.sx, pR0.sy);
        ctx.lineTo(pR1.sx, pR1.sy);
        ctx.stroke();

        // Center dashed racing stripe
        if (i % 2 === 0) {
          ctx.strokeStyle = preset.centerColor;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo((pL0.sx + pR0.sx) * 0.5, (pL0.sy + pR0.sy) * 0.5);
          ctx.lineTo((pL1.sx + pR1.sx) * 0.5, (pL1.sy + pR1.sy) * 0.5);
          ctx.stroke();
        }

        // Trackside light pylons every 8 segments for speed parallax
        if (i % 8 === 0) {
          const pylonH = Math.max(10, 88 * (pL0.scale / 220));
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
          ctx.lineWidth = Math.max(1, 1.8 * (pL0.scale / 220));
          ctx.beginPath();
          ctx.moveTo(pL0.sx, pL0.sy);
          ctx.lineTo(pL0.sx - 2, pL0.sy - pylonH);
          ctx.moveTo(pR0.sx, pR0.sy);
          ctx.lineTo(pR0.sx + 2, pR0.sy - pylonH);
          ctx.stroke();

          ctx.fillStyle = preset.curbA;
          ctx.fillRect(pL0.sx - 4, pL0.sy - pylonH - 2, 5, 3);
          ctx.fillRect(pR0.sx, pR0.sy - pylonH - 2, 5, 3);
        }

        // Overhead 25% / 50% / 75% sector timing gates + finish gantry at 100%
        if (i === 35 || i === 70 || i === 105) {
          const gateH = Math.max(12, 108 * (pL1.scale / 220));
          ctx.strokeStyle = preset.railColor;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(pL1.sx, pL1.sy);
          ctx.lineTo(pL1.sx, pL1.sy - gateH);
          ctx.lineTo(pR1.sx, pR1.sy - gateH);
          ctx.lineTo(pR1.sx, pR1.sy);
          ctx.stroke();
        } else if (i === trackData.roadSamples.length - 2) {
          const pillarH = Math.max(16, 130 * (pL1.scale / 220));
          ctx.fillStyle = preset.curbA;
          ctx.fillRect(pL1.sx - 2, pL1.sy - pillarH, pR1.sx - pL1.sx + 4, Math.max(4, pillarH * 0.18));
          ctx.strokeStyle = '#F1F5F9';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(pL1.sx, pL1.sy);
          ctx.lineTo(pL1.sx, pL1.sy - pillarH);
          ctx.moveTo(pR1.sx, pR1.sy);
          ctx.lineTo(pR1.sx, pR1.sy - pillarH);
          ctx.stroke();
        }
      }

      // 5. Project all cars into 3D viewport & depth sort
      for (let idx = 0; idx < list.length; idx += 1) {
        const p = list[idx];
        const phys = carPhysics.get(p.userId);
        if (!phys) continue;
        const cSampleIdx = Math.min(
          trackData.roadSamples.length - 1,
          Math.max(0, Math.round(phys.s * (trackData.roadSamples.length - 1)))
        );
        const cSamp = trackData.roadSamples[cSampleIdx];
        const laneSpread = list.length > 5 ? 1.4 : 1.75;
        const laneOffset = (idx - (list.length - 1) / 2) * laneSpread;
        const slipX = phys.slip > 0.1 ? Math.sin(now * 0.04) * phys.slip * 0.65 : 0;

        tmpL.copy(cSamp.pt).addScaledVector(cSamp.right, laneOffset + slipX);
        if (!projectPt(tmpL, pCar)) continue;

        const live = liveProgressMap.get(p.userId);
        const wpm = live?.rollingWpm ?? live?.wpm ?? p.wpm ?? 0;
        const hasError = Boolean(live?.hasError);
        const msIdle = live?.lastKeyAt ? now - live.lastKeyAt : 900;
        const bank =
          cSamp.segType !== 'STRAIGHT' ? (cSamp.segDir === 'R' ? -1 : 1) * 0.35 : 0;

        projectedCars.push({
          userId: p.userId,
          tag: getDriverTag(p.username),
          cx: pCar.sx,
          cy: pCar.sy,
          cz: pCar.cz,
          scale: Math.min(2.2, Math.max(0.25, pCar.scale / 220)),
          yawRoll: bank,
          identity: getCarIdentity(p.userId, p.userId === currentUserId),
          isYou: p.userId === currentUserId,
          isGhost: Boolean(p.isGhost),
          drsOpen: wpm >= 85 && !hasError && msIdle < 650,
          hasError,
          idleBrake: msIdle > 650,
        });
      }

      projectedCars.sort((a, b) => b.cz - a.cz);
      for (let i = 0; i < projectedCars.length; i += 1) {
        const car = projectedCars[i];
        drawProjectedCar(ctx, {
          ...car,
          carModel: activeCar,
        });

        // Floating driver callsign tag above each car
        if (car.scale > 0.2) {
          ctx.font = '600 10px "IBM Plex Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillStyle = car.isYou ? '#FACC15' : 'rgba(248, 250, 252, 0.9)';
          ctx.fillText(car.isYou ? 'YOU' : car.tag, car.cx, car.cy - 22 * car.scale);
        }
      }

      // 5b. Shared single-frame pack progress bar (all competing cars visible in one frame)
      if (list.length > 0) {
        const stripX = 14;
        const stripW = Math.max(120, width - 28);
        const stripY = 14;
        ctx.fillStyle = 'rgba(9, 12, 18, 0.72)';
        ctx.fillRect(stripX - 4, stripY - 7, stripW + 8, 16);
        ctx.strokeStyle = 'rgba(248, 250, 252, 0.24)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(stripX, stripY);
        ctx.lineTo(stripX + stripW, stripY);
        ctx.stroke();

        for (let i = 0; i < list.length; i += 1) {
          const p = list[i];
          const phys = carPhysics.get(p.userId);
          const sPos = phys ? phys.s : 0;
          const px = stripX + sPos * stripW;
          const isMe = p.userId === currentUserId;
          const id = getCarIdentity(p.userId, isMe);
          ctx.fillStyle = isMe ? '#FACC15' : id.primary;
          ctx.fillRect(px - 6, stripY - 3, 12, 6);
          ctx.fillStyle = '#0B0E14';
          ctx.fillRect(px - 1, stripY - 2, 3, 4);
        }
      }

      // 6. Hyperspeed DRS lines or Alpine drifting snow overlay
      if (focusDrs) {
        ctx.strokeStyle = 'rgba(0, 229, 255, 0.24)';
        ctx.lineWidth = 1.2;
        for (let i = 0; i < streaks.length; i += 1) {
          const st = streaks[i];
          const prog = ((now * 0.0018 + st.phase) % 1);
          const r0 = 70 + prog * 190;
          const r1 = r0 + 28;
          ctx.beginPath();
          ctx.moveTo(width * 0.5 + Math.cos(st.ang) * r0, horizonY + Math.sin(st.ang) * r0 * 0.55);
          ctx.lineTo(width * 0.5 + Math.cos(st.ang) * r1, horizonY + Math.sin(st.ang) * r1 * 0.55);
          ctx.stroke();
        }
      } else if (preset.snow) {
        ctx.fillStyle = 'rgba(224, 242, 254, 0.55)';
        for (let i = 0; i < 24; i += 1) {
          const sx = ((i * 53 + now * 0.04) % width);
          const sy = ((i * 29 + now * 0.08) % height);
          ctx.fillRect(sx, sy, 2, 2);
        }
      }

      // 7. Throttled DOM telemetry updates (zero React re-render)
      if (syncDom) {
        lastDomSync = now;
        const speedInt = Math.round(focusSpeed);
        if (gearRef.current) gearRef.current.textContent = computeGear(speedInt);
        if (speedRef.current) speedRef.current.textContent = String(speedInt);
        if (throttleBarRef.current) {
          throttleBarRef.current.style.width = `${Math.round(focusThrottle * 100)}%`;
        }
        if (sectorRef.current) {
          sectorRef.current.textContent = `${focusSegType}${focusSegDir ? ` ${focusSegDir}` : ''}`;
          sectorRef.current.className = focusSegType === 'STRAIGHT' ? 'text-correct' : 'text-accent';
        }
        if (drsRef.current) drsRef.current.style.display = focusDrs ? 'inline' : 'none';
        if (slipRef.current) slipRef.current.style.display = focusError ? 'inline' : 'none';
      }

      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', applySize);
    };
  }, [trackData, currentUserId, totalChars]);

  const handleSettingSelect = (key, val) => {
    updateLocal({ [key]: val });
  };

  return (
    <div className="pit-corner-reticle hairline-all relative overflow-hidden bg-bg">
      {/* Garage / Environment / Camera Interactive Strip */}
      <div className="hairline-b flex flex-wrap items-center justify-between gap-2 bg-surface px-3 py-2 font-mono text-[10px] uppercase tracking-[0.12em]">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-1.5 text-pending">
            <span>CHASSIS</span>
            <select
              aria-label="Select 3D car chassis"
              value={carModel}
              onChange={(e) => handleSettingSelect('carModel', e.target.value)}
              className="border border-hairline bg-bg px-2 py-0.5 text-correct focus:border-accent focus:outline-none"
            >
              {CAR_MODELS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-1.5 text-pending">
            <span>CIRCUIT</span>
            <select
              aria-label="Select 3D track background"
              value={trackScene}
              onChange={(e) => handleSettingSelect('trackScene', e.target.value)}
              className="border border-hairline bg-bg px-2 py-0.5 text-correct focus:border-accent focus:outline-none"
            >
              {TRACK_SCENES.map((sc) => (
                <option key={sc.value} value={sc.value}>
                  {sc.label}
                </option>
              ))}
            </select>
          </label>

          <div className="hidden items-center gap-1 sm:flex" role="group" aria-label="Camera angle">
            {CAMERA_MODES.map((cm) => (
              <button
                key={cm.value}
                type="button"
                onClick={() => handleSettingSelect('cameraMode', cm.value)}
                className={`px-2 py-0.5 transition-colors ${
                  cameraMode === cm.value
                    ? 'bg-accent font-bold text-accent-ink'
                    : 'border border-hairline text-pending hover:text-correct'
                }`}
              >
                {cm.label}
              </button>
            ))}
          </div>
        </div>

        {/* Live Telemetry Readout */}
        <div className="flex items-center gap-3">
          <span
            ref={gearRef}
            className="notch-sm bg-accent px-2 py-0.5 font-display text-sm font-extrabold text-accent-ink"
          >
            N
          </span>
          <span className="text-pending">
            SECTOR: <strong ref={sectorRef} className="text-correct">STRAIGHT</strong>
          </span>
          <span
            ref={drsRef}
            style={{ display: 'none' }}
            className="border border-drs bg-drs/20 px-1.5 py-0.5 font-bold text-drs"
          >
            DRS OPEN
          </span>
          <span
            ref={slipRef}
            style={{ display: 'none' }}
            className="border-l-2 border-error pl-2 font-bold text-error"
          >
            SLIP // FIX KEY
          </span>
          <div className="hidden items-center gap-1.5 md:flex">
            <span className="text-pending">THR</span>
            <div className="h-2 w-16 border border-hairline bg-bg">
              <div ref={throttleBarRef} className="h-full bg-accent" style={{ width: '0%' }} />
            </div>
          </div>
          <span className="font-tabular text-correct">
            <strong ref={speedRef} className="text-sm text-accent">
              0
            </strong>{' '}
            KM/H
          </span>
        </div>
      </div>

      {/* Zero-Lag 3D Projection Canvas */}
      <div className="relative h-[290px] w-full overflow-hidden">
        <canvas ref={canvasRef} aria-label="3D Race Circuit View" />

        {/* Bottom-right live spline minimap */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-3 right-3 border border-hairline bg-bg/85 p-2"
        >
          <svg viewBox="0 0 120 72" className="h-14 w-24">
            <path d={trackData.minimapPath} fill="none" stroke="rgba(241,245,249,0.28)" strokeWidth="2.5" />
            {participants.map((p) => {
              const isYou = p.userId === currentUserId;
              const id = getCarIdentity(p.userId, isYou);
              return (
                <circle
                  key={p.userId}
                  ref={(el) => {
                    if (el) dotRefs.current.set(p.userId, el);
                    else dotRefs.current.delete(p.userId);
                  }}
                  cx="10"
                  cy="36"
                  r={isYou ? 3.5 : 2.4}
                  fill={isYou ? '#FACC15' : id.primary}
                  stroke="#090C12"
                  strokeWidth="0.8"
                />
              );
            })}
          </svg>
        </div>
      </div>
    </div>
  );
}
