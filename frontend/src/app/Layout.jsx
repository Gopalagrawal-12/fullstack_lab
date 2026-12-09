import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { copy } from '../copy.js';
import { THEME_OPTIONS, useSettingsStore } from '../stores/settingsStore.js';
import { useAuthStore } from '../stores/authStore.js';
import { authApi } from '../api/endpoints/auth.js';
import { setAuthRedirectHandler } from '../api/http.js';
import { useEffect, useRef } from 'react';
import { useRoomStore } from '../stores/roomStore.js';
import { connectSocket, disconnectSocket, reconnectWithFreshAuth } from '../realtime/socket.js';
import {
  CheckeredFlagGlyph,
  ShieldGlyph,
  SoundOffGlyph,
  SoundOnGlyph,
} from '../components/glyphs/index.jsx';
import { RadioToastStack } from '../components/RadioToast.jsx';

const NAV_ITEMS = [
  { to: '/', label: copy.nav.grid, end: true },
  { to: '/practice', label: copy.nav.practice },
  { to: '/leaderboard', label: copy.nav.leaderboard },
  { to: '/texts/submit', label: copy.nav.submit },
];

export function Layout({ hideChrome = false }) {
  const location = useLocation();
  const navigate = useNavigate();
  const theme = useSettingsStore((s) => s.theme);
  const soundEnabled = useSettingsStore((s) => s.soundEnabled);
  const updateLocal = useSettingsStore((s) => s.updateLocal);
  const user = useAuthStore((s) => s.user);
  const accessToken = useAuthStore((s) => s.accessToken);
  const clearSession = useAuthStore((s) => s.clearSession);
  const roomStatus = useRoomStore((s) => s.room?.status);
  const socketConnected = useRoomStore((s) => s.connected);
  const lastSocketUserRef = useRef(null);
  const racingActive =
    hideChrome || (location.pathname.startsWith('/race/') && roomStatus === 'RUNNING');

  useEffect(() => {
    setAuthRedirectHandler((returnPath) => {
      navigate('/auth', { state: { from: returnPath } });
    });
  }, [navigate]);

  // Only force-reconnect socket when the signed-in user identity actually changes (never on token refresh!)
  useEffect(() => {
    const uid = user?.id || null;
    if (accessToken && uid) {
      if (lastSocketUserRef.current && lastSocketUserRef.current !== uid) {
        reconnectWithFreshAuth();
      } else {
        connectSocket();
      }
      lastSocketUserRef.current = uid;
    } else if (!accessToken) {
      lastSocketUserRef.current = null;
      disconnectSocket();
    }
  }, [accessToken, user?.id]);

  async function handleLogout() {
    try {
      await authApi.logout();
    } catch {
      // Clear local session regardless
    } finally {
      disconnectSocket();
      clearSession();
      navigate('/');
    }
  }

  return (
    <div className="pit-grid-backdrop relative min-h-screen bg-bg text-correct">
      <a href="#main-content" className="skip-link">
        Skip to pit wall
      </a>

      {!racingActive && (
        <header className="hairline-b sticky top-0 z-40 bg-bg/95 backdrop-blur-none">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between px-4 py-3 sm:px-8">
            <div className="flex items-center gap-6">
              <Link
                to="/"
                className="flex items-center gap-2 font-display text-2xl font-extrabold uppercase tracking-wider text-correct"
              >
                <CheckeredFlagGlyph size={18} className="text-accent" />
                <span>{copy.brand}</span>
              </Link>
              <span className="font-mono-label hidden text-pending md:inline">
                {copy.subtitle}
              </span>
            </div>

            <nav aria-label="Primary" className="flex flex-wrap items-center gap-4 sm:gap-5">
              {NAV_ITEMS.filter((item) =>
                user?.role === 'ADMIN' ? item.to === '/' || item.to === '/leaderboard' : true
              ).map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `relative whitespace-nowrap py-2 font-mono text-xs uppercase tracking-[0.14em] transition-colors ${
                      isActive ? 'text-accent' : 'text-pending hover:text-correct'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span>{item.label}</span>
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-x-0 bottom-0 h-[2px] bg-accent"
                        />
                      )}
                    </>
                  )}
                </NavLink>
              ))}
              {user?.role === 'ADMIN' && (
                <NavLink
                  to="/admin"
                  className={({ isActive }) =>
                    `relative flex items-center gap-1.5 whitespace-nowrap py-2 font-mono text-xs uppercase tracking-[0.14em] transition-colors ${
                      isActive ? 'text-accent' : 'text-correct hover:text-accent'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <ShieldGlyph size={13} className="text-accent" />
                      <span>{copy.nav.admin}</span>
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-x-0 bottom-0 h-[2px] bg-accent"
                        />
                      )}
                    </>
                  )}
                </NavLink>
              )}
            </nav>

            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Switch color palette"
                title="Cycle Pit Wall theme palette"
                onClick={() => {
                  const idx = THEME_OPTIONS.findIndex((t) => t.value === theme);
                  const next = THEME_OPTIONS[(idx + 1) % THEME_OPTIONS.length];
                  updateLocal({ theme: next.value });
                }}
                className="hidden border border-hairline bg-surface/70 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-pending hover:border-accent hover:text-accent sm:inline-flex items-center gap-1.5"
              >
                <span className="inline-block h-2 w-2 bg-accent" />
                <span>{THEME_OPTIONS.find((t) => t.value === theme)?.label || 'Theme'}</span>
              </button>
              {user && (
                <button
                  type="button"
                  onClick={() => {
                    if (!socketConnected) reconnectWithFreshAuth();
                  }}
                  title={
                    socketConnected
                      ? 'Realtime WebSocket server connected'
                      : 'WebSocket offline — click to reconnect'
                  }
                  className={`hidden items-center gap-1.5 border px-2 py-1 font-mono text-[10px] uppercase tracking-widest xl:inline-flex ${
                    socketConnected
                      ? 'cursor-default border-ok/30 text-ok'
                      : 'cursor-pointer border-error/50 text-error hover:border-accent hover:text-accent'
                  }`}
                >
                  <span
                    className={`inline-block h-1.5 w-1.5 rounded-full ${
                      socketConnected ? 'bg-ok' : 'bg-error'
                    }`}
                  />
                  <span>{socketConnected ? 'ONLINE' : 'RECONNECT'}</span>
                </button>
              )}
              <button
                type="button"
                aria-label={soundEnabled ? 'Mute telemetry sound' : 'Enable telemetry sound'}
                onClick={() => updateLocal({ soundEnabled: !soundEnabled })}
                className="p-1 text-pending hover:text-correct"
              >
                {soundEnabled ? <SoundOnGlyph size={16} /> : <SoundOffGlyph size={16} />}
              </button>
              {user ? (
                <div className="flex items-center gap-2.5 font-mono text-xs uppercase tracking-[0.12em]">
                  <span
                    className={`notch-sm px-2 py-0.5 text-[10px] font-bold tracking-[0.14em] ${
                      user.role === 'ADMIN'
                        ? 'bg-accent text-accent-ink'
                        : user.role === 'RACER'
                          ? 'border border-accent text-accent'
                          : 'border border-hairline-strong text-pending'
                    }`}
                  >
                    {user.role || 'RACER'}
                  </span>
                  {user.role === 'RACER' ? (
                    <Link
                      to={`/u/${encodeURIComponent(user.username)}`}
                      className="text-correct hover:text-accent"
                      title="Open driver licence & telemetry"
                    >
                      {user.username}
                    </Link>
                  ) : user.role === 'ADMIN' ? (
                    <Link to="/admin" className="text-correct hover:text-accent">
                      {user.username}
                    </Link>
                  ) : (
                    <Link
                      to="/auth"
                      state={{ tab: 'register' }}
                      className="text-pending hover:text-accent"
                      title="Register to save guest laps"
                    >
                      {user.username}
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="hairline-l pl-2.5 text-pending hover:text-error"
                  >
                    Out
                  </button>
                </div>
              ) : (
                <Link
                  to="/auth"
                  state={{ from: location.pathname }}
                  className="notch-sm border border-accent px-3 py-1 font-mono text-xs uppercase tracking-[0.14em] text-accent hover:bg-accent hover:text-accent-ink"
                >
                  {copy.nav.auth}
                </Link>
              )}
            </div>
          </div>
        </header>
      )}

      <main id="main-content" className="mx-auto max-w-[1440px] px-4 py-6 sm:px-8">
        <Outlet />
      </main>

      <RadioToastStack />
    </div>
  );
}
