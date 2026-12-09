import { forwardRef, useId } from 'react';

/**
 * Hairline Pit Wall input field.
 * Zero rounded corners, bottom + subtle side hairline, inline mono error beneath.
 */
export const PitInput = forwardRef(function PitInput(
  { label, error, hint, id: providedId, className = '', inputClassName = '', ...rest },
  ref
) {
  const autoId = useId();
  const id = providedId || autoId;
  const errorId = `${id}-err`;
  const hintId = `${id}-hint`;

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      {label && (
        <label htmlFor={id} className="font-mono-label text-pending">
          {label}
        </label>
      )}
      <input
        ref={ref}
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : hint ? hintId : undefined}
        className={`w-full border border-hairline border-b-hairline-strong bg-surface-elev px-3.5 py-2.5 font-mono text-sm font-medium text-correct caret-accent placeholder:text-pending focus:border-accent focus:bg-surface focus:outline-none ${
          error ? 'border-error' : ''
        } ${inputClassName}`}
        {...rest}
      />
      {hint && !error && (
        <span id={hintId} className="font-mono text-[11px] text-pending">
          {hint}
        </span>
      )}
      {error && (
        <span id={errorId} role="alert" className="font-mono text-[11px] text-error">
          {error}
        </span>
      )}
    </div>
  );
});
