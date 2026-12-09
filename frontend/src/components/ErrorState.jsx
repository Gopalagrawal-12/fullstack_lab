import { AlertGlyph } from './glyphs/index.jsx';
import { getErrorCopy } from '../copy.js';
import { PitButton } from './ui/PitButton.jsx';

/**
 * ErrorState — Shows backend error.code, human line, and retry action.
 */
export function ErrorState({ code = 'UNKNOWN', message, onRetry, className = '' }) {
  const human = message || getErrorCopy(code);

  return (
    <div role="alert" className={`border border-error/60 bg-surface p-6 ${className}`}>
      <div className="flex items-center gap-2 text-error">
        <AlertGlyph size={18} />
        <span className="font-mono-label">FAULT // {code}</span>
      </div>
      <p className="mt-2 font-mono text-sm text-correct">{human}</p>
      {onRetry && (
        <div className="mt-4">
          <PitButton variant="secondary" size="sm" onClick={onRetry}>
            Retry uplink
          </PitButton>
        </div>
      )}
    </div>
  );
}
