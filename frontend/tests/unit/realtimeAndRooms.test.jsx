import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { StartLights } from '../../src/components/StartLights.jsx';
import { TimingTower } from '../../src/components/TimingTower.jsx';
import {
  clearSealedRaceStart,
  sealRaceStart,
  unsealRaceStartIfReady,
  useRaceStore,
} from '../../src/stores/raceStore.js';
import { useAuthStore } from '../../src/stores/authStore.js';
import Home from '../../src/pages/Home.jsx';

describe('F5 Realtime, StartLights, TimingTower & Home', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    clearSealedRaceStart();
    useRaceStore.getState().resetRace();
    useAuthStore.getState().clearSession();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('StartLights illuminates 1..5 left-to-right during countdown and goes dark at GO', async () => {
    let now = 1000;
    const startAt = 5000; // 4 s remaining -> 2 lights lit
    const onGo = vi.fn();

    const { rerender } = render(
      <StartLights startAt={startAt} serverNow={() => now} clockReady={true} onGo={onGo} />
    );

    await waitFor(() => {
      expect(screen.getByTestId('start-light-1')).toHaveAttribute('data-lit', 'true');
      expect(screen.getByTestId('start-light-2')).toHaveAttribute('data-lit', 'true');
      expect(screen.getByTestId('start-light-3')).toHaveAttribute('data-lit', 'false');
    });

    // Advance clock to GO
    now = 5001;
    rerender(
      <StartLights startAt={startAt} serverNow={() => now} clockReady={true} onGo={onGo} />
    );
    await waitFor(() => {
      expect(onGo).toHaveBeenCalled();
      expect(screen.getByTestId('start-light-1')).toHaveAttribute('data-lit', 'false');
      expect(screen.getByText('GO')).toBeInTheDocument();
    });
  });

  it('TimingTower highlights active row, renders 1st place in accent, and fires host kick', async () => {
    const user = userEvent.setup();
    const onKick = vi.fn();
    render(
      <TimingTower
        rows={[
          { userId: 'u1', username: 'Neha_K', rank: 1, netWpm: 102, gapMs: 0, isHost: true },
          { userId: 'u2', username: 'Aarav', rank: 2, netWpm: 88, gapMs: 1420 },
        ]}
        currentUserId="u2"
        showHostActions={true}
        onKick={onKick}
      />
    );

    expect(screen.getByText('NEH')).toBeInTheDocument();
    expect(screen.getByText('AAR')).toBeInTheDocument();
    expect(screen.getByText('+1.42s')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Kick Aarav' }));
    expect(onKick).toHaveBeenCalledWith('u2');
  });

  it('enforces D1: sealed race text is absent from stores and storage before startAt', () => {
    const secretText = 'SECRET_TELEMETRY_TEXT_NEVER_VISIBLE_BEFORE_GO';
    sealRaceStart({
      raceId: 'r99',
      text: secretText,
      mode: 'QUOTES',
      startAt: 10_000,
      stopOnError: true,
    });

    expect(JSON.stringify(useRaceStore.getState())).not.toContain(secretText);
    expect(JSON.stringify(window.localStorage)).not.toContain(secretText);
    expect(JSON.stringify(window.sessionStorage)).not.toContain(secretText);
    expect(unsealRaceStartIfReady(9750)).toBeNull();

    const unlocked = unsealRaceStartIfReady(10_000);
    expect(unlocked?.text).toBe(secretText);
  });

  it('Home validates room code characters and disables Quick Race for ADMIN', async () => {
    const user = userEvent.setup();
    useAuthStore.getState().setSession({
      user: { id: 'adm', username: 'Steward01', role: 'ADMIN' },
      accessToken: 'tok',
    });

    global.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          success: true,
          data: {
            liveRacers: 14,
            todayTop5: [{ userId: 'u1', username: 'Neha_K', rank: 1, netWpm: 112, gapMs: 0 }],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Neha_K')).toBeInTheDocument();
    });

    const quickBtn = screen.getByRole('button', { name: 'Quick Race' });
    expect(quickBtn).toBeDisabled();
    expect(screen.getByText(/Admins don't race/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Join with code' }));
    await user.type(screen.getByLabelText('Room Code'), 'O0I1AB');
    await user.click(screen.getByRole('button', { name: 'Enter grid' }));
    expect(screen.getByText(/no 0\/O\/1\/I/i)).toBeInTheDocument();
  });
});
