import { useState } from 'react';
import * as Glyphs from '../components/glyphs/index.jsx';
import { PitButton } from '../components/ui/PitButton.jsx';
import { PitInput } from '../components/ui/PitInput.jsx';
import { ModeDial, UnderlineTabs } from '../components/ModeDial.jsx';
import { RulerSkeleton } from '../components/RulerSkeleton.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { ErrorState } from '../components/ErrorState.jsx';
import { SplitFlapNumber } from '../components/SplitFlapNumber.jsx';
import { THEME_OPTIONS, useSettingsStore } from '../stores/settingsStore.js';
import { useToastStore } from '../stores/toastStore.js';
import { config } from '../config.js';
import { copy } from '../copy.js';

const MODE_OPTS = config.modes.map((m, i) => ({
  value: m,
  label: config.modeLabels[m],
  code: `0${i + 1}`,
}));

const PERIOD_OPTS = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'all-time', label: 'All-time' },
];

export default function Styleguide() {
  const theme = useSettingsStore((s) => s.theme);
  const calmMode = useSettingsStore((s) => s.calmMode);
  const updateLocal = useSettingsStore((s) => s.updateLocal);
  const pushToast = useToastStore((s) => s.push);

  const [mode, setMode] = useState('QUOTES');
  const [period, setPeriod] = useState('daily');
  const [sampleInput, setSampleInput] = useState('');

  return (
    <div className="flex flex-col gap-12 py-6">
      <header className="hairline-b flex flex-wrap items-end justify-between gap-6 pb-6">
        <div>
          <span className="font-mono-label text-pending">INTERNAL // DESIGN SYSTEM MATRIX</span>
          <h1 className="font-display mt-2 text-6xl font-extrabold uppercase tracking-tight">
            The Pit Wall Styleguide
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <UnderlineTabs
            label="Theme selector"
            options={THEME_OPTIONS}
            value={theme}
            onChange={(t) => updateLocal({ theme: t })}
          />
          <PitButton
            size="sm"
            variant={calmMode ? 'primary' : 'secondary'}
            onClick={() => updateLocal({ calmMode: !calmMode })}
          >
            Calm: {calmMode ? 'ON' : 'OFF'}
          </PitButton>
        </div>
      </header>

      {/* Typography & Numerals */}
      <section className="grid gap-8 md:grid-cols-12">
        <div className="md:col-span-3">
          <span className="font-mono-label text-pending">01 // TYPOGRAPHY</span>
          <p className="mt-2 font-mono text-xs text-pending">
            Barlow Condensed hero numerals + IBM Plex Mono (tabular, ligatures disabled).
          </p>
        </div>
        <div className="flex flex-col gap-4 md:col-span-9">
          <div className="font-display-hero text-[120px] leading-none text-accent">
            <SplitFlapNumber value="142.8" unit="WPM" />
          </div>
          <p className="typing-no-ligatures text-xl text-correct">
            {"const fn = (a, b) => a !== b && a >= 10; // ligatures off"}
          </p>
          <p className="font-mono text-sm text-pending">Pending state sample text (#7D8496 / AA)</p>
          <p className="font-mono text-sm text-error">Error state sample text</p>
        </div>
      </section>

      {/* Controls */}
      <section className="hairline-t grid gap-8 pt-8 md:grid-cols-12">
        <div className="md:col-span-3">
          <span className="font-mono-label text-pending">02 // CONTROLS & DIALS</span>
        </div>
        <div className="flex flex-col gap-6 md:col-span-9">
          <div className="flex flex-wrap items-center gap-4">
            <PitButton
              variant="primary"
              onClick={() => pushToast('Telemetry packet verified.', 'info')}
            >
              Primary Notched CTA
            </PitButton>
            <PitButton
              variant="secondary"
              onClick={() => pushToast(copy.toasts.pasteFoul, 'warn')}
            >
              Secondary Hairline
            </PitButton>
            <PitButton
              variant="danger"
              onClick={() => pushToast('Steward inquiry opened.', 'error')}
            >
              Danger Action
            </PitButton>
            <PitButton variant="ghost">Ghost Action</PitButton>
          </div>

          <div className="flex flex-wrap items-center gap-8">
            <ModeDial options={MODE_OPTS} value={mode} onChange={setMode} label="Mode gear dial" />
            <UnderlineTabs
              options={PERIOD_OPTS}
              value={period}
              onChange={setPeriod}
              label="Period tabs"
            />
          </div>

          <div className="grid max-w-2xl gap-6 sm:grid-cols-2">
            <PitInput
              label="Driver Callsign"
              placeholder="Ayrton_S"
              hint="3-16 chars, [A-Za-z0-9_ -]"
              value={sampleInput}
              onChange={(e) => setSampleInput(e.target.value)}
            />
            <PitInput
              label="Room Code"
              defaultValue="BAD!"
              error="Use 6 uppercase telemetry characters."
            />
          </div>
        </div>
      </section>

      {/* States */}
      <section className="hairline-t grid gap-8 pt-8 md:grid-cols-12">
        <div className="md:col-span-3">
          <span className="font-mono-label text-pending">03 // STATES</span>
        </div>
        <div className="grid gap-6 md:col-span-9 lg:grid-cols-3">
          <RulerSkeleton rows={3} label="Scanning sector" />
          <EmptyState title={copy.status.emptyHistory} detail="Select Practice or Quick Race." />
          <ErrorState code="ROOM_NOT_FOUND" onRetry={() => pushToast('Retrying uplink...')} />
        </div>
      </section>

      {/* Glyphs */}
      <section className="hairline-t grid gap-8 pt-8 md:grid-cols-12">
        <div className="md:col-span-3">
          <span className="font-mono-label text-pending">04 // 1.5PX GLYPHS</span>
        </div>
        <div className="grid grid-cols-4 gap-4 sm:grid-cols-6 md:col-span-9 lg:grid-cols-8">
          {Object.entries(Glyphs).map(([name, Icon]) => (
            <div
              key={name}
              className="hairline-all flex flex-col items-center justify-center gap-2 p-3 text-correct"
            >
              <Icon size={20} />
              <span className="font-mono text-[10px] text-pending">
                {name.replace('Glyph', '')}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
