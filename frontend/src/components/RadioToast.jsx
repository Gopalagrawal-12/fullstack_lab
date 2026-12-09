import { useToastStore } from '../stores/toastStore.js';
import { CloseGlyph } from './glyphs/index.jsx';

/**
 * RadioToast — Thin "RACE CONTROL: ..." strip anchored bottom-left.
 * Max 3 stacked, aria-live polite, no rounded boxes or drop-shadow cards.
 */
export function RadioToastStack() {
  const items = useToastStore((s) => s.items);
  const dismiss = useToastStore((s) => s.dismiss);

  return (
    <div
      aria-live="polite"
      aria-relevant="additions text"
      className="pointer-events-none fixed bottom-4 left-4 z-50 flex max-w-md flex-col gap-1.5"
    >
      {items.map((item) => {
        const toneBorder =
          item.tone === 'error'
            ? 'border-l-error text-error'
            : item.tone === 'warn'
              ? 'border-l-accent text-accent'
              : 'border-l-correct text-correct';

        return (
          <div
            key={item.id}
            role="status"
            className={`pointer-events-auto flex items-center justify-between gap-4 border border-hairline border-l-2 bg-surface px-3 py-2 font-mono text-xs tracking-wide ${toneBorder}`}
          >
            <span className="text-correct">{item.message}</span>
            <button
              type="button"
              onClick={() => dismiss(item.id)}
              aria-label="Dismiss radio message"
              className="text-pending hover:text-correct"
            >
              <CloseGlyph size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
