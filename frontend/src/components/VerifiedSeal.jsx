import { StampGlyph, TapeGlyph } from './glyphs/index.jsx';
import { copy, getReasonCopy } from '../copy.js';

/**
 * VerifiedSeal — Notched stamped seal reading "VERIFIED BY SERVER",
 * or diagonal hazard-tape "UNDER REVIEW" banner when flagged.
 * Reasons are shown ONLY if provided by the backend (owner/admin).
 */
export function VerifiedSeal({ verified = true, flagged = false, reasons = [], className = '' }) {
  if (flagged) {
    return (
      <div className={`hazard-tape border border-error/70 px-4 py-3 ${className}`}>
        <div className="flex items-center gap-2 text-error">
          <TapeGlyph size={16} />
          <span className="font-mono-label">{copy.status.underReview}</span>
        </div>
        <p className="mt-1 font-mono text-xs text-correct">{copy.status.underReviewDetail}</p>
        {Array.isArray(reasons) && reasons.length > 0 && (
          <ul className="mt-2 flex flex-col gap-1 border-t border-error/30 pt-2 font-mono text-[11px] text-error">
            {reasons.map((code) => (
              <li key={code}>
                [{code}] {getReasonCopy(code)}
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  if (!verified) return null;

  return (
    <div
      className={`notch-sm inline-flex items-center gap-2 border border-ok/70 bg-ok/10 px-3.5 py-2 text-ok ${className}`}
    >
      <StampGlyph size={16} />
      <span className="font-mono-label">{copy.status.verifiedSeal}</span>
    </div>
  );
}
