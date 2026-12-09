import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { buildTrackSpline, computeCarKinematics } from '../../src/engine/trackGeometry3D.js';
import { buildTrackProfile } from '../../src/engine/trackProfile.js';
import { Track } from '../../src/components/Track.jsx';
import { PhotoFinish } from '../../src/components/PhotoFinish.jsx';

describe('F6 3D Track Physics, 2D Lane Fallback & PhotoFinish', () => {
  it('buildTrackSpline maps trackProfile segments and computeCarKinematics never moves backwards', () => {
    const text =
      'Smooth opening straight before complex async/await synchronization primitives && regex /(\\d{2,4})/ around tight turns onto the finish straight.';
    const profile = buildTrackProfile(text, 'CODE');
    const spline = buildTrackSpline(profile);
    expect(spline.totalLength).toBeGreaterThan(20);
    expect(spline.segmentMeta.length).toBe(profile.segments.length);

    let phys = { s: 0, speedKmh: 0, throttle: 0, slip: 0 };
    // Fast typing accelerates on straight
    for (let i = 0; i < 20; i += 1) {
      phys = computeCarKinematics(phys, (i + 1) / 40, 120, false, 'STRAIGHT', 0.05, 50);
    }
    const peakSpeed = phys.speedKmh;
    const peakS = phys.s;
    expect(peakSpeed).toBeGreaterThan(100);

    // Idle decelerates without moving spline s backwards even if targetS were lower
    for (let i = 0; i < 20; i += 1) {
      const next = computeCarKinematics(phys, peakS * 0.5, 120, false, 'STRAIGHT', 0.05, 1500);
      expect(next.s).toBeGreaterThanOrEqual(phys.s);
      phys = next;
    }
    expect(phys.speedKmh).toBeLessThan(peakSpeed);

    // Error triggers slip & speed penalty
    const withError = computeCarKinematics(phys, peakS + 0.05, 120, true, 'HAIRPIN', 0.05, 30);
    expect(withError.slip).toBeGreaterThan(0);
  });

  it('Track renders 2D fallback lanes with ghost and LINK LOST indicators in jsdom', () => {
    render(
      <Track
        totalChars={200}
        currentUserId="u1"
        participants={[
          { userId: 'u1', username: 'Neha_K', pos: 120, connected: true },
          { userId: 'g1', username: 'GhostLap', pos: 110, isGhost: true, connected: true },
          {
            userId: 'u2',
            username: 'Rohan',
            pos: 80,
            connected: false,
            disconnectedAt: Date.now() - 4000,
          },
        ]}
      />
    );

    expect(screen.getByText('Neha_K')).toBeInTheDocument();
    expect(screen.getByText('GHOST')).toBeInTheDocument();
    expect(screen.getByText('LINK LOST')).toBeInTheDocument();
  });

  it('PhotoFinish displays Net WPM, proportional gap strip, SVG trace, and NEW BEST stamp', () => {
    render(
      <PhotoFinish
        currentUserId="u1"
        myResult={{
          raceId: 'r1',
          netWpm: 94,
          grossWpm: 97.5,
          acc: 98.1,
          timeMs: 24500,
          verified: true,
          flagged: false,
          isPersonalBest: true,
          breakdown: {
            grossWpm: 97.5,
            netWpm: 94,
            totalKeystrokes: 210,
            correctKeystrokes: 206,
            backspaces: 4,
            peakWindowWpm: 112,
            intervalMeanMs: 118,
            intervalStdMs: 24,
            perSecond: [72, 88, 95, 104, 94],
          },
        }}
        finalResults={[
          { userId: 'u1', username: 'Neha_K', timeMs: 24500, dnf: false },
          { userId: 'u2', username: 'Aarav', timeMs: 26100, dnf: false },
        ]}
      />
    );

    expect(screen.getByText('94')).toBeInTheDocument();
    expect(screen.getByText('NEW BEST')).toBeInTheDocument();
    expect(screen.getByText('VERIFIED BY SERVER')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Per-second WPM chart' })).toBeInTheDocument();
    expect(screen.getByText('+1.60s')).toBeInTheDocument();
  });
});
