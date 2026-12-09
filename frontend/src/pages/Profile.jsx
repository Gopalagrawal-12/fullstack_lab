import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { usersApi } from '../api/endpoints/index.js';
import { config } from '../config.js';
import { copy, getErrorCopy } from '../copy.js';
import { useAuthStore } from '../stores/authStore.js';
import {
  CAR_MODELS,
  THEME_OPTIONS,
  TRACK_SCENES,
  useSettingsStore,
} from '../stores/settingsStore.js';
import { useToastStore } from '../stores/toastStore.js';
import { Licence } from '../components/Licence.jsx';
import { TrendTrace } from '../components/TrendTrace.jsx';
import { KeyboardHeatmap } from '../components/KeyboardHeatmap.jsx';
import { RulerSkeleton } from '../components/RulerSkeleton.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { ErrorState } from '../components/ErrorState.jsx';
import { UnderlineTabs } from '../components/ModeDial.jsx';
import { PitButton } from '../components/ui/PitButton.jsx';
import { FlagGlyph, SlidersGlyph } from '../components/glyphs/index.jsx';
import OffTrack from './OffTrack.jsx';

export default function Profile() {
  const { username } = useParams();
  const currentUser = useAuthStore((s) => s.user);
  const isOwn = Boolean(
    currentUser && currentUser.role !== 'GUEST' && currentUser.username === username
  );

  const theme = useSettingsStore((s) => s.theme);
  const fontSize = useSettingsStore((s) => s.fontSize);
  const soundEnabled = useSettingsStore((s) => s.soundEnabled);
  const calmMode = useSettingsStore((s) => s.calmMode);
  const carModel = useSettingsStore((s) => s.carModel);
  const trackScene = useSettingsStore((s) => s.trackScene);
  const updateLocal = useSettingsStore((s) => s.updateLocal);
  const pushToast = useToastStore((s) => s.push);

  const [state, setState] = useState({
    loading: true,
    stats: null,
    races: [],
    totalPages: 1,
    weakKeys: null,
    pbs: [],
    error: null,
  });
  const [page, setPage] = useState(1);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const loadProfile = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const [stats, racesRes] = await Promise.all([
        usersApi.getStats(username),
        usersApi.getRaces(username, { page, limit: 15 }),
      ]);

      let weakKeys = null;
      let pbs = [];
      if (isOwn && !stats?.banned) {
        const [wk, pbRes] = await Promise.all([
          usersApi.getWeakKeys().catch(() => null),
          usersApi.getPersonalBests().catch(() => []),
        ]);
        weakKeys = wk?.keyStats || wk || null;
        pbs = pbRes?.items || (Array.isArray(pbRes) ? pbRes : []);
      }

      setState({
        loading: false,
        stats,
        races: racesRes?.items || racesRes?.races || (Array.isArray(racesRes) ? racesRes : []),
        totalPages: racesRes?.totalPages || 1,
        weakKeys,
        pbs,
        error: null,
      });
    } catch (err) {
      setState((s) => ({ ...s, loading: false, error: err }));
    }
  }, [username, page, isOwn]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  async function saveSettingPatch(patch) {
    updateLocal(patch);
    if (!isOwn) return;
    try {
      await usersApi.updateSettings(patch);
      pushToast(copy.toasts.settingsSaved, 'info');
    } catch (err) {
      pushToast(getErrorCopy(err?.code, err?.message), 'error');
    }
  }

  if (state.loading) return <RulerSkeleton rows={6} label="Scrutineering driver licence" />;

  if (state.error) {
    if (state.error.status === 404 || state.error.code === 'NOT_FOUND') {
      return <OffTrack />;
    }
    return (
      <ErrorState
        code={state.error.code}
        message={state.error.message}
        onRetry={loadProfile}
      />
    );
  }

  const profile = state.stats;
  if (profile?.banned) {
    return (
      <section className="mx-auto my-12 max-w-xl border border-error bg-surface p-8">
        <span className="font-mono-label text-error">STEWARDS NOTICE // SUSPENDED</span>
        <h1 className="font-display mt-2 text-5xl font-extrabold uppercase">{username}</h1>
        <p className="mt-3 font-mono text-sm text-correct">{copy.status.disqualified}</p>
      </section>
    );
  }

  const wpmTrend = (profile?.trend || []).map((t, i) => ({
    label: t.date || `Lap ${i + 1}`,
    value: t.netWpm ?? t.wpm ?? 0,
  }));
  const accTrend = (profile?.trend || []).map((t, i) => ({
    label: t.date || `Lap ${i + 1}`,
    value: t.acc ?? t.accuracy ?? 0,
  }));
  const modeBreakdown = profile?.modeBreakdown || [];

  return (
    <div className="flex flex-col gap-10 py-6">
      <Licence profile={profile} />

      {/* Own profile inline settings drawer */}
      {isOwn && (
        <section className="hairline-b pb-6">
          <button
            type="button"
            onClick={() => setSettingsOpen((o) => !o)}
            className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.14em] text-accent"
          >
            <SlidersGlyph size={15} />
            {settingsOpen ? 'Close pit settings' : 'Pit settings (Theme / Type / Audio / Motion)'}
          </button>

          {settingsOpen && (
            <div className="pit-panel pit-corner-reticle mt-5 grid gap-6 p-6 md:grid-cols-2 lg:grid-cols-4">
              <div>
                <span className="font-mono-label mb-2 block text-pending">COLOR PALETTE</span>
                <UnderlineTabs
                  label="Theme"
                  options={THEME_OPTIONS}
                  value={theme}
                  onChange={(t) => saveSettingPatch({ theme: t })}
                />
              </div>
              <div>
                <span className="font-mono-label mb-2 block text-pending">TYPING SIZE</span>
                <UnderlineTabs
                  label="Typing font size"
                  options={['S', 'M', 'L', 'XL'].map((s) => ({ value: s, label: s }))}
                  value={fontSize}
                  onChange={(fs) => saveSettingPatch({ fontSize: fs })}
                />
              </div>
              <div>
                <span className="font-mono-label mb-2 block text-pending">3D CAR CHASSIS</span>
                <UnderlineTabs
                  label="Car chassis"
                  options={CAR_MODELS.map((c) => ({ value: c.value, label: c.label }))}
                  value={carModel}
                  onChange={(cm) => saveSettingPatch({ carModel: cm })}
                />
              </div>
              <div>
                <span className="font-mono-label mb-2 block text-pending">TRACK ENVIRONMENT</span>
                <UnderlineTabs
                  label="Track environment"
                  options={TRACK_SCENES.map((sc) => ({ value: sc.value, label: sc.label }))}
                  value={trackScene}
                  onChange={(ts) => saveSettingPatch({ trackScene: ts })}
                />
              </div>
              <div className="flex items-center gap-3 pt-2 font-mono text-xs">
                <input
                  id="setting-sound"
                  type="checkbox"
                  checked={soundEnabled}
                  onChange={(e) => saveSettingPatch({ soundEnabled: e.target.checked })}
                  className="accent-accent"
                />
                <label htmlFor="setting-sound">Telemetry audio cues</label>
              </div>
              <div className="flex items-center gap-3 pt-2 font-mono text-xs">
                <input
                  id="setting-calm"
                  type="checkbox"
                  checked={calmMode}
                  onChange={(e) => saveSettingPatch({ calmMode: e.target.checked })}
                  className="accent-accent"
                />
                <label htmlFor="setting-calm">Calm mode (reduced motion)</label>
              </div>
            </div>
          )}
        </section>
      )}

      {(profile?.totalRaces ?? state.races.length) === 0 ? (
        <EmptyState
          icon={FlagGlyph}
          title={copy.status.emptyHistory}
          action={
            <Link to="/">
              <PitButton variant="primary" size="sm">
                Enter starting grid
              </PitButton>
            </Link>
          }
        />
      ) : (
        <>
          {/* Trend charts */}
          <section className="grid gap-6 lg:grid-cols-2">
            <TrendTrace title="NET WPM TREND" points={wpmTrend} unit=" WPM" />
            <TrendTrace
              title="ACCURACY TREND"
              points={accTrend}
              unit="%"
              strokeColor="var(--color-ok)"
            />
          </section>

          {/* Mode breakdown horizontal bars */}
          {modeBreakdown.length > 0 && (
            <section className="hairline-all p-5">
              <span className="font-mono-label text-pending">MODE BREAKDOWN</span>
              <div className="mt-4 flex flex-col gap-3">
                {modeBreakdown.map((m) => (
                  <div key={m.mode} className="grid grid-cols-[100px_1fr_80px] items-center gap-4 font-mono text-xs">
                    <span className="uppercase text-correct">{config.modeLabels[m.mode] || m.mode}</span>
                    <div className="h-2 bg-hairline">
                      <div
                        className="h-full bg-accent"
                        style={{ width: `${Math.min(100, ((m.avgWpm || 0) / 160) * 100)}%` }}
                      />
                    </div>
                    <span className="font-tabular text-right text-pending">
                      {Math.round(m.avgWpm || 0)} WPM ({m.races || 0})
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Own Weak Keys Heatmap & Personal Bests */}
          {isOwn && state.weakKeys && <KeyboardHeatmap keyStats={state.weakKeys} />}

          {isOwn && state.pbs.length > 0 && (
            <section className="hairline-t pt-6">
              <span className="font-mono-label text-pending">PERSONAL BESTS</span>
              <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {state.pbs.map((pb) => (
                  <Link
                    key={pb.textId || `${pb.mode}-${pb.raceId}`}
                    to={pb.raceId ? `/result/${pb.raceId}` : '#'}
                    className="hairline-all flex items-baseline justify-between p-4 hover:border-accent"
                  >
                    <span className="font-mono-label text-pending">{pb.mode}</span>
                    <span className="font-display text-4xl font-extrabold text-accent">
                      {pb.netWpm}
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Recent Races Ruled List (responsive on 360px) */}
          <section className="hairline-t pt-6">
            <span className="font-mono-label text-pending">RECENT LAPS</span>
            <div className="mt-3 hairline-t">
              {state.races.map((r) => (
                <Link
                  key={r.raceId || r.id}
                  to={`/result/${r.raceId || r.id}`}
                  className="hairline-b grid grid-cols-2 gap-2 px-2 py-3 font-mono text-xs hover:bg-surface/60 sm:grid-cols-[120px_1fr_90px_90px_90px]"
                >
                  <span className="text-pending">{r.mode}</span>
                  <span className="truncate text-correct">
                    {r.textTitle || `Session #${String(r.raceId || r.id).slice(0, 8)}`}
                  </span>
                  <span className="font-tabular text-accent sm:text-right">{r.netWpm} WPM</span>
                  <span className="font-tabular text-correct sm:text-right">{r.acc}%</span>
                  <span className="font-tabular text-pending sm:text-right">
                    {r.timeMs ? `${(r.timeMs / 1000).toFixed(2)}s` : '—'}
                  </span>
                </Link>
              ))}
            </div>

            {state.totalPages > 1 && (
              <div className="mt-4 flex items-center justify-between font-mono text-xs text-pending">
                <PitButton
                  size="sm"
                  variant="secondary"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Prev
                </PitButton>
                <span>
                  Page {page} of {state.totalPages}
                </span>
                <PitButton
                  size="sm"
                  variant="secondary"
                  disabled={page >= state.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </PitButton>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
