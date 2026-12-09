/**
 * Deterministic car livery & racing number generator from userId hash.
 * Colors stay readable against #0F1115 dark asphalt and Night Circuit background.
 */

const LIVERY_PALETTE = [
  { primary: '#38BDF8', stripe: '#E8EAF0', pattern: 'center-stripe' },
  { primary: '#FB7185', stripe: '#FACC15', pattern: 'chevron' },
  { primary: '#34D399', stripe: '#0F1115', pattern: 'twin-bar' },
  { primary: '#A78BFA', stripe: '#E8EAF0', pattern: 'solid' },
  { primary: '#F97316', stripe: '#E8EAF0', pattern: 'center-stripe' },
  { primary: '#22D3EE', stripe: '#0F1115', pattern: 'chevron' },
  { primary: '#E879F9', stripe: '#E8EAF0', pattern: 'twin-bar' },
  { primary: '#FACC15', stripe: '#0F1115', pattern: 'center-stripe' },
];

function hashUserId(id = '') {
  let h = 2166136261;
  for (let i = 0; i < id.length; i += 1) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function getCarIdentity(userId, isYou = false) {
  const h = hashUserId(String(userId || '0'));
  const livery = isYou
    ? { primary: '#00E5FF', stripe: '#0A0D14', pattern: 'center-stripe' }
    : LIVERY_PALETTE[h % LIVERY_PALETTE.length];
  const number = ((h % 98) + 1).toString().padStart(2, '0');
  return { ...livery, number };
}
