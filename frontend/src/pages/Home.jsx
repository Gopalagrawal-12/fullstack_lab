import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { homeApi } from '../api/endpoints/index.js';
import { config } from '../config.js';
import { copy, getErrorCopy } from '../copy.js';
import { SOCKET_EVENTS } from '../realtime/events.js';
import { normalizers } from '../realtime/normalizers.js';
import { connectSocket, emitWithAck } from '../realtime/socket.js';
import { useAuthStore } from '../stores/authStore.js';
import { useRoomStore } from '../stores/roomStore.js';
import { CAR_MODELS, TRACK_SCENES, useSettingsStore } from '../stores/settingsStore.js';
import { useToastStore } from '../stores/toastStore.js';
import { useInterval, useVisibility } from '../hooks/useVisibility.js';
import { getLicenceTier } from '../config.js';
import { MotionSection } from '../components/ui/MotionSection.jsx';
import { ModeDial, UnderlineTabs } from '../components/ModeDial.jsx';
import { PitButton } from '../components/ui/PitButton.jsx';
import { PitInput } from '../components/ui/PitInput.jsx';
import { TimingTower } from '../components/TimingTower.jsx';
import { SplitFlapNumber } from '../components/SplitFlapNumber.jsx';
import { RulerSkeleton } from '../components/RulerSkeleton.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { ErrorState } from '../components/ErrorState.jsx';
import { CheckeredFlagGlyph, FlagGlyph, LightsGlyph } from '../components/glyphs/index.jsx';

const MODE_TELEMETRY = {
  QUOTES: 'BALANCED APEXES // PROSE CADENCE',
  CODE: 'TECHNICAL HAIRPINS // SYMBOLS & INDENT',
  HINGLISH: 'FLOWING SWEEPERS // BILINGUAL RHYTHM',
  NUMBERS: 'HIGH-SPEED STRAIGHTS // NUMERIC PRECISION',
};

const MODE_OPTS = config.modes.map((m, i) => ({
  value: m,
  label: config.modeLabels[m],
  code: `0${i + 1}`,
}));

const DIFFICULTY_OPTS = config.difficulties.map((d) => ({
  value: d,
  label: config.difficultyLabels[d],
}));

const CODE_REGEX = new RegExp(`^[${config.room.codeAlphabet}]{${config.room.codeLength}}$`);

export default function Home() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const authStatus = useAuthStore((s) => s.status);
  const carModel = useSettingsStore((s) => s.carModel);
  const trackScene = useSettingsStore((s) => s.trackScene);
  const updateLocal = useSettingsStore((s) => s.updateLocal);
  const pushToast = useToastStore((s) => s.push);
  const visible = useVisibility();

  const [mode, setMode] = useState('QUOTES');
  const [difficulty, setDifficulty] = useState('ANY');
  const [summary, setSummary] = useState({ loading: true, todayTop5: [], liveRacers: 0, error: null });
  const [quickBusy, setQuickBusy] = useState(false);

  // Inline Join-with-code expander
  const [joinOpen, setJoinOpen] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [joinError, setJoinError] = useState('');

  const isAdmin = user?.role === 'ADMIN';
  const isGuest = user?.role === 'GUEST' || authStatus === 'anonymous';

  const fetchSummary = useCallback(
    async (silent = false) => {
      if (!silent) setSummary((s) => ({ ...s, loading: true, error: null }));
      try {
        const res = await homeApi.getSummary(mode);
        setSummary({
          loading: false,
          todayTop5: res?.todayTop5 || [],
          liveRacers: res?.liveRacers ?? 0,
          error: null,
        });
      } catch (err) {
        if (!silent) {
          setSummary({ loading: false, todayTop5: [], liveRacers: 0, error: err });
        }
      }
    },
    [mode]
  );

  useEffect(() => {
    fetchSummary(false);
  }, [fetchSummary]);

  useEffect(() => {
    if (user) connectSocket();
  }, [user]);

  const driverTier = getLicenceTier(Math.round(user?.avgWpm ?? 0));

  // Poll every 20 s only while tab is visible
  useInterval(() => {
    if (visible) fetchSummary(true);
  }, 20_000);

  async function handleQuickRace() {
    if (isAdmin) return;
    if (!user) {
      navigate('/auth', { state: { from: '/', tab: 'guest' } });
      return;
    }
    setQuickBusy(true);
    const res = await emitWithAck(SOCKET_EVENTS.ROOM_QUICK, { mode, difficulty });
    setQuickBusy(false);
    if (!res.ok) {
      pushToast(getErrorCopy(res.error?.code, res.error?.message), 'error');
      return;
    }
    const parsed = normalizers.roomState(res.data);
    if (parsed.success) {
      useRoomStore.getState().setRoom(parsed.data);
    }
    const code = res.data?.code;
    if (code) navigate(`/race/${code}`);
  }

  function handleJoinSubmit(e) {
    e.preventDefault();
    const cleaned = joinCode.trim().toUpperCase();
    if (!CODE_REGEX.test(cleaned)) {
      setJoinError(`Enter ${config.room.codeLength} valid code chars (no 0/O/1/I).`);
      return;
    }
    setJoinError('');
    navigate(`/race/${cleaned}`);
  }

  return (
    <MotionSection className="grid gap-10 py-6 lg:grid-cols-12">
      {/* Left rail + Starting Grid Hero */}
      <section className="flex flex-col justify-between gap-8 lg:col-span-7">
        <div className="flex gap-6">
          <div
            aria-hidden="true"
            className="vertical-rail-label hidden select-none font-mono-label text-pending sm:block"
          >
            PIT WALL // STARTING GRID // {mode}
          </div>

          <div className="flex flex-1 flex-col gap-6">
            <div className="pit-checkered-bar w-full" aria-hidden="true" />
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="flex items-center gap-2 font-mono-label text-pending">
                  <LightsGlyph size={14} className="text-accent" />
                  SECTOR 01 // STARTING GRID
                </span>
                <div aria-hidden="true" className="flex items-center gap-1.5 border border-hairline bg-surface px-2.5 py-1">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <span
                      key={i}
                      className={`inline-block h-2 w-2 rounded-full ${
                        i < 3 ? 'bg-error' : 'bg-pending/40'
                      }`}
                    />
                  ))}
                  <span className="ml-1 font-mono text-[9px] tracking-widest text-pending">
                    LIGHTS READY
                  </span>
                </div>
              </div>

              <h1 className="font-display-hero mt-2 text-[80px] uppercase sm:text-[128px]">
                {copy.home.quickRace}
              </h1>
              <div className="mt-2 flex flex-wrap items-center gap-3 font-mono text-xs text-pending">
                <span>{copy.home.quickRaceSub}</span>
                <span className="text-accent">{'//'}</span>
                <span className="text-correct">{MODE_TELEMETRY[mode]}</span>
              </div>
            </div>

            {user && (
              <div className="pit-panel-accent flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 font-mono text-xs">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`notch-sm px-2 py-0.5 text-[10px] font-bold tracking-[0.14em] ${
                      isAdmin
                        ? 'bg-accent text-accent-ink'
                        : user.role === 'RACER'
                          ? 'border border-accent text-accent'
                          : 'border border-hairline-strong text-pending'
                    }`}
                  >
                    {user.role}
                  </span>
                  <span className="font-semibold text-correct">{user.username}</span>
                  {user.role === 'RACER' && (
                    <span className="text-pending">
                      · CLASS {driverTier.name.toUpperCase()} · {Math.round(user.avgWpm ?? 0)} AVG WPM
                    </span>
                  )}
                </div>
                {user.role === 'RACER' ? (
                  <Link
                    to={`/u/${encodeURIComponent(user.username)}`}
                    className="flex items-center gap-1 text-[11px] uppercase tracking-wider text-accent hover:underline"
                  >
                    <CheckeredFlagGlyph size={12} /> Driver Licence
                  </Link>
                ) : isAdmin ? (
                  <Link
                    to="/admin"
                    className="text-[11px] uppercase tracking-wider text-accent hover:underline"
                  >
                    Stewards Console
                  </Link>
                ) : null}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-6">
              <PitButton
                variant="primary"
                size="lg"
                disabled={isAdmin || quickBusy}
                title={isAdmin ? copy.status.adminNoRace : undefined}
                onClick={handleQuickRace}
              >
                {quickBusy ? 'Grid forming...' : copy.home.quickRace}
              </PitButton>

              <ModeDial label="Race mode" options={MODE_OPTS} value={mode} onChange={setMode} />
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <span className="font-mono-label text-pending">TRACK DIFFICULTY</span>
              <UnderlineTabs
                label="Quick race difficulty"
                options={DIFFICULTY_OPTS}
                value={difficulty}
                onChange={setDifficulty}
              />
            </div>

            {/* Interactive 3D Paddock Garage (Chassis & Environment preset selector) */}
            <div className="pit-panel pit-corner-reticle grid gap-4 p-4 sm:grid-cols-2">
              <div>
                <span className="font-mono-label text-pending">PADDOCK GARAGE // CAR</span>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {CAR_MODELS.map((car) => (
                    <button
                      key={car.value}
                      type="button"
                      onClick={() => updateLocal({ carModel: car.value })}
                      className={`px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider transition-colors ${
                        carModel === car.value
                          ? 'notch-sm bg-accent font-bold text-accent-ink'
                          : 'border border-hairline text-pending hover:border-accent hover:text-correct'
                      }`}
                    >
                      {car.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <span className="font-mono-label text-pending">TRACK SCENE // BACKDROP</span>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {TRACK_SCENES.map((sc) => (
                    <button
                      key={sc.value}
                      type="button"
                      onClick={() => updateLocal({ trackScene: sc.value })}
                      className={`px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider transition-colors ${
                        trackScene === sc.value
                          ? 'notch-sm bg-accent font-bold text-accent-ink'
                          : 'border border-hairline text-pending hover:border-accent hover:text-correct'
                      }`}
                    >
                      {sc.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {isAdmin && (
              <div className="border-l-2 border-accent bg-surface px-4 py-3 font-mono text-xs">
                <span className="text-correct">{copy.status.adminNoRace} </span>
                <Link to="/admin" className="text-accent underline">
                  Open Stewards console
                </Link>
              </div>
            )}

            {/* Secondary text actions */}
            <div className="hairline-t flex flex-wrap items-center gap-6 pt-5 font-mono text-xs uppercase tracking-[0.14em]">
              <Link to="/room/new" className="text-correct hover:text-accent">
                {copy.home.createRoom}
              </Link>
              <Link to="/practice" className="text-correct hover:text-accent">
                {copy.home.practice}
              </Link>
              <button
                type="button"
                onClick={() => setJoinOpen((v) => !v)}
                className="text-correct hover:text-accent"
              >
                {copy.home.joinWithCode}
              </button>
            </div>

            {joinOpen && (
              <form
                onSubmit={handleJoinSubmit}
                className="flex flex-wrap items-start gap-3 border-l-2 border-hairline-strong pl-4"
              >
                <PitInput
                  label="Room Code"
                  placeholder="K7M9PQ"
                  maxLength={6}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  error={joinError}
                  className="w-48"
                  inputClassName="uppercase tracking-[0.25em]"
                />
                <div className="pt-6">
                  <PitButton type="submit" variant="secondary" size="md">
                    Enter grid
                  </PitButton>
                </div>
              </form>
            )}

            {isGuest && !isAdmin && (
              <p className="font-mono text-xs text-pending">
                {copy.home.guestPrompt}{' '}
                <Link to="/auth" state={{ tab: 'register' }} className="text-accent underline">
                  Issue licence
                </Link>
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Right column: Live racers & Today's board */}
      <aside className="hairline-l flex flex-col gap-6 lg:col-span-5 lg:pl-8">
        <div className="hairline-b flex items-end justify-between pb-4">
          <div>
            <span className="font-mono-label text-pending">{copy.home.liveRacers}</span>
            <div className="font-display-hero mt-1 text-6xl text-correct">
              <SplitFlapNumber value={summary.liveRacers} unit="RACERS" />
            </div>
          </div>
          <Link
            to="/leaderboard"
            className="font-mono text-xs uppercase tracking-widest text-pending hover:text-accent"
          >
            Full standings
          </Link>
        </div>

        <div>
          <div className="mb-3 flex items-center justify-between">
            <span className="font-mono-label text-pending">
              {copy.home.todaysBoard} {'//'} {config.modeLabels[mode]}
            </span>
          </div>

          {summary.loading ? (
            <RulerSkeleton rows={5} label="Reading timing tower" />
          ) : summary.error ? (
            <ErrorState
              code={summary.error.code}
              message={summary.error.message}
              onRetry={() => fetchSummary(false)}
            />
          ) : summary.todayTop5.length === 0 ? (
            <EmptyState icon={FlagGlyph} title={copy.status.emptyLeaderboard} />
          ) : (
            <TimingTower
              rows={summary.todayTop5}
              currentUsername={user?.username}
              metricLabel="WPM"
              secondaryLabel="ACC"
              onRowClick={(r) => r.raceId && navigate(`/result/${r.raceId}`)}
            />
          )}
        </div>
      </aside>
    </MotionSection>
  );
}
