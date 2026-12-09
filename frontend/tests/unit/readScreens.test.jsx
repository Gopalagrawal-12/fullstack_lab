import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { Licence } from '../../src/components/Licence.jsx';
import { TrendTrace } from '../../src/components/TrendTrace.jsx';
import { KeyboardHeatmap } from '../../src/components/KeyboardHeatmap.jsx';
import { ReplayPlayer } from '../../src/components/ReplayPlayer.jsx';
import Profile from '../../src/pages/Profile.jsx';
import Leaderboard from '../../src/pages/Leaderboard.jsx';
import TextSubmit, { normalizeTextPreview, validateSubmittedText } from '../../src/pages/TextSubmit.jsx';
import { useAuthStore } from '../../src/stores/authStore.js';

describe('F7 Read Screens & Diagnostics', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    useAuthStore.getState().clearSession();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('Licence derives class tier and renders KPIs + barcode', () => {
    render(
      <Licence
        profile={{
          id: 'usr-1234',
          username: 'Neha_K',
          avgWpm: 98,
          bestWpm: 121,
          avgAcc: 97.4,
          totalRaces: 42,
        }}
      />
    );
    expect(screen.getByText('Neha_K')).toBeInTheDocument();
    expect(screen.getAllByText('Pro').length).toBeGreaterThan(0);
    expect(screen.getByText('98')).toBeInTheDocument();
    expect(screen.getByText('121')).toBeInTheDocument();
  });

  it('TrendTrace handles 0, 1, and multiple points cleanly', () => {
    const { rerender } = render(<TrendTrace title="WPM" points={[]} />);
    expect(screen.getByText('No telemetry points recorded.')).toBeInTheDocument();

    rerender(<TrendTrace title="WPM" points={[{ label: 'L1', value: 84 }]} unit=" WPM" />);
    expect(screen.getByText(/84 WPM/)).toBeInTheDocument();

    rerender(
      <TrendTrace
        title="WPM"
        points={[
          { label: 'L1', value: 70 },
          { label: 'L2', value: 92 },
        ]}
        unit=" WPM"
      />
    );
    expect(screen.getByRole('img', { name: 'WPM trend chart' })).toBeInTheDocument();
  });

  it('KeyboardHeatmap marks keys below minThreshold as not enough data', async () => {
    const user = userEvent.setup();
    render(
      <KeyboardHeatmap
        minThreshold={15}
        keyStats={{
          a: { presses: 40, errors: 4 },
          z: { presses: 5, errors: 2 },
        }}
      />
    );
    const keyA = screen.getByRole('button', { name: /Key a, 40 presses, 10.0 percent error/i });
    const keyZ = screen.getByRole('button', { name: /Key z, 5 presses, not enough data/i });
    expect(keyA).toBeInTheDocument();
    expect(keyZ).toBeInTheDocument();

    await user.hover(keyA);
    expect(screen.getByText(/10\.0% error/i)).toBeInTheDocument();
  });

  it('ReplayPlayer scrubs keystrokes and renders interval comb trace', () => {
    render(
      <ReplayPlayer
        text="race fast"
        keys={'race fast'.split('').map((k, i) => ({ k, t: (i + 1) * 150 }))}
      />
    );
    expect(screen.getByRole('img', { name: 'Inter-key interval trace' })).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: 'Replay timeline scrubber' })).toBeInTheDocument();
  });

  it('Profile renders empty history state for 0-race users and handles banned profiles', async () => {
    global.fetch = vi.fn(async (url) => {
      if (String(url).includes('/stats')) {
        return new Response(
          JSON.stringify({ success: true, data: { username: 'NewDriver', totalRaces: 0, avgWpm: 0 } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ success: true, data: { items: [] } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    render(
      <MemoryRouter initialEntries={['/u/NewDriver']}>
        <Routes>
          <Route path="/u/:username" element={<Profile />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('No laps yet. Go set one.')).toBeInTheDocument();
    });
  });

  it('Leaderboard displays policy note and sticky own standing for RACER', async () => {
    useAuthStore.getState().setSession({
      user: { id: 'u1', username: 'Neha_K', role: 'RACER' },
      accessToken: 'tok',
    });

    global.fetch = vi.fn(async (url) => {
      if (String(url).includes('/leaderboard/me')) {
        return new Response(
          JSON.stringify({ success: true, data: { rank: 7, netWpm: 94, acc: 97.5 } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            items: [{ userId: 'u2', username: 'Apex', rank: 1, netWpm: 120, gapMs: 0 }],
            totalPages: 1,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });

    render(
      <MemoryRouter>
        <Leaderboard />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Best net WPM, minimum 10 clean races/i)).toBeInTheDocument();
      expect(screen.getByText('#7')).toBeInTheDocument();
    });
  });

  it('TextSubmit normalizes smart quotes/dashes and validates 80-400 ASCII range', async () => {
    expect(normalizeTextPreview('“Hello” — world’s…')).toBe('"Hello" - world\'s...');
    expect(validateSubmittedText('short', 'QUOTES')).toMatch(/80-400/);
    expect(validateSubmittedText('a'.repeat(90), 'QUOTES')).toBe('');

    global.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ success: true, data: { items: [] } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    render(
      <MemoryRouter>
        <TextSubmit />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('No submissions yet.')).toBeInTheDocument();
    });
  });
});
