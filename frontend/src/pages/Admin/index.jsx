import { useCallback, useEffect, useRef, useState } from 'react';
import { adminApi } from '../../api/endpoints/index.js';
import { config } from '../../config.js';
import { copy, getErrorCopy } from '../../copy.js';
import { useInterval } from '../../hooks/useVisibility.js';
import { useToastStore } from '../../stores/toastStore.js';
import { InquiryPanel } from '../../components/InquiryPanel.jsx';
import { UnderlineTabs } from '../../components/ModeDial.jsx';
import { PitButton } from '../../components/ui/PitButton.jsx';
import { PitInput } from '../../components/ui/PitInput.jsx';
import { RulerSkeleton } from '../../components/RulerSkeleton.jsx';
import { EmptyState } from '../../components/EmptyState.jsx';
import { ErrorState } from '../../components/ErrorState.jsx';
import { ShieldGlyph, TapeGlyph } from '../../components/glyphs/index.jsx';

const SECTIONS = [
  { id: 'live', label: '01 Live' },
  { id: 'metrics', label: '02 Metrics' },
  { id: 'texts', label: '03 Texts' },
  { id: 'flags', label: '04 Flags' },
  { id: 'users', label: '05 Users' },
];

function MiniSparkline({ values = [] }) {
  if (values.length < 2) {
    return <div className="h-12 w-full border-b border-hairline" />;
  }
  const w = 260;
  const h = 48;
  const max = Math.max(10, ...values);
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * w;
      const y = h - 4 - (v / max) * (h - 8);
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-12 w-full" aria-hidden="true">
      <path d={pts} fill="none" stroke="var(--color-accent)" strokeWidth="1.5" />
    </svg>
  );
}

export default function Admin() {
  const pushToast = useToastStore((s) => s.push);
  const [section, setSection] = useState('live');

  // Live + Metrics state with ring buffer (30 samples)
  const [liveState, setLiveState] = useState({ loading: true, rooms: [], metrics: null, error: null });
  const p95RingRef = useRef([]);

  // Texts state
  const [textFilter, setTextFilter] = useState('PENDING');
  const [textPage, setTextPage] = useState(1);
  const [textBusyId, setTextBusyId] = useState(null);
  const [textsState, setTextsState] = useState({ loading: true, items: [], totalPages: 1, error: null });
  const [newText, setNewText] = useState({ mode: 'QUOTES', title: '', body: '' });

  // Flags state
  const [flagFilter, setFlagFilter] = useState('OPEN');
  const [flagsState, setFlagsState] = useState({ loading: true, items: [], error: null });
  const [selectedFlag, setSelectedFlag] = useState(null);
  const [flagBusy, setFlagBusy] = useState(false);

  // Users state
  const [userSearch, setUserSearch] = useState('');
  const [userPage, setUserPage] = useState(1);
  const [usersState, setUsersState] = useState({ loading: true, items: [], totalPages: 1, error: null });
  const [userActionError, setUserActionError] = useState('');

  const loadLive = useCallback(async () => {
    try {
      const [roomsRes, metricsRes] = await Promise.all([adminApi.getRooms(), adminApi.getMetrics()]);
      const rooms = roomsRes?.rooms || roomsRes?.items || (Array.isArray(roomsRes) ? roomsRes : []);
      const p95 = Number(metricsRes?.p95Ms ?? metricsRes?.latency?.p95 ?? 0);
      p95RingRef.current = [...p95RingRef.current, p95].slice(-30);
      setLiveState({ loading: false, rooms, metrics: metricsRes, error: null });
    } catch (err) {
      setLiveState((s) => ({ ...s, loading: false, error: err }));
    }
  }, []);

  const loadTexts = useCallback(async () => {
    setTextsState((s) => ({ ...s, loading: true, error: null }));
    try {
      const res = await adminApi.getTexts({
        status: textFilter === 'ALL' ? undefined : textFilter,
        page: textPage,
        limit: 20,
      });
      setTextsState({
        loading: false,
        items: res?.items || res?.texts || (Array.isArray(res) ? res : []),
        totalPages: res?.totalPages || 1,
        error: null,
      });
    } catch (err) {
      setTextsState({ loading: false, items: [], totalPages: 1, error: err });
    }
  }, [textFilter, textPage]);

  const loadFlags = useCallback(async () => {
    setFlagsState((s) => ({ ...s, loading: true, error: null }));
    try {
      const res = await adminApi.getFlags({ status: flagFilter === 'ALL' ? undefined : flagFilter });
      setFlagsState({
        loading: false,
        items: res?.items || res?.flags || (Array.isArray(res) ? res : []),
        error: null,
      });
    } catch (err) {
      setFlagsState({ loading: false, items: [], error: err });
    }
  }, [flagFilter]);

  const loadUsers = useCallback(async () => {
    setUsersState((s) => ({ ...s, loading: true, error: null }));
    try {
      const res = await adminApi.getUsers({ search: userSearch, page: userPage, limit: 20 });
      setUsersState({
        loading: false,
        items: res?.items || res?.users || (Array.isArray(res) ? res : []),
        totalPages: res?.totalPages || 1,
        error: null,
      });
    } catch (err) {
      setUsersState({ loading: false, items: [], totalPages: 1, error: err });
    }
  }, [userSearch, userPage]);

  useEffect(() => {
    if (section === 'live' || section === 'metrics') loadLive();
    else if (section === 'texts') loadTexts();
    else if (section === 'flags') loadFlags();
    else if (section === 'users') loadUsers();
  }, [section, loadLive, loadTexts, loadFlags, loadUsers]);

  // Poll Live + Metrics every 5 s while active
  useInterval(() => {
    if (section === 'live' || section === 'metrics') loadLive();
  }, 5000);

  async function openFlagDetail(id) {
    try {
      const detail = await adminApi.getFlag(id);
      setSelectedFlag(detail?.flag || detail);
    } catch (err) {
      pushToast(getErrorCopy(err?.code, err?.message), 'error');
    }
  }

  // Optimistic flag resolve with rollback on error
  async function handleResolveFlag(id, decision) {
    const prevItems = flagsState.items;
    const prevSelected = selectedFlag;

    setFlagBusy(true);
    setFlagsState((s) => ({
      ...s,
      items: s.items.map((f) => (f.id === id ? { ...f, status: decision.status } : f)),
    }));
    setSelectedFlag((prev) => (prev ? { ...prev, status: decision.status } : prev));

    try {
      await adminApi.resolveFlag(id, decision);
      pushToast(`Inquiry ${decision.status.toLowerCase()}.`, 'info');
      loadFlags();
    } catch (err) {
      // Rollback optimistic change
      setFlagsState((s) => ({ ...s, items: prevItems }));
      setSelectedFlag(prevSelected);
      pushToast(getErrorCopy(err?.code, err?.message), 'error');
    } finally {
      setFlagBusy(false);
    }
  }

  async function handleToggleUserBan(target) {
    setUserActionError('');
    try {
      await adminApi.updateUser(target.id, { banned: !target.banned });
      pushToast(target.banned ? `Reinstated ${target.username}` : `Disqualified ${target.username}`, 'info');
      loadUsers();
    } catch (err) {
      // Surface SELF_BAN_FORBIDDEN / LAST_ADMIN_FORBIDDEN verbatim
      const msg = err?.message || getErrorCopy(err?.code);
      setUserActionError(err?.code ? `${err.code}: ${msg}` : msg);
      pushToast(msg, 'error');
    }
  }

  async function handleToggleUserRole(target) {
    setUserActionError('');
    const nextRole = target.role === 'ADMIN' ? 'RACER' : 'ADMIN';
    try {
      await adminApi.updateUser(target.id, { role: nextRole });
      pushToast(`${target.username} assigned role ${nextRole}.`, 'info');
      loadUsers();
    } catch (err) {
      const msg = err?.message || getErrorCopy(err?.code);
      setUserActionError(err?.code ? `${err.code}: ${msg}` : msg);
      pushToast(msg, 'error');
    }
  }

  async function handleTextAction(id, patch) {
    setTextBusyId(id);
    try {
      await adminApi.updateText(id, patch);
      pushToast(
        patch.status === 'ACTIVE'
          ? 'Approved — sector text is now ACTIVE in race rotation.'
          : 'Sector text disabled.',
        'info'
      );
      await loadTexts();
    } catch (err) {
      pushToast(getErrorCopy(err?.code, err?.message), 'error');
    } finally {
      setTextBusyId(null);
    }
  }

  async function handleCreateAdminText(e) {
    e.preventDefault();
    try {
      await adminApi.createText(newText);
      setNewText({ mode: 'QUOTES', title: '', body: '' });
      pushToast('Text added to rotation.', 'info');
      loadTexts();
    } catch (err) {
      pushToast(getErrorCopy(err?.code, err?.message), 'error');
    }
  }

  const m = liveState.metrics || {};

  return (
    <div className="grid gap-8 py-6 lg:grid-cols-12">
      {/* Left vertical 5-section stewards nav */}
      <aside className="hairline-r flex flex-col gap-4 lg:col-span-3 lg:pr-6">
        <div className="flex items-center gap-2 text-accent">
          <ShieldGlyph size={18} />
          <span className="font-mono-label">RACE CONTROL // STEWARDS</span>
        </div>
        <nav aria-label="Stewards sections" className="flex flex-row gap-2 overflow-x-auto lg:flex-col">
          {SECTIONS.map((s) => {
            const active = section === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setSection(s.id)}
                className={`hairline-b px-3 py-2.5 text-left font-mono text-xs uppercase tracking-[0.14em] ${
                  active ? 'border-l-2 border-l-accent bg-surface text-accent' : 'text-pending hover:text-correct'
                }`}
              >
                {s.label}
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main console area */}
      <div className="flex flex-col gap-6 lg:col-span-9">
        {section === 'live' && (
          <section className="flex flex-col gap-6">
            <h1 className="font-display text-5xl font-extrabold uppercase">Live Telemetry</h1>
            {liveState.loading ? (
              <RulerSkeleton rows={4} label="Polling active rooms" />
            ) : liveState.error ? (
              <ErrorState code={liveState.error.code} message={liveState.error.message} onRetry={loadLive} />
            ) : (
              <>
                <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
                  <div className="hairline-l pl-4">
                    <span className="font-mono-label text-pending">SOCKETS</span>
                    <div className="font-display-hero text-6xl text-accent">{m.sockets ?? 0}</div>
                  </div>
                  <div className="hairline-l pl-4">
                    <span className="font-mono-label text-pending">IN RACES</span>
                    <div className="font-display-hero text-6xl text-correct">{m.racersInRaces ?? 0}</div>
                  </div>
                  <div className="hairline-l pl-4">
                    <span className="font-mono-label text-pending">ROOMS</span>
                    <div className="font-display-hero text-6xl text-correct">{liveState.rooms.length}</div>
                  </div>
                  <div className="hairline-l pl-4">
                    <span className="font-mono-label text-pending">P95 LATENCY</span>
                    <div className="font-display-hero text-6xl text-correct">
                      {m.p95Ms ?? m.latency?.p95 ?? 0}
                      <span className="text-2xl text-pending">ms</span>
                    </div>
                  </div>
                </div>

                <div className="hairline-t">
                  {liveState.rooms.length === 0 ? (
                    <EmptyState title="No active rooms." className="mt-4" />
                  ) : (
                    liveState.rooms.map((rm) => (
                      <div
                        key={rm.code || rm.id}
                        className="hairline-b flex items-center justify-between px-2 py-3 font-mono text-xs"
                      >
                        <span className="font-bold text-accent">{rm.code}</span>
                        <span>{rm.mode}</span>
                        <span className="text-pending">{rm.status}</span>
                        <span className="font-tabular">{rm.playerCount ?? rm.participants?.length ?? 0} racers</span>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </section>
        )}

        {section === 'metrics' && (
          <section className="flex flex-col gap-6">
            <h1 className="font-display text-5xl font-extrabold uppercase">Server Metrics</h1>
            <div className="grid gap-6 sm:grid-cols-3">
              <div className="hairline-all p-5">
                <span className="font-mono-label text-pending">P50 LATENCY</span>
                <div className="font-display-hero mt-2 text-7xl text-correct">
                  {m.p50Ms ?? m.latency?.p50 ?? 0}<span className="text-2xl text-pending">ms</span>
                </div>
              </div>
              <div className="hairline-all p-5">
                <span className="font-mono-label text-pending">P95 LATENCY</span>
                <div className="font-display-hero mt-2 text-7xl text-accent">
                  {m.p95Ms ?? m.latency?.p95 ?? 0}<span className="text-2xl text-pending">ms</span>
                </div>
                <MiniSparkline values={p95RingRef.current} />
              </div>
              <div className="hairline-all p-5">
                <span className="font-mono-label text-pending">P99 LATENCY</span>
                <div className="font-display-hero mt-2 text-7xl text-correct">
                  {m.p99Ms ?? m.latency?.p99 ?? 0}<span className="text-2xl text-pending">ms</span>
                </div>
              </div>
            </div>
            <div className="hairline-all grid gap-4 p-5 font-mono text-xs sm:grid-cols-2">
              <div>
                <span className="text-pending">EVENT LOOP DELAY</span>
                <div className="font-tabular mt-1 text-2xl text-correct">
                  {m.eventLoopDelayMs ?? 0} ms
                </div>
              </div>
              <div>
                <span className="text-pending">HEAP MEMORY RSS</span>
                <div className="font-tabular mt-1 text-2xl text-correct">
                  {m.memoryMb ?? m.rssMb ?? 0} MB
                </div>
              </div>
            </div>

            <div className="pit-panel p-5">
              <div className="mb-3 flex items-center justify-between">
                <span className="font-mono-label text-pending">RECENT BACKEND TELEMETRY &amp; FAILURES</span>
                <span className="font-mono text-[10px] text-pending">
                  {(m.recentEvents || []).length} EVENTS
                </span>
              </div>
              {(m.recentEvents || []).length === 0 ? (
                <p className="font-mono text-xs text-pending">No recent socket/HTTP anomalies recorded.</p>
              ) : (
                <div className="max-h-64 overflow-y-auto hairline-t">
                  {(m.recentEvents || []).map((ev, idx) => (
                    <div
                      key={`${ev.ts}-${idx}`}
                      className="hairline-b flex flex-wrap items-center justify-between gap-2 py-2 font-mono text-[11px]"
                    >
                      <span className="flex items-center gap-2">
                        <span className="text-pending">{String(ev.ts).slice(11, 19)}</span>
                        <span
                          className={`px-1.5 py-0.5 text-[9px] font-bold ${
                            ev.level === 'error'
                              ? 'bg-error text-accent-ink'
                              : ev.level === 'warn'
                                ? 'border border-accent text-accent'
                                : 'border border-hairline text-pending'
                          }`}
                        >
                          {ev.channel}
                        </span>
                        <span className="text-correct">{ev.event}</span>
                      </span>
                      <span className="text-pending">
                        {ev.code || ev.status || ''} {ev.detail ? `· ${ev.detail}` : ''}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {section === 'texts' && (
          <section className="flex flex-col gap-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="font-display text-5xl font-extrabold uppercase">Texts Queue</h1>
                <p className="mt-1 font-mono text-xs text-pending">
                  PENDING submissions await steward approval before entering live race/practice pools.
                </p>
              </div>
              <UnderlineTabs
                label="Text status filter"
                options={[
                  { value: 'PENDING', label: 'Pending' },
                  { value: 'ACTIVE', label: 'Active' },
                  { value: 'DISABLED', label: 'Disabled' },
                  { value: 'ALL', label: 'All' },
                ]}
                value={textFilter}
                onChange={(st) => {
                  setTextFilter(st);
                  setTextPage(1);
                }}
              />
            </div>
            <form onSubmit={handleCreateAdminText} className="hairline-all grid gap-4 bg-surface/40 p-4 sm:grid-cols-12">
              <div className="sm:col-span-3">
                <label htmlFor="adm-mode" className="font-mono-label text-pending">Mode</label>
                <select
                  id="adm-mode"
                  value={newText.mode}
                  onChange={(e) => setNewText((s) => ({ ...s, mode: e.target.value }))}
                  className="mt-1 w-full border border-hairline bg-bg px-2 py-2 font-mono text-xs text-correct"
                >
                  {config.modes.map((md) => (
                    <option key={md} value={md}>{md}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-3">
                <PitInput
                  label="Title"
                  value={newText.title}
                  onChange={(e) => setNewText((s) => ({ ...s, title: e.target.value }))}
                />
              </div>
              <div className="sm:col-span-4">
                <PitInput
                  label="Body (80-400 chars)"
                  value={newText.body}
                  onChange={(e) => setNewText((s) => ({ ...s, body: e.target.value }))}
                />
              </div>
              <div className="flex items-end sm:col-span-2">
                <PitButton type="submit" variant="primary" size="sm">Create</PitButton>
              </div>
            </form>

            {textsState.loading ? (
              <RulerSkeleton rows={5} label="Loading text queue" />
            ) : textsState.error ? (
              <ErrorState code={textsState.error.code} message={textsState.error.message} onRetry={loadTexts} />
            ) : textsState.items.length === 0 ? (
              <EmptyState title={`No ${textFilter === 'ALL' ? '' : `${textFilter.toLowerCase()} `}texts in queue.`} />
            ) : (
              <>
                <div className="hairline-t">
                  {textsState.items.map((t) => {
                    const isActive = t.status === 'ACTIVE';
                    const isDisabled = t.status === 'DISABLED';
                    const busyRow = textBusyId === t.id;
                    return (
                      <div
                        key={t.id}
                        className="hairline-b flex flex-wrap items-center justify-between gap-4 px-2 py-3 font-mono text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                                isActive
                                  ? 'border border-ok/50 text-ok'
                                  : isDisabled
                                    ? 'border border-error/50 text-error'
                                    : 'bg-accent text-accent-ink'
                              }`}
                            >
                              {t.status}
                            </span>
                            <span className="font-bold text-correct">{t.title || 'Untitled sector'}</span>
                            <span className="text-[10px] text-pending">
                              {t.mode} · {t.difficulty || 'MEDIUM'} · {t.length || t.body?.length || 0}c
                            </span>
                          </div>
                          {t.body && (
                            <p className="mt-1 truncate text-[11px] text-pending">{t.body}</p>
                          )}
                        </div>
                        <div className="flex gap-2">
                          {!isActive && (
                            <PitButton
                              size="sm"
                              variant="primary"
                              disabled={busyRow}
                              onClick={() => handleTextAction(t.id, { status: 'ACTIVE' })}
                            >
                              {isDisabled ? 'Re-enable' : 'Approve'}
                            </PitButton>
                          )}
                          {!isDisabled && (
                            <PitButton
                              size="sm"
                              variant="danger"
                              disabled={busyRow}
                              onClick={() => handleTextAction(t.id, { status: 'DISABLED' })}
                            >
                              Disable
                            </PitButton>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
                {textsState.totalPages > 1 && (
                  <div className="flex items-center justify-between font-mono text-xs text-pending">
                    <PitButton
                      size="sm"
                      variant="secondary"
                      disabled={textPage <= 1}
                      onClick={() => setTextPage((p) => p - 1)}
                    >
                      Prev
                    </PitButton>
                    <span>
                      Page {textPage} of {textsState.totalPages}
                    </span>
                    <PitButton
                      size="sm"
                      variant="secondary"
                      disabled={textPage >= textsState.totalPages}
                      onClick={() => setTextPage((p) => p + 1)}
                    >
                      Next
                    </PitButton>
                  </div>
                )}
              </>
            )}
          </section>
        )}

        {section === 'flags' && (
          <section className="flex flex-col gap-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h1 className="font-display text-5xl font-extrabold uppercase">Flags Inquiry</h1>
              <UnderlineTabs
                label="Flag status filter"
                options={[
                  { value: 'OPEN', label: 'Open' },
                  { value: 'CONFIRMED', label: 'Confirmed' },
                  { value: 'DISMISSED', label: 'Dismissed' },
                  { value: 'ALL', label: 'All' },
                ]}
                value={flagFilter}
                onChange={setFlagFilter}
              />
            </div>

            {flagsState.loading ? (
              <RulerSkeleton rows={4} label="Loading steward flags" />
            ) : flagsState.error ? (
              <ErrorState code={flagsState.error.code} message={flagsState.error.message} onRetry={loadFlags} />
            ) : flagsState.items.length === 0 ? (
              <EmptyState icon={TapeGlyph} title={copy.status.emptyFlags} />
            ) : (
              <div className="hairline-t">
                {flagsState.items.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => openFlagDetail(f.id)}
                    className={`hairline-b flex w-full items-center justify-between px-3 py-3 text-left font-mono text-xs hover:bg-surface/60 ${
                      selectedFlag?.id === f.id ? 'border-l-2 border-l-accent bg-surface/60' : ''
                    }`}
                  >
                    <span className="text-correct">{f.username || f.userId}</span>
                    <span className="text-pending">
                      {f.mode || 'QUOTES'} · {f.netWpm ?? '—'} WPM
                    </span>
                    <span className="text-accent">{f.status}</span>
                  </button>
                ))}
              </div>
            )}

            <InquiryPanel flag={selectedFlag} onResolve={handleResolveFlag} busy={flagBusy} />
          </section>
        )}

        {section === 'users' && (
          <section className="flex flex-col gap-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h1 className="font-display text-5xl font-extrabold uppercase">Driver Registry</h1>
              <PitInput
                label="Search driver"
                placeholder="Username or email..."
                value={userSearch}
                onChange={(e) => {
                  setUserSearch(e.target.value);
                  setUserPage(1);
                }}
                className="w-64"
              />
            </div>

            {userActionError && (
              <p role="alert" className="border-l-2 border-error bg-surface px-3 py-2 font-mono text-xs text-error">
                {userActionError}
              </p>
            )}

            {usersState.loading ? (
              <RulerSkeleton rows={5} label="Loading user registry" />
            ) : usersState.error ? (
              <ErrorState code={usersState.error.code} message={usersState.error.message} onRetry={loadUsers} />
            ) : (
              <div className="hairline-t">
                {usersState.items.map((u) => (
                  <div
                    key={u.id}
                    className="hairline-b flex flex-wrap items-center justify-between gap-4 px-2 py-3 font-mono text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="font-bold text-correct">{u.username}</span>
                        <span
                          className={`notch-sm px-2 py-0.5 text-[10px] font-bold tracking-[0.12em] ${
                            u.role === 'ADMIN'
                              ? 'bg-accent text-accent-ink'
                              : 'border border-hairline-strong text-pending'
                          }`}
                        >
                          {u.role}
                        </span>
                        {u.banned && <span className="border border-error/60 px-1.5 py-0.5 text-[10px] text-error">BANNED</span>}
                      </div>
                      <div className="mt-1 text-[11px] text-pending">
                        {u.email || '—'} · {u.totalRaces ?? 0} laps · {Math.round(u.avgWpm ?? 0)} avg WPM
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <PitButton
                        size="sm"
                        variant="secondary"
                        onClick={() => handleToggleUserRole(u)}
                      >
                        {u.role === 'ADMIN' ? 'Make Racer' : 'Make Admin'}
                      </PitButton>
                      <PitButton
                        size="sm"
                        variant={u.banned ? 'secondary' : 'danger'}
                        onClick={() => handleToggleUserBan(u)}
                      >
                        {u.banned ? 'Unban' : 'Ban'}
                      </PitButton>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {usersState.totalPages > 1 && (
              <div className="flex items-center justify-between font-mono text-xs text-pending">
                <PitButton
                  size="sm"
                  variant="secondary"
                  disabled={userPage <= 1}
                  onClick={() => setUserPage((p) => p - 1)}
                >
                  Prev
                </PitButton>
                <span>
                  Page {userPage} of {usersState.totalPages}
                </span>
                <PitButton
                  size="sm"
                  variant="secondary"
                  disabled={userPage >= usersState.totalPages}
                  onClick={() => setUserPage((p) => p + 1)}
                >
                  Next
                </PitButton>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
