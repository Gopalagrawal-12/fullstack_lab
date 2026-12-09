import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { http, _resetHttpStateForTest } from '../../src/api/http.js';
import { ApiError } from '../../src/api/errors.js';
import { useAuthStore } from '../../src/stores/authStore.js';
import Auth, { guestSchema, loginSchema, registerSchema } from '../../src/pages/Auth.jsx';

describe('F2 API client + Auth', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    _resetHttpStateForTest();
    useAuthStore.getState().clearSession();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('performs single-flight refresh once on concurrent 401 UNAUTHENTICATED and retries both', async () => {
    useAuthStore.getState().setSession({
      user: { id: 'u1', username: 'Neha', role: 'RACER' },
      accessToken: 'expired-token',
    });

    let refreshCount = 0;
    let protectedAttempts = 0;

    global.fetch = vi.fn(async (url, init) => {
      const u = String(url);
      if (u.endsWith('/auth/refresh')) {
        refreshCount += 1;
        return new Response(
          JSON.stringify({ success: true, data: { accessToken: 'fresh-token' } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      protectedAttempts += 1;
      if (init.headers.Authorization === 'Bearer expired-token') {
        return new Response(
          JSON.stringify({ error: { code: 'UNAUTHENTICATED', message: 'Expired' } }),
          { status: 401, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ success: true, data: { ok: true } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const [a, b] = await Promise.all([http('/users/me/weak-keys'), http('/users/me/personal-bests')]);

    expect(a).toEqual({ ok: true });
    expect(b).toEqual({ ok: true });
    expect(refreshCount).toBe(1);
    expect(protectedAttempts).toBe(4);
    expect(useAuthStore.getState().accessToken).toBe('fresh-token');
  });

  it('clears session and throws ApiError when refresh fails', async () => {
    useAuthStore.getState().setSession({
      user: { id: 'u1', username: 'Neha', role: 'RACER' },
      accessToken: 'expired-token',
    });

    global.fetch = vi.fn(async (url) => {
      if (String(url).endsWith('/auth/refresh')) {
        return new Response(
          JSON.stringify({ error: { code: 'UNAUTHENTICATED', message: 'Bad cookie' } }),
          { status: 401, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({ error: { code: 'UNAUTHENTICATED', message: 'Expired' } }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      );
    });

    await expect(http('/texts/mine')).rejects.toBeInstanceOf(ApiError);
    expect(useAuthStore.getState().status).toBe('anonymous');
    expect(useAuthStore.getState().accessToken).toBeNull();
  });

  it('validates login, register, and guest schemas accurately', () => {
    expect(loginSchema.safeParse({ email: 'a@b.com', password: 'x' }).success).toBe(true);
    expect(loginSchema.safeParse({ email: 'bad', password: '' }).success).toBe(false);

    expect(
      registerSchema.safeParse({ username: 'Neha_K', email: 'n@x.io', password: 'password123' })
        .success
    ).toBe(true);
    expect(
      registerSchema.safeParse({ username: 'ab', email: 'n@x.io', password: '123' }).success
    ).toBe(false);

    expect(guestSchema.safeParse({ nickname: 'Apex 01' }).success).toBe(true);
    expect(guestSchema.safeParse({ nickname: 'bad@name!' }).success).toBe(false);
  });

  it('Auth page maps backend VALIDATION_ERROR details onto fields and masks login errors', async () => {
    const user = userEvent.setup({ delay: null });

    global.fetch = vi.fn(async (url) => {
      if (String(url).endsWith('/auth/login')) {
        return new Response(
          JSON.stringify({ error: { code: 'UNAUTHENTICATED', message: 'Wrong password' } }),
          { status: 401, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid',
            details: { username: 'Callsign already claimed.' },
          },
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    });

    render(
      <MemoryRouter>
        <Auth />
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText('Email'), 'driver@circuit.org');
    await user.type(screen.getByLabelText('Password'), 'wrongpass123');
    await user.click(screen.getByRole('button', { name: 'Enter pit lane' }));

    await waitFor(() => {
      expect(screen.getByText('Invalid credentials. Check email and password.')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('radio', { name: 'Register' }));
    await user.type(screen.getByLabelText('Username'), 'Neha_K');
    await user.clear(screen.getByLabelText('Email'));
    await user.type(screen.getByLabelText('Email'), 'neha@circuit.org');
    await user.clear(screen.getByLabelText('Password'));
    await user.type(screen.getByLabelText('Password'), 'secret1234');
    await user.click(screen.getByRole('button', { name: 'Issue licence' }));

    await waitFor(() => {
      expect(screen.getByText('Callsign already claimed.')).toBeInTheDocument();
    });
  });
});
