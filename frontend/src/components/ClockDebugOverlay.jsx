import { useEffect, useState } from 'react';
import { config } from '../config.js';
import { useRoomStore } from '../stores/roomStore.js';

/**
 * Hidden Shift+D Clock Sync Inspector (when VITE_ENABLE_DEBUG=true).
 * Shows offset, RTT, drift state, and manual resync control with zero log collection.
 */
export function ClockDebugOverlay({ clock }) {
  const [open, setOpen] = useState(false);
  const connected = useRoomStore((s) => s.connected);
  const roomStatus = useRoomStore((s) => s.room?.status || 'NONE');

  useEffect(() => {
    if (!config.enableDebug) return undefined;
    const onKey = (e) => {
      if (e.shiftKey && e.key.toUpperCase() === 'D') {
        const tag = document.activeElement?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        setOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!open || !clock) return null;

  return (
    <aside
      aria-label="Clock sync inspector"
      className="fixed bottom-4 right-4 z-50 w-72 border border-hairline-strong bg-surface p-4 font-mono text-[11px] text-correct"
    >
      <div className="mb-2 flex items-center justify-between border-b border-hairline pb-2 text-accent">
        <span className="font-bold">CLOCK SYNC // SHIFT+D</span>
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => clock.resync?.()} className="underline">
            Resync
          </button>
          <button type="button" onClick={() => setOpen(false)} className="text-correct">
            [X]
          </button>
        </div>
      </div>

      <dl className="font-tabular grid grid-cols-2 gap-y-1.5 text-[11px]">
        <dt className="text-pending">SOCKET</dt>
        <dd className={`text-right ${connected ? 'text-ok' : 'text-error'}`}>
          {connected ? 'ONLINE' : 'OFFLINE'}
        </dd>
        <dt className="text-pending">ROOM</dt>
        <dd className="text-right text-correct">{roomStatus}</dd>
        <dt className="text-pending">OFFSET</dt>
        <dd className="text-right text-correct">{clock.offset} ms</dd>
        <dt className="text-pending">RTT</dt>
        <dd className="text-right text-correct">{clock.rtt} ms</dd>
        <dt className="text-pending">DRIFT</dt>
        <dd className="text-right text-correct">{clock.drift} ms</dd>
        <dt className="text-pending">READY</dt>
        <dd className="text-right text-correct">{clock.ready ? 'SYNCED' : 'SYNCING'}</dd>
      </dl>
    </aside>
  );
}
