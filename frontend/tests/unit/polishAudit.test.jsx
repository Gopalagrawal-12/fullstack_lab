import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import axe from 'axe-core';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Home from '../../src/pages/Home.jsx';
import Auth from '../../src/pages/Auth.jsx';
import RoomNew from '../../src/pages/RoomNew.jsx';
import Practice from '../../src/pages/Practice.jsx';
import Leaderboard from '../../src/pages/Leaderboard.jsx';
import TextSubmit from '../../src/pages/TextSubmit.jsx';
import OffTrack from '../../src/pages/OffTrack.jsx';
import KeyboardRequired from '../../src/pages/KeyboardRequired.jsx';
import Styleguide from '../../src/pages/Styleguide.jsx';
import { useAuthStore } from '../../src/stores/authStore.js';

function hexToLuminance(hex) {
  const clean = hex.replace('#', '');
  const rgb = [0, 2, 4].map((i) => {
    const c = parseInt(clean.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

function contrastRatio(hexA, hexB) {
  const l1 = hexToLuminance(hexA);
  const l2 = hexToLuminance(hexB);
  const bright = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return (bright + 0.05) / (dark + 0.05);
}

const THEME_PALETTES = {
  night: {
    bg: '#090C12',
    surface: '#121824',
    correct: '#F8FAFC',
    pending: '#9FB0C7',
    error: '#FF4D6D',
    accent: '#FACC15',
    accentInk: '#0B0E14',
  },
  papaya: {
    bg: '#0A0D12',
    surface: '#141923',
    correct: '#F8FAFC',
    pending: '#A1B0C6',
    error: '#FF4D6D',
    accent: '#FF7A1A',
    accentInk: '#090B10',
  },
  paper: {
    bg: '#F6F3EC',
    surface: '#EAE5D8',
    correct: '#0F172A',
    pending: '#475569',
    error: '#B91C36',
    accent: '#006D77',
    accentInk: '#FFFFFF',
  },
  contrast: {
    bg: '#000000',
    surface: '#0A0D12',
    correct: '#FFFFFF',
    pending: '#C5CEDC',
    error: '#FF5C77',
    accent: '#FACC15',
    accentInk: '#000000',
  },
};

describe('F9 Polish: WCAG AA Theme Contrast & Route Accessibility', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    useAuthStore.getState().setSession({
      user: { id: 'u1', username: 'Neha_K', role: 'RACER' },
      accessToken: 'tok',
    });
    global.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ success: true, data: { items: [], todayTop5: [], liveRacers: 0 } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
  });

  afterEach(() => {
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('all three themes pass WCAG AA (>= 4.5:1) for correct, pending, error, and accent text', () => {
    for (const [name, p] of Object.entries(THEME_PALETTES)) {
      expect(contrastRatio(p.correct, p.bg), `${name} correct/bg`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.correct, p.surface), `${name} correct/surface`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.pending, p.bg), `${name} pending/bg`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.pending, p.surface), `${name} pending/surface`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.error, p.bg), `${name} error/bg`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.error, p.surface), `${name} error/surface`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.accentInk, p.accent), `${name} accentInk/accent`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('core routes pass axe-core with zero serious or critical violations', async () => {
    const routes = [
      <Home key="home" />,
      <Auth key="auth" />,
      <RoomNew key="roomnew" />,
      <Practice key="practice" />,
      <Leaderboard key="lb" />,
      <TextSubmit key="submit" />,
      <OffTrack key="404" />,
      <KeyboardRequired key="kbd" />,
      <Styleguide key="sg" />,
    ];

    for (const node of routes) {
      const { container, unmount } = render(
        <MemoryRouter>
          <Routes>
            <Route path="*" element={node} />
          </Routes>
        </MemoryRouter>
      );
      const results = await axe.run(container);
      const serious = results.violations.filter(
        (v) => v.impact === 'serious' || v.impact === 'critical'
      );
      expect(serious).toEqual([]);
      unmount();
    }
  }, 20_000);
});
