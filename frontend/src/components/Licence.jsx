import { useMemo } from 'react';
import { getLicenceTier } from '../config.js';

function hashBits(str = '', count = 28) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const bars = [];
  for (let i = 0; i < count; i += 1) {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    bars.push(((h >>> 0) % 3) + 1);
  }
  return bars;
}

/**
 * Licence — Racing-licence profile header with class tier, join date,
 * deterministic barcode SVG from username hash, and large KPI numerals beside it.
 */
export function Licence({ profile }) {
  const avgWpm = Math.round(profile?.avgWpm ?? 0);
  const tier = getLicenceTier(avgWpm);
  const bars = useMemo(() => hashBits(profile?.username || 'DRIVER', 26), [profile?.username]);
  const joined = profile?.createdAt
    ? new Date(profile.createdAt).toLocaleDateString('en-IN', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
      })
    : 'ACTIVE';

  return (
    <header className="hairline-b grid gap-8 pb-8 lg:grid-cols-12">
      <div className="hairline-all flex flex-col justify-between gap-6 bg-surface p-6 lg:col-span-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <span className="font-mono-label text-accent">
              FIA // TYPERACE LICENCE [{tier.code}]
            </span>
            <h1 className="font-display mt-2 text-5xl font-extrabold uppercase tracking-tight">
              {profile?.username}
            </h1>
            <p className="mt-1 font-mono text-xs uppercase tracking-widest text-pending">
              CLASS: <strong className="text-correct">{tier.name}</strong> · ISSUED {joined}
            </p>
          </div>
          <span className="notch-sm border border-accent px-3 py-1 font-mono-label text-accent">
            {tier.name}
          </span>
        </div>

        {/* Deterministic barcode decoration from username hash */}
        <div className="flex items-end justify-between gap-4 border-t border-hairline pt-4">
          <svg
            width="168"
            height="28"
            viewBox="0 0 168 28"
            aria-hidden="true"
            className="text-correct opacity-75"
          >
            {bars.map((w, idx) => (
              <rect
                key={idx}
                x={idx * 6.4}
                y={idx % 4 === 0 ? 0 : 4}
                width={w}
                height={idx % 4 === 0 ? 28 : 24}
                fill="currentColor"
              />
            ))}
          </svg>
          <span className="font-mono text-[10px] tracking-[0.2em] text-pending">
            ID-{(profile?.id || profile?.username || '0000').slice(0, 8).toUpperCase()}
          </span>
        </div>
      </div>

      {/* KPI Numerals beside licence (no stat cards) */}
      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4 lg:col-span-7">
        <div className="hairline-l flex flex-col justify-between pl-4">
          <span className="font-mono-label text-pending">AVG NET WPM</span>
          <div className="font-display-hero text-7xl text-accent">{avgWpm}</div>
        </div>
        <div className="hairline-l flex flex-col justify-between pl-4">
          <span className="font-mono-label text-pending">BEST WPM</span>
          <div className="font-display-hero text-7xl text-correct">
            {Math.round(profile?.bestWpm ?? 0)}
          </div>
        </div>
        <div className="hairline-l flex flex-col justify-between pl-4">
          <span className="font-mono-label text-pending">AVG ACC</span>
          <div className="font-display-hero text-7xl text-correct">
            {Number(profile?.avgAcc ?? 0).toFixed(1)}
            <span className="text-3xl text-pending">%</span>
          </div>
        </div>
        <div className="hairline-l flex flex-col justify-between pl-4">
          <span className="font-mono-label text-pending">CLEAN LAPS</span>
          <div className="font-display-hero text-7xl text-correct">
            {profile?.totalRaces ?? 0}
          </div>
        </div>
      </div>
    </header>
  );
}
