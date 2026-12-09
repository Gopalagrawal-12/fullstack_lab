import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { roomsApi } from '../api/endpoints/index.js';
import { ApiError } from '../api/errors.js';
import { config } from '../config.js';
import { getErrorCopy } from '../copy.js';
import { ModeDial, UnderlineTabs } from '../components/ModeDial.jsx';
import { PitButton } from '../components/ui/PitButton.jsx';

const MODE_OPTS = config.modes.map((m, i) => ({
  value: m,
  label: config.modeLabels[m],
  code: `0${i + 1}`,
}));

const DIFFICULTY_OPTS = config.difficulties.map((d) => ({
  value: d,
  label: config.difficultyLabels[d],
}));

const DIFFICULTY_NOTES = {
  ANY: 'Balanced rotation of smooth straights and technical hairpins.',
  EASY: 'Clean high-frequency flow, gentle curves, minimal shifts.',
  MEDIUM: 'Mixed corner geometry with moderate punctuation and turns.',
  HARD: 'Dense hairpins, frequent shifts/symbols, and high cornering load.',
};

export default function RoomNew() {
  const navigate = useNavigate();
  const [mode, setMode] = useState('QUOTES');
  const [difficulty, setDifficulty] = useState('ANY');
  const [maxPlayers, setMaxPlayers] = useState(4);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleCreate(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await roomsApi.create({ mode, difficulty, maxPlayers, isPrivate: true });
      const code = res?.code || res?.room?.code;
      if (!code) throw new Error('Room code missing');
      navigate(`/race/${code}`, { state: { createdPrivate: true } });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(getErrorCopy(err.code, err.message));
      } else {
        setError(getErrorCopy('UNKNOWN'));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto max-w-3xl py-8">
      <span className="font-mono-label text-pending">PRIVATE PADDOCK // HOST SETUP</span>
      <h1 className="font-display mt-2 text-6xl font-extrabold uppercase">Create Room</h1>

      <form onSubmit={handleCreate} className="hairline-t mt-8 flex flex-col gap-8 pt-6">
        <div>
          <span className="font-mono-label mb-3 block text-pending">01 // MODE</span>
          <ModeDial label="Room mode" options={MODE_OPTS} value={mode} onChange={setMode} />
        </div>

        <div>
          <span className="font-mono-label mb-3 block text-pending">02 // TRACK DIFFICULTY</span>
          <UnderlineTabs
            label="Track difficulty"
            options={DIFFICULTY_OPTS}
            value={difficulty}
            onChange={setDifficulty}
          />
          <p className="mt-2 font-mono text-xs text-pending">{DIFFICULTY_NOTES[difficulty]}</p>
        </div>

        <div>
          <span className="font-mono-label mb-3 block text-pending">03 // GRID CAPACITY (2-8)</span>
          <div className="inline-flex items-center border border-hairline">
            <button
              type="button"
              aria-label="Decrease max players"
              onClick={() => setMaxPlayers((n) => Math.max(config.room.minPlayers, n - 1))}
              className="hairline-r px-4 py-2 font-mono text-lg text-correct hover:text-accent"
            >
              -
            </button>
            <span className="font-tabular px-6 py-2 font-display text-3xl font-extrabold text-accent">
              {maxPlayers}
            </span>
            <button
              type="button"
              aria-label="Increase max players"
              onClick={() => setMaxPlayers((n) => Math.min(config.room.maxPlayers, n + 1))}
              className="hairline-l px-4 py-2 font-mono text-lg text-correct hover:text-accent"
            >
              +
            </button>
          </div>
        </div>

        {error && (
          <p role="alert" className="border-l-2 border-error bg-surface px-3 py-2 font-mono text-xs text-error">
            {error}
          </p>
        )}

        <div>
          <PitButton type="submit" variant="primary" size="lg" disabled={busy}>
            {busy ? 'Opening paddock...' : 'Open private grid'}
          </PitButton>
        </div>
      </form>
    </section>
  );
}
