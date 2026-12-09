/**
 * RulerSkeleton — Tick-ruler scanning placeholder using transform only.
 * Replaces generic gray rounded skeleton bars with technical measurement strips.
 */
export function RulerSkeleton({ rows = 4, label = 'Loading telemetry', className = '' }) {
  return (
    <div role="status" aria-label={label} className={`flex flex-col gap-3 ${className}`}>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="hairline-b relative h-7 overflow-hidden">
          <div
            aria-hidden="true"
            className="h-full w-full opacity-35"
            style={{
              backgroundImage:
                'repeating-linear-gradient(to right, var(--color-hairline-strong) 0 1px, transparent 1px 16px)',
            }}
          />
          <div
            aria-hidden="true"
            className="animate-ruler-scan absolute inset-y-0 left-0 w-1/4 bg-accent/15"
          />
        </div>
      ))}
      <span className="font-mono-label text-pending">{label}...</span>
    </div>
  );
}
