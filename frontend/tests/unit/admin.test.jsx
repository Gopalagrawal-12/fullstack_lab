import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Admin from '../../src/pages/Admin/index.jsx';
import { RequireRole } from '../../src/app/guards.jsx';
import { useAuthStore } from '../../src/stores/authStore.js';

describe('F8 Admin Stewards Console & InquiryPanel', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    useAuthStore.getState().setSession({
      user: { id: 'adm1', username: 'Steward_01', role: 'ADMIN' },
      accessToken: 'admin-tok',
    });
  });

  afterEach(() => {
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('blocks RACER from accessing /admin via RequireRole', () => {
    useAuthStore.getState().setSession({
      user: { id: 'u1', username: 'Neha', role: 'RACER' },
      accessToken: 'tok',
    });

    render(
      <MemoryRouter>
        <RequireRole allowed={['ADMIN']}>
          <Admin />
        </RequireRole>
      </MemoryRouter>
    );

    expect(screen.getByText('Stewards only')).toBeInTheDocument();
  });

  it('loads Flags InquiryPanel, renders scores, and rolls back optimistic update on error', async () => {
    const user = userEvent.setup();

    global.fetch = vi.fn(async (url, init) => {
      const u = String(url);
      if (u.includes('/admin/rooms')) {
        return new Response(JSON.stringify({ success: true, data: { rooms: [] } }), { status: 200 });
      }
      if (u.includes('/admin/metrics')) {
        return new Response(JSON.stringify({ success: true, data: { sockets: 4, p95Ms: 18 } }), {
          status: 200,
        });
      }
      if (u.includes('/admin/flags/f1') && init?.method === 'PATCH') {
        return new Response(
          JSON.stringify({ error: { code: 'CONFLICT', message: 'Already resolved.' } }),
          { status: 409 }
        );
      }
      if (u.includes('/admin/flags/f1')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              id: 'f1',
              username: 'BotSuspect',
              status: 'OPEN',
              netWpm: 210,
              reasons: ['SPEED_CEILING', 'ZERO_VARIANCE'],
              scores: { speed: 0.92, cadence: 0.88 },
              text: 'test speed',
              keys: [{ k: 't', t: 50 }],
            },
          }),
          { status: 200 }
        );
      }
      if (u.includes('/admin/flags')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              items: [{ id: 'f1', username: 'BotSuspect', netWpm: 210, status: 'OPEN' }],
            },
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ success: true, data: { items: [] } }), { status: 200 });
    });

    render(
      <MemoryRouter>
        <Admin />
      </MemoryRouter>
    );

    await user.click(screen.getByRole('button', { name: /04 Flags/i }));
    await waitFor(() => expect(screen.getByText('BotSuspect')).toBeInTheDocument());

    await user.click(screen.getByText('BotSuspect'));
    await waitFor(() => expect(screen.getByText('SIGNAL WEIGHTS')).toBeInTheDocument());
    expect(screen.getByText('Speed beyond human limit')).toBeInTheDocument();

    // Confirm foul -> PATCH fails -> rolls back status to OPEN
    await user.click(screen.getByRole('button', { name: 'Confirm foul' }));
    await waitFor(() => {
      expect(screen.getAllByText('OPEN').length).toBeGreaterThan(0);
    });
  });

  it('surfaces SELF_BAN_FORBIDDEN verbatim on user ban attempt', async () => {
    const user = userEvent.setup();

    global.fetch = vi.fn(async (url, init) => {
      const u = String(url);
      if (u.includes('/admin/users/adm1') && init?.method === 'PATCH') {
        return new Response(
          JSON.stringify({
            error: { code: 'SELF_BAN_FORBIDDEN', message: 'Cannot ban yourself.' },
          }),
          { status: 403 }
        );
      }
      if (u.includes('/admin/users')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: { items: [{ id: 'adm1', username: 'Steward_01', role: 'ADMIN', banned: false }] },
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ success: true, data: { rooms: [], sockets: 1 } }), {
        status: 200,
      });
    });

    render(
      <MemoryRouter>
        <Admin />
      </MemoryRouter>
    );

    await user.click(screen.getByRole('button', { name: /05 Users/i }));
    await waitFor(() => expect(screen.getByText('Steward_01')).toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: 'Ban' }));
    await waitFor(() => {
      expect(screen.getByText(/SELF_BAN_FORBIDDEN/)).toBeInTheDocument();
    });
  });
});
