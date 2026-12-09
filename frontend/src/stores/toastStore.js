import { create } from 'zustand';
import { copy } from '../copy.js';

let nextToastId = 1;

/**
 * @typedef {Object} ToastItem
 * @property {number} id
 * @property {string} message
 * @property {'info' | 'warn' | 'error'} tone
 */

export const useToastStore = create((set, get) => ({
  /** @type {ToastItem[]} */
  items: [],

  /**
   * Push a Race Control radio message (max 3 stacked).
   * @param {string} message
   * @param {'info' | 'warn' | 'error'} [tone]
   * @param {number} [durationMs]
   */
  push(message, tone = 'info', durationMs = 4200) {
    const id = nextToastId++;
    const formatted = message.startsWith(copy.toasts.prefix)
      ? message
      : `${copy.toasts.prefix}${message}`;
    set((state) => ({
      items: [...state.items, { id, message: formatted, tone }].slice(-3),
    }));
    if (durationMs > 0) {
      setTimeout(() => {
        get().dismiss(id);
      }, durationMs);
    }
    return id;
  },

  dismiss(id) {
    set((state) => ({
      items: state.items.filter((t) => t.id !== id),
    }));
  },

  clear() {
    set({ items: [] });
  },
}));
