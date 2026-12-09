import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { leaderboardApi } from '../api/endpoints/index.js';
import { config } from '../config.js';
import { copy } from '../copy.js';
import { useAuthStore } from '../stores/authStore.js';
import { ModeDial, UnderlineTabs } from '../components/ModeDial.jsx';
import { TimingTower } from '../components/TimingTower.jsx';
import { RulerSkeleton } from '../components/RulerSkeleton.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { ErrorState } from '../components/ErrorState.jsx';
import { PitButton } from '../components/ui/PitButton.jsx';
import { CrownGlyph, ReplayGlyph } from '../components/glyphs/index.jsx';

const MODE_OPTS = config.modes.map((m) => ({ value: m, label: config.modeLabels[m] }));
const PERIOD_OPTS = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'all-time', label: 'All-time' },
];

export default function Leaderboard() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const isRacer = user?.role === 'RACER';

  const [period, setPeriod] = useState('daily');
  const [mode, setMode] = useState('QUOTES');
  const [page, setPage] = useState(1);

  const [state, setState] = useState({
    loading: true,
    items: [],
    totalPages: 1,
    myRank: null,
    error: null,
  });

  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const [boardRes, meRes] = await Promise.all([
        leaderboardApi.list({ period, mode, page, limit: 25 }),
        isRacer ? leaderboardApi.me({ period, mode }).catch(() => null) : Promise.resolve(null),
      ]);
      const items = boardRes?.items || boardRes?.rows || boardRes?.entries || [];
      setState({
        loading: false,
        items,
        totalPages: boardRes?.totalPages || 1,
        myRank: meRes,
        error: null,
      });
    } catch (err) {
      setState((s) => ({ ...s, loading: false, items: [], error: err }));
    }
  }, [period, mode, page, isRacer]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const onFocus = () => load();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [load]);

  const myRow = state.myRank?.me || (state.myRank?.rank ? state.myRank : null);
  const qualifierClean = state.myRank?.cleanRacesInMode;
  const qualifierRequired = state.myRank?.requiredRaces || 10;

  return (
    <div className="flex flex-col gap-6 pb-20 pt-6">
      <header className="hairline-b flex flex-wrap items-end justify-between gap-4 pb-4">
        <div>
          <span className="font-mono-label text-pending">GLOBAL TIMING TOWER</span>
          <h1 className="font-display mt-1 text-5xl font-extrabold uppercase">Standings</h1>
          <p className="mt-2 font-mono text-xs text-pending">
            Best net WPM, minimum 10 clean races, IST day/week
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-6">
          <UnderlineTabs
            label="Leaderboard period"
            options={PERIOD_OPTS}
            value={period}
            onChange={(p) => {
              setPeriod(p);
              setPage(1);
            }}
          />
          <ModeDial
            label="Leaderboard mode"
            options={MODE_OPTS}
            value={mode}
            onChange={(m) => {
              setMode(m);
              setPage(1);
            }}
          />
          <PitButton size="sm" variant="secondary" onClick={load} aria-label="Refresh leaderboard">
            <ReplayGlyph size={14} /> Refresh
          </PitButton>
        </div>
      </header>

      {isRacer && !myRow && typeof qualifierClean === 'number' && (
        <div className="pit-panel flex flex-wrap items-center justify-between gap-4 px-4 py-3 font-mono text-xs">
          <div className="flex flex-col gap-1">
            <span className="text-correct">
              QUALIFIER PROGRESS ({config.modeLabels[mode]}):{' '}
              <strong className="text-accent">
                {qualifierClean} / {qualifierRequired}
              </strong>{' '}
              clean non-ghost races
            </span>
            <span className="text-pending">
              Finish {Math.max(0, qualifierRequired - qualifierClean)} more multi-racer or solo no-ghost practice laps in this mode to enter global standings.
            </span>
          </div>
          <div className="h-1.5 w-44 bg-hairline">
            <div
              className="h-full bg-accent transition-[width]"
              style={{ width: `${Math.min(100, (qualifierClean / qualifierRequired) * 100)}%` }}
            />
          </div>
        </div>
      )}

      {state.loading ? (
        <RulerSkeleton rows={8} label="Polling standings" />
      ) : state.error ? (
        <ErrorState code={state.error.code} message={state.error.message} onRetry={load} />
      ) : state.items.length === 0 ? (
        <EmptyState icon={CrownGlyph} title={copy.status.emptyLeaderboard} />
      ) : (
        <>
          <TimingTower
            rows={state.items}
            currentUserId={user?.id}
            currentUsername={user?.username}
            metricLabel="NET WPM"
            secondaryLabel="ACC"
            onRowClick={(r) => r.raceId && navigate(`/result/${r.raceId}`)}
          />

          {state.totalPages > 1 && (
            <div className="flex items-center justify-between font-mono text-xs text-pending">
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
        </>
      )}

      {/* Sticky own-rank bar for RACER */}
      {myRow && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-accent bg-surface px-4 py-3 sm:px-8">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between font-mono text-xs">
            <div className="flex items-center gap-4">
              <span className="notch-sm bg-accent px-2.5 py-0.5 font-display text-base font-extrabold text-accent-ink">
                #{myRow.rank}
              </span>
              <span className="font-bold text-accent">{myRow.username || user?.username}</span>
              <span className="text-pending">YOUR STANDING</span>
            </div>
            <div className="font-tabular flex items-center gap-6">
              <span>{myRow.acc ?? '—'}% ACC</span>
              <strong className="text-accent">{myRow.netWpm} WPM</strong>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
