import { useState } from 'react';
import { getReasonCopy } from '../copy.js';
import { ReplayPlayer } from './ReplayPlayer.jsx';
import { PitButton } from './ui/PitButton.jsx';
import { PitInput } from './ui/PitInput.jsx';
import { TapeGlyph } from './glyphs/index.jsx';

const SCORE_COLORS = ['#FACC15', '#F43F5E', '#38BDF8', '#A78BFA', '#34D399'];

/**
 * InquiryPanel — Stewards' inquiry 3-column layout:
 * Left: evidence list + signal weights stacked bar from `flag.scores`
 * Center: ReplayPlayer (text, caret, inter-key interval comb trace, per-second WPM)
 * Right: Confirm / Dismiss + ban toggle + note with optimistic submission
 */
export function InquiryPanel({ flag, onResolve, busy = false }) {
  const [banUser, setBanUser] = useState(false);
  const [note, setNote] = useState(flag?.note || '');

  if (!flag) return null;

  const scoresEntries = Object.entries(flag.scores || {});
  const totalWeight = Math.max(
    0.001,
    scoresEntries.reduce((acc, [, v]) => acc + Math.max(0, Number(v) || 0), 0)
  );

  return (
    <section
      aria-label="Stewards inquiry detail"
      className="hairline-all grid gap-6 bg-surface/60 p-6 xl:grid-cols-12"
    >
      {/* Left: Evidence + stacked signal weight bar */}
      <div className="flex flex-col gap-4 xl:col-span-3">
        <div className="flex items-center gap-2 text-error">
          <TapeGlyph size={16} />
          <span className="font-mono-label">INQUIRY #{String(flag.id).slice(0, 8)}</span>
        </div>

        <div className="font-mono text-xs">
          <div className="text-correct font-bold">{flag.username || flag.userId}</div>
          <div className="text-pending">
            STATUS: <strong className="text-accent">{flag.status}</strong> · {flag.netWpm ?? '—'} WPM
          </div>
        </div>

        {scoresEntries.length > 0 && (
          <div>
            <span className="font-mono-label mb-1.5 block text-pending">SIGNAL WEIGHTS</span>
            <div className="flex h-3 w-full overflow-hidden border border-hairline">
              {scoresEntries.map(([signal, weight], idx) => {
                const pct = (Math.max(0, Number(weight) || 0) / totalWeight) * 100;
                return (
                  <div
                    key={signal}
                    title={`${signal}: ${weight}`}
                    style={{
                      width: `${pct}%`,
                      backgroundColor: SCORE_COLORS[idx % SCORE_COLORS.length],
                    }}
                  />
                );
              })}
            </div>
            <ul className="mt-2 flex flex-col gap-1 font-mono text-[11px]">
              {scoresEntries.map(([signal, weight], idx) => (
                <li key={signal} className="flex items-center justify-between text-pending">
                  <span className="flex items-center gap-1.5">
                    <span
                      className="inline-block h-2 w-2"
                      style={{ backgroundColor: SCORE_COLORS[idx % SCORE_COLORS.length] }}
                    />
                    {signal}
                  </span>
                  <span className="font-tabular text-correct">{Number(weight).toFixed(2)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div>
          <span className="font-mono-label mb-1 block text-pending">EVIDENCE REASONS</span>
          <ul className="flex flex-col gap-1.5 font-mono text-xs text-error">
            {(flag.reasons || []).map((code) => (
              <li key={code} className="border-l-2 border-error pl-2">
                {getReasonCopy(code)}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Center: ReplayPlayer */}
      <div className="xl:col-span-6">
        <ReplayPlayer
          text={flag.text || ''}
          keys={flag.keys || []}
          mode={flag.mode || 'QUOTES'}
          stopOnError={flag.stopOnError ?? true}
        />
      </div>

      {/* Right: Decision controls */}
      <div className="hairline-l flex flex-col justify-between gap-4 xl:col-span-3 xl:pl-6">
        <div className="flex flex-col gap-4">
          <span className="font-mono-label text-pending">STEWARD RULING</span>
          <label className="flex cursor-pointer items-center gap-2 font-mono text-xs text-correct">
            <input
              type="checkbox"
              checked={banUser}
              onChange={(e) => setBanUser(e.target.checked)}
              className="accent-error"
            />
            <span>Disqualify &amp; ban user account</span>
          </label>
          <PitInput
            label="Steward Note"
            placeholder="Bot cadence confirmed..."
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>

        <div className="flex flex-col gap-2">
          <PitButton
            variant="danger"
            disabled={busy}
            onClick={() => onResolve?.(flag.id, { status: 'CONFIRMED', banUser, note })}
          >
            Confirm foul
          </PitButton>
          <PitButton
            variant="secondary"
            disabled={busy}
            onClick={() => onResolve?.(flag.id, { status: 'DISMISSED', banUser: false, note })}
          >
            Dismiss flag
          </PitButton>
        </div>
      </div>
    </section>
  );
}
