import { forwardRef } from 'react';

/**
 * Pit Wall notched / hairline button.
 * - primary: notched 45° clipped corner, accent fill (reserved for the single primary action on a screen)
 * - secondary: hairline border, transparent fill
 * - danger: error-red hairline or notched action
 * - ghost: text-only uppercase action
 */
export const PitButton = forwardRef(function PitButton(
  { variant = 'secondary', size = 'md', className = '', children, type = 'button', ...rest },
  ref
) {
  const sizes = {
    sm: 'px-3.5 py-1.5 text-[11px]',
    md: 'px-5 py-2.5 text-xs',
    lg: 'px-8 py-4 text-sm',
  };

  const variants = {
    primary:
      'notch-md bg-accent text-accent-ink font-bold hover:brightness-110 active:translate-y-px disabled:opacity-40 disabled:cursor-not-allowed',
    secondary:
      'border border-hairline bg-surface/50 text-correct hover:border-accent hover:text-accent active:translate-y-px disabled:opacity-40 disabled:cursor-not-allowed',
    danger:
      'notch-sm border border-error text-error bg-transparent hover:bg-error/10 active:translate-y-px disabled:opacity-40 disabled:cursor-not-allowed',
    ghost:
      'text-pending hover:text-correct bg-transparent disabled:opacity-40 disabled:cursor-not-allowed',
  };

  return (
    <button
      ref={ref}
      type={type}
      className={`inline-flex items-center justify-center gap-2 font-mono uppercase tracking-[0.14em] transition-all duration-150 ${sizes[size]} ${variants[variant]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
});
