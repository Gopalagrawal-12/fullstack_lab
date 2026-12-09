import { monitorEventLoopDelay } from 'node:perf_hooks';

export function createMetricsService() {
  const latencyRing = [];
  const recentEvents = [];
  let histogram = null;
  try {
    histogram = monitorEventLoopDelay({ resolution: 20 });
    histogram.enable();
  } catch {
    histogram = null;
  }

  function percentile(sorted, p) {
    if (sorted.length === 0) return 0;
    const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
    return Math.round(sorted[idx] * 100) / 100;
  }

  return {
    recordBatchLatency(ms) {
      latencyRing.push(ms);
      if (latencyRing.length > 500) latencyRing.shift();
    },

    recordEvent(entry) {
      recentEvents.unshift({
        ts: new Date().toISOString(),
        level: entry.level || 'info',
        channel: entry.channel || 'SYS',
        event: entry.event || 'log',
        ...(entry.code ? { code: entry.code } : {}),
        ...(entry.status ? { status: entry.status } : {}),
        ...(entry.path ? { path: entry.path } : {}),
        ...(entry.detail ? { detail: String(entry.detail).slice(0, 180) } : {}),
      });
      if (recentEvents.length > 80) recentEvents.pop();
    },

    snapshot({ io, roomManager }) {
      const sorted = [...latencyRing].sort((a, b) => a - b);
      const rooms = roomManager ? roomManager.listRooms() : [];
      const roomsByStatus = { WAITING: 0, COUNTDOWN: 0, RUNNING: 0, FINISHED: 0 };
      let racersInRaces = 0;

      for (const r of rooms) {
        roomsByStatus[r.status] = (roomsByStatus[r.status] || 0) + 1;
        if (r.status === 'RUNNING' || r.status === 'COUNTDOWN') {
          racersInRaces += r.participants.filter((p) => !p.isGhost && p.connected).length;
        }
      }

      const mem = process.memoryUsage();
      const elDelayMs = histogram ? Math.round((histogram.mean / 1e6) * 100) / 100 : 0;

      return {
        sockets: io ? io.engine?.clientsCount ?? io.of('/').sockets.size : 0,
        roomsByStatus,
        racersInRaces,
        p50Ms: percentile(sorted, 50),
        p95Ms: percentile(sorted, 95),
        p99Ms: percentile(sorted, 99),
        eventLoopDelayMs: elDelayMs,
        memoryMb: Math.round(mem.rss / (1024 * 1024)),
        uptimeSec: Math.round(process.uptime()),
        recentEvents: recentEvents.slice(0, 30),
      };
    },
  };
}
