import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { authApi } from '../api/endpoints/auth.js';
import { ApiError, extractFieldErrors } from '../api/errors.js';
import { config } from '../config.js';
import { copy, getErrorCopy } from '../copy.js';
import { useAuthStore } from '../stores/authStore.js';
import { useToastStore } from '../stores/toastStore.js';
import { UnderlineTabs } from '../components/ModeDial.jsx';
import { PitInput } from '../components/ui/PitInput.jsx';
import { PitButton } from '../components/ui/PitButton.jsx';

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

export const registerSchema = z.object({
  username: z
    .string()
    .trim()
    .regex(config.nicknamePattern, '3-16 chars: letters, numbers, _, -, or space.'),
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(8, 'Minimum 8 characters required.'),
});

export const guestSchema = z.object({
  nickname: z
    .string()
    .trim()
    .regex(config.nicknamePattern, '3-16 chars: letters, numbers, _, -, or space.'),
});

const AUTH_TABS = [
  { value: 'login', label: 'Log in' },
  { value: 'register', label: 'Register' },
  { value: 'guest', label: 'Race as guest' },
];

export default function Auth() {
  const location = useLocation();
  const navigate = useNavigate();
  const setSession = useAuthStore((s) => s.setSession);
  const returnToStore = useAuthStore((s) => s.returnTo);
  const setReturnTo = useAuthStore((s) => s.setReturnTo);
  const getLatestPendingClaim = useAuthStore((s) => s.getLatestPendingClaim);
  const consumeClaimToken = useAuthStore((s) => s.consumeClaimToken);
  const pushToast = useToastStore((s) => s.push);

  const initialTab = location.state?.tab || 'login';
  const [tab, setTab] = useState(
    ['login', 'register', 'guest'].includes(initialTab) ? initialTab : 'login'
  );

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [nickname, setNickname] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  const pendingClaim = getLatestPendingClaim();
  const destination = location.state?.from || returnToStore || '/';

  async function tryClaimPending(role) {
    if (!pendingClaim || role === 'GUEST') return;
    const token = consumeClaimToken(pendingClaim.raceId);
    if (!token) return;
    try {
      await authApi.claim(token);
      pushToast(copy.toasts.claimSuccess, 'info');
    } catch {
      // Claim is single-use; ignore expired claim quietly
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setFieldErrors({});
    setFormError('');

    const schema = tab === 'login' ? loginSchema : tab === 'register' ? registerSchema : guestSchema;
    const rawValues =
      tab === 'login'
        ? { email, password }
        : tab === 'register'
          ? { username, email, password }
          : { nickname };

    const parsed = schema.safeParse(rawValues);
    if (!parsed.success) {
      /** @type {Record<string, string>} */
      const nextErr = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] || '');
        if (key && !nextErr[key]) nextErr[key] = issue.message;
      }
      setFieldErrors(nextErr);
      return;
    }

    setBusy(true);
    try {
      let result;
      if (tab === 'login') {
        result = await authApi.login(parsed.data);
      } else if (tab === 'register') {
        result = await authApi.register(parsed.data);
      } else {
        result = await authApi.guest(parsed.data);
      }

      const accessToken = result?.accessToken || result?.token;
      const user = result?.user;
      if (!user || !accessToken) {
        throw new ApiError({ code: 'UNKNOWN', message: 'Invalid auth response.', status: 500 });
      }

      setSession({ user, accessToken });
      setReturnTo(null);
      await tryClaimPending(user.role);
      navigate(destination, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'VALIDATION_ERROR') {
          setFieldErrors(extractFieldErrors(err.details));
          setFormError(getErrorCopy(err.code));
        } else if (tab === 'login' && (err.status === 401 || err.code === 'UNAUTHENTICATED')) {
          // Never reveal which of email or password was wrong
          setFormError('Invalid credentials. Check email and password.');
        } else {
          setFormError(getErrorCopy(err.code, err.message));
        }
      } else {
        setFormError(copy.errors.UNKNOWN);
      }
    } finally {
      setBusy(false);
    }
  }

  function handleTabChange(next) {
    setTab(next);
    setFieldErrors({});
    setFormError('');
  }

  return (
    <section className="mx-auto grid max-w-5xl gap-10 py-8 md:grid-cols-12">
      <div className="md:col-span-5">
        <span className="font-mono-label text-pending">DRIVER ACCREDITATION</span>
        <h1 className="font-display-hero mt-2 text-7xl uppercase sm:text-8xl">Pit Entry</h1>
        <p className="mt-4 font-mono text-xs leading-relaxed text-pending">
          Ranked telemetry, personal bests, and keyboard diagnostics require a racer licence. Guests
          may enter live grids with an ephemeral callsign.
        </p>

        {pendingClaim && (
          <div className="mt-6 border-l-2 border-accent bg-surface p-4 font-mono text-xs">
            <span className="font-mono-label text-accent">PENDING LAP CLAIM</span>
            <p className="mt-1 text-correct">
              Register or sign in to attach your recent guest race ({pendingClaim.raceId}) to your
              permanent licence.
            </p>
          </div>
        )}

        <div className="mt-6 border-t border-hairline pt-5 font-mono text-[11px] text-pending">
          <span className="font-mono-label text-correct">CLEARANCE TIERS</span>
          <ul className="mt-2 flex flex-col gap-1.5">
            <li>
              <strong className="text-accent">[RACER]</strong> Practice, private rooms, stats, weak-key heatmap &amp; leaderboards
            </li>
            <li>
              <strong className="text-correct">[GUEST]</strong> Public grids &amp; invite codes with 24h post-race lap claim
            </li>
            <li>
              <strong className="text-correct">[ADMIN]</strong> Stewards&apos; console, live metrics, anti-cheat flag inquiry
            </li>
          </ul>
        </div>
      </div>

      <div className="hairline-l md:col-span-7 md:pl-10">
        <UnderlineTabs
          options={AUTH_TABS}
          value={tab}
          onChange={handleTabChange}
          label="Authentication method"
          className="mb-8"
        />

        <form onSubmit={handleSubmit} noValidate className="flex max-w-md flex-col gap-5">
          {tab === 'register' && (
            <PitInput
              label="Username"
              name="username"
              autoComplete="username"
              placeholder="Neha_K"
              hint="3-16 chars: A-Z, 0-9, _, -, space"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              error={fieldErrors.username}
            />
          )}

          {tab === 'guest' && (
            <PitInput
              label="Guest Callsign"
              name="nickname"
              placeholder="ApexGuest_07"
              hint="Ephemeral session (memory only). 3-16 chars."
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              error={fieldErrors.nickname}
            />
          )}

          {tab !== 'guest' && (
            <>
              <PitInput
                label="Email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="driver@circuit.org"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                error={fieldErrors.email}
              />
              <PitInput
                label="Password"
                name="password"
                type="password"
                autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                error={fieldErrors.password}
              />
            </>
          )}

          {formError && (
            <p role="alert" className="border-l-2 border-error bg-surface px-3 py-2 font-mono text-xs text-error">
              {formError}
            </p>
          )}

          <div className="pt-2">
            <PitButton type="submit" variant="primary" size="lg" disabled={busy}>
              {busy
                ? 'Verifying...'
                : tab === 'login'
                  ? 'Enter pit lane'
                  : tab === 'register'
                    ? 'Issue licence'
                    : 'Grid as guest'}
            </PitButton>
          </div>
        </form>
      </div>
    </section>
  );
}
