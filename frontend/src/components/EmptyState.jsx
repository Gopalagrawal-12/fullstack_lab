import { FlagGlyph } from './glyphs/index.jsx';

/**
 * EmptyState — Dry Pit Wall empty state with custom glyph and optional action.
 */
export function EmptyState({ icon, title, detail, action, className = '' }) {
  const Icon = icon || FlagGlyph;
  return (
    <div className={`hairline-all flex flex-col items-start gap-3 p-6 ${className}`}>
      <div className="flex items-center gap-2.5 text-pending">
        <Icon size={18} />
        <span className="font-mono-label">NO TELEMETRY</span>
      </div>
      <p className="font-mono text-sm text-correct">{title}</p>
      {detail && <p className="font-mono text-xs text-pending">{detail}</p>}
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}
