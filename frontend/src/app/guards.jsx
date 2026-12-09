import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore.js';
import { copy } from '../copy.js';
import { ShieldGlyph } from '../components/glyphs/index.jsx';
import { PitButton } from '../components/ui/PitButton.jsx';

export function RacersOnlyScreen() {
  const location = useLocation();
  return (
    <section className="mx-auto my-12 max-w-2xl border border-hairline bg-surface p-8">
      <div className="flex items-center gap-2.5 text-accent">
        <ShieldGlyph size={18} />
        <span className="font-mono-label">SECTOR ACCESS // RACERS ONLY</span>
      </div>
      <h1 className="mt-3 font-display text-5xl font-extrabold uppercase">Racers only</h1>
      <p className="mt-3 font-mono text-sm text-pending">{copy.status.racersOnly}</p>
      <div className="mt-6 flex flex-wrap gap-4">
        <Link to="/auth" state={{ from: location.pathname, tab: 'register' }}>
          <PitButton variant="primary">Register or sign in</PitButton>
        </Link>
        <Link to="/">
          <PitButton variant="secondary">Return to grid</PitButton>
        </Link>
      </div>
    </section>
  );
}

export function StewardsOnlyScreen() {
  return (
    <section className="mx-auto my-12 max-w-2xl border border-error/60 bg-surface p-8">
      <div className="flex items-center gap-2.5 text-error">
        <ShieldGlyph size={18} />
        <span className="font-mono-label">403 // FORBIDDEN</span>
      </div>
      <h1 className="mt-3 font-display text-5xl font-extrabold uppercase">Stewards only</h1>
      <p className="mt-3 font-mono text-sm text-pending">{copy.status.stewardsOnly}</p>
      <div className="mt-6">
        <Link to="/">
          <PitButton variant="secondary">Return to grid</PitButton>
        </Link>
      </div>
    </section>
  );
}

export function RequireAuth({ children }) {
  const status = useAuthStore((s) => s.status);
  const location = useLocation();

  if (status === 'booting') return null;
  if (status === 'anonymous') {
    return <Navigate to="/auth" replace state={{ from: location.pathname + location.search }} />;
  }
  return children;
}

export function RequireRole({ allowed, children }) {
  const status = useAuthStore((s) => s.status);
  const user = useAuthStore((s) => s.user);
  const location = useLocation();

  if (status === 'booting') return null;
  if (status === 'anonymous' || !user) {
    return <Navigate to="/auth" replace state={{ from: location.pathname + location.search }} />;
  }

  if (!allowed.includes(user.role)) {
    if (allowed.includes('ADMIN') && !allowed.includes('RACER')) {
      return <StewardsOnlyScreen />;
    }
    return <RacersOnlyScreen />;
  }

  return children;
}

export function BlockAdminRacing({ children }) {
  const user = useAuthStore((s) => s.user);
  if (user?.role === 'ADMIN') {
    return (
      <section className="mx-auto my-12 max-w-2xl border border-hairline bg-surface p-8">
        <span className="font-mono-label text-accent">RACE CONTROL // ADMIN POLICY</span>
        <h1 className="mt-3 font-display text-5xl font-extrabold uppercase">Admins don&apos;t race</h1>
        <p className="mt-3 font-mono text-sm text-pending">{copy.status.adminNoRace}</p>
        <div className="mt-6 flex gap-4">
          <Link to="/admin">
            <PitButton variant="primary">Open Stewards console</PitButton>
          </Link>
          <Link to="/">
            <PitButton variant="secondary">Back to grid</PitButton>
          </Link>
        </div>
      </section>
    );
  }
  return children;
}
