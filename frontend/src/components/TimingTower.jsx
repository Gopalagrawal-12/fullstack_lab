import { motion } from 'framer-motion';
import { CrownGlyph, GhostGlyph, KickGlyph, TapeGlyph } from './glyphs/index.jsx';
import { useReducedMotion } from '../hooks/useReducedMotion.js';

/**
 * Derive a deterministic 3-letter F1-style driver code from username.
 * @param {string} name
 * @returns {string}
 */
export function getDriverCode(name = '') {
  const clean = name.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return (clean.slice(0, 3) || 'DRV').padEnd(3, 'X');
}

/**
 * TimingTower — Motorsport timing screen used for waiting grid, live standings, results, and leaderboards.
 * - Rows separated by hairlines
 * - Position number in notched cell (1st place numeral in accent; 2nd/3rd plain bright numerals, no medals/emoji)
 * - 3-letter driver code + full name + gap/metric columns in tabular mono
 * - Active row (you) highlighted with accent left bar
 * - Rank changes animate with short transform-only FLIP
 */
export function TimingTower({
  rows = [],
  currentUserId = null,
  currentUsername = null,
  metricLabel = 'WPM',
  secondaryLabel = 'GAP',
  showHostActions = false,
  onKick,
  onRowClick,
  className = '',
}) {
  const reduced = useReducedMotion();

  return (
    <div className={`hairline-t w-full ${className}`} role="table" aria-label="Timing tower">
      <div
        role="row"
        className="hairline-b grid grid-cols-[48px_52px_1fr_auto] items-center gap-2 px-2 py-2 font-mono-label text-pending sm:grid-cols-[56px_64px_1fr_92px_96px]"
      >
        <span role="columnheader">POS</span>
        <span role="columnheader">TAG</span>
        <span role="columnheader">DRIVER</span>
        <span role="columnheader" className="hidden text-right sm:block">
          {secondaryLabel}
        </span>
        <span role="columnheader" className="text-right">
          {metricLabel}
        </span>
      </div>

      {rows.map((row, idx) => {
        const pos = row.rank ?? idx + 1;
        const isYou =
          (currentUserId && row.userId === currentUserId) ||
          (currentUsername && row.username === currentUsername) ||
          row.isYou;
        const isFirst = pos === 1;
        const disconnected = row.connected === false;
        const code = row.tag || getDriverCode(row.username);

        return (
          <motion.div
            key={row.userId || row.id || row.username || idx}
            layout={!reduced}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            role="row"
            onClick={onRowClick ? () => onRowClick(row) : undefined}
            className={`hairline-b grid grid-cols-[48px_52px_1fr_auto] items-center gap-2 px-2 py-2.5 font-mono text-xs sm:grid-cols-[56px_64px_1fr_92px_96px] ${
              isYou ? 'border-l-2 border-l-accent bg-surface/75' : ''
            } ${disconnected ? 'opacity-50 grayscale' : ''} ${
              onRowClick ? 'cursor-pointer hover:bg-surface/40' : ''
            }`}
          >
            {/* Notched position cell */}
            <div role="cell" className="flex items-center">
              <span
                className={`notch-sm font-tabular inline-flex h-7 w-9 items-center justify-center font-display text-lg font-extrabold ${
                  isFirst
                    ? 'bg-accent text-accent-ink'
                    : pos <= 3
                      ? 'border border-hairline-strong text-correct'
                      : 'text-pending'
                }`}
              >
                {pos}
              </span>
            </div>

            {/* 3-letter callsign */}
            <div role="cell" className="font-bold tracking-[0.14em] text-correct">
              {code}
            </div>

            {/* Full name + flags/roles */}
            <div role="cell" className="flex min-w-0 items-center gap-2">
              <span className={`truncate ${isYou ? 'font-semibold text-accent' : 'text-correct'}`}>
                {row.username}
              </span>
              {row.isHost && (
                <span title="Grid host" className="text-accent">
                  <CrownGlyph size={13} />
                </span>
              )}
              {row.isGhost ? (
                <span className="inline-flex items-center gap-1 border border-hairline px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-pending">
                  <GhostGlyph size={11} /> GHOST
                </span>
              ) : row.connected === true ? (
                <span
                  title="Connected to telemetry socket"
                  className="inline-flex items-center gap-1 border border-ok/40 px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-ok"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-ok" /> LIVE
                </span>
              ) : null}
              {row.flagged && (
                <span className="hazard-tape inline-flex items-center gap-1 border border-error/60 px-1.5 py-0.5 text-[10px] uppercase text-error">
                  <TapeGlyph size={11} /> REVIEW
                </span>
              )}
              {disconnected && (
                <span className="text-[10px] uppercase tracking-wider text-error">LINK LOST</span>
              )}
            </div>

            {/* Gap / secondary column */}
            <div role="cell" className="font-tabular hidden text-right text-pending sm:block">
              {row.secondaryText ??
                (row.dnf
                  ? 'DNF'
                  : row.gapMs === 0
                    ? 'LEADER'
                    : typeof row.gapMs === 'number'
                      ? `+${(row.gapMs / 1000).toFixed(2)}s`
                      : row.statusText || '—')}
            </div>

            {/* Primary metric + optional host kick */}
            <div role="cell" className="font-tabular flex items-center justify-end gap-2 text-right">
              <span className={`font-semibold ${isFirst ? 'text-accent' : 'text-correct'}`}>
                {row.metricText ?? (row.netWpm !== undefined ? `${row.netWpm}` : row.wpm ?? '—')}
              </span>
              {showHostActions && !row.isHost && !row.isGhost && onKick && (
                <button
                  type="button"
                  aria-label={`Kick ${row.username}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onKick(row.userId);
                  }}
                  className="p-1 text-pending hover:text-error"
                >
                  <KickGlyph size={14} />
                </button>
              )}
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
