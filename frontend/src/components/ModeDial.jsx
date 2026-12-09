import { useRef } from 'react';

/**
 * ModeDial — Horizontal "gear selector" with mechanical detents and sliding indicator line.
 * Implements WAI-ARIA radiogroup keyboard semantics (Left/Right/Up/Down arrows, Home/End).
 * Also exported as UnderlineTabs for period/difficulty selectors with the same pattern.
 *
 * @param {Object} props
 * @param {Array<{ value: string, label: string, code?: string }>} props.options
 * @param {string} props.value
 * @param {(val: string) => void} props.onChange
 * @param {string} [props.label]
 * @param {string} [props.className]
 */
export function ModeDial({ options, value, onChange, label = 'Mode selector', className = '' }) {
  const refs = useRef([]);
  const activeIdx = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );

  function handleKeyDown(e, idx) {
    let nextIdx = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      nextIdx = (idx + 1) % options.length;
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      nextIdx = (idx - 1 + options.length) % options.length;
    } else if (e.key === 'Home') {
      nextIdx = 0;
    } else if (e.key === 'End') {
      nextIdx = options.length - 1;
    }
    if (nextIdx !== null) {
      e.preventDefault();
      onChange(options[nextIdx].value);
      refs.current[nextIdx]?.focus();
    }
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={`hairline-b relative inline-flex items-stretch gap-1 ${className}`}
    >
      {options.map((opt, idx) => {
        const selected = opt.value === value;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              refs.current[idx] = el;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(opt.value)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={`group relative flex flex-col items-start px-3 py-2 font-mono text-xs uppercase tracking-[0.14em] transition-colors ${
              selected ? 'text-accent' : 'text-pending hover:text-correct'
            }`}
          >
            {/* Mechanical detent tick mark */}
            <span
              aria-hidden="true"
              className={`mb-1 block h-1.5 w-px ${selected ? 'bg-accent' : 'bg-hairline-strong'}`}
            />
            <span className="flex items-center gap-1.5">
              {opt.code && (
                <span className="text-[10px] text-pending" aria-hidden="true">
                  {opt.code}
                </span>
              )}
              <span>{opt.label}</span>
            </span>
            {/* Sliding-style active indicator */}
            <span
              aria-hidden="true"
              className={`absolute inset-x-0 -bottom-px h-[2px] transition-transform duration-150 ${
                selected ? 'scale-x-100 bg-accent' : 'scale-x-0 bg-transparent'
              }`}
            />
          </button>
        );
      })}
      <span className="sr-only">
        Active: {options[activeIdx]?.label}
      </span>
    </div>
  );
}

export function UnderlineTabs({ options, value, onChange, label = 'Filter selector', className = '' }) {
  return <ModeDial options={options} value={value} onChange={onChange} label={label} className={className} />;
}
