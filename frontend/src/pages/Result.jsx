import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { racesApi } from '../api/endpoints/index.js';
import { useAuthStore } from '../stores/authStore.js';
import { TimingTower } from '../components/TimingTower.jsx';
import { PhotoFinish } from '../components/PhotoFinish.jsx';
import { ReplayPlayer } from '../components/ReplayPlayer.jsx';
import { RulerSkeleton } from '../components/RulerSkeleton.jsx';
import { ErrorState } from '../components/ErrorState.jsx';
import { PitButton } from '../components/ui/PitButton.jsx';
import { ReplayGlyph } from '../components/glyphs/index.jsx';
import OffTrack from './OffTrack.jsx';

export default function Result() {
  const { raceId } = useParams();
  const user = useAuthStore((s) => s.user);
  const [state, setState] = useState({ loading: true, race: null, error: null });
  const [replay, setReplay] = useState({ loading: false, data: null, error: null });

  const load = useCallback(async () => {
    setState({ loading: true, race: null, error: null });
    try {
      const race = await racesApi.getById(raceId);
      setState({ loading: false, race, error: null });
    } catch (err) {
      setState({ loading: false, race: null, error: err });
    }
  }, [raceId]);

  useEffect(() => {
    load();
  }, [load]);

  async function loadReplayFor(targetUserId) {
    setReplay({ loading: true, data: null, error: null });
    try {
      const data = await racesApi.getReplay(raceId, targetUserId);
      setReplay({ loading: false, data, error: null });
    } catch (err) {
      setReplay({ loading: false, data: null, error: err });
    }
  }

  if (state.loading) return <RulerSkeleton rows={5} label="Loading official classification" />;
  if (state.error) {
    if (state.error.status === 404) return <OffTrack />;
    return <ErrorState code={state.error.code} message={state.error.message} onRetry={load} />;
  }

  const race = state.race;
  const participants = race?.results || race?.participants || [];
  const myRow = participants.find((p) => p.userId === user?.id) || null;
  const isAdmin = user?.role === 'ADMIN';

  return (
    <div className="flex flex-col gap-8 py-6">
      <header className="hairline-b flex flex-wrap items-end justify-between gap-4 pb-4">
        <div>
          <span className="font-mono-label text-pending">
            RACE CLASSIFICATION // {race?.mode || 'QUOTES'}
          </span>
          <h1 className="font-display mt-1 text-5xl font-extrabold uppercase">
            Session #{String(raceId).slice(0, 10)}
          </h1>
        </div>
        {(myRow || isAdmin) && participants[0] && (
          <PitButton
            variant="secondary"
            size="sm"
            disabled={replay.loading}
            onClick={() => loadReplayFor(myRow?.userId || participants[0].userId)}
          >
            <ReplayGlyph size={14} /> {replay.loading ? 'Loading trace...' : 'Load Replay'}
          </PitButton>
        )}
      </header>

      <PhotoFinish
        myResult={
          myRow
            ? {
                ...myRow,
                raceId,
                acc: myRow.acc ?? 100,
                timeMs: myRow.timeMs ?? 0,
              }
            : null
        }
        finalResults={participants}
        currentUserId={user?.id}
      />

      <TimingTower
        rows={participants}
        currentUserId={user?.id}
        metricLabel="NET WPM"
        secondaryLabel="GAP"
        onRowClick={
          isAdmin ? (row) => row.userId && loadReplayFor(row.userId) : undefined
        }
      />

      {replay.error && (
        <ErrorState code={replay.error.code} message={replay.error.message} />
      )}

      {replay.data && (
        <section className="flex flex-col gap-3">
          <span className="font-mono-label text-accent">
            TELEMETRY REPLAY // {replay.data.username || 'DRIVER'}
          </span>
          <ReplayPlayer
            text={replay.data.text || race?.text || ''}
            keys={replay.data.keys || []}
            mode={race?.mode || 'QUOTES'}
          />
        </section>
      )}
    </div>
  );
}
