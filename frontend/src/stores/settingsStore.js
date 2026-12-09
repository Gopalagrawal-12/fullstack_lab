import { create } from 'zustand';

const STORAGE_KEY = 'typerace_settings_v2';

/**
 * @typedef {'night' | 'papaya' | 'paper' | 'contrast'} ThemeName
 * @typedef {'S' | 'M' | 'L' | 'XL'} FontSizeKey
 * @typedef {'formula' | 'gt3' | 'hypercar' | 'interceptor'} CarModelKey
 * @typedef {'suzuka' | 'monaco' | 'cyber' | 'alpine'} TrackSceneKey
 * @typedef {'chase' | 'heli' | 'bumper'} CameraModeKey
 */

export const THEME_OPTIONS = [
  { value: 'night', label: 'Carbon Cyan' },
  { value: 'papaya', label: 'Papaya GP' },
  { value: 'paper', label: 'Paper' },
  { value: 'contrast', label: 'Contrast' },
];

export const CAR_MODELS = [
  { value: 'formula', label: 'F1 Aero', desc: 'Open-wheel halo + wide wings' },
  { value: 'gt3', label: 'GT3 Coupe', desc: 'Wide splitter + swan-neck wing' },
  { value: 'hypercar', label: 'Le Mans Hyper', desc: 'Dorsal shark-fin + lightbar' },
  { value: 'interceptor', label: 'Cyber Wedge', desc: 'Stealth delta + twin boosters' },
];

export const TRACK_SCENES = [
  { value: 'suzuka', label: 'Night Suzuka', desc: 'Midnight skyline & cyan lights' },
  { value: 'monaco', label: 'Monaco Sunset', desc: 'Twilight harbour & amber dusk' },
  { value: 'cyber', label: 'Neon Cybergrid', desc: 'Violet sun & laser mountains' },
  { value: 'alpine', label: 'Alpine Pass', desc: 'Snow peaks & glacier mist' },
];

export const CAMERA_MODES = [
  { value: 'chase', label: 'Chase' },
  { value: 'heli', label: 'Broadcast' },
  { value: 'bumper', label: 'Bumper' },
];

const VALID_THEMES = THEME_OPTIONS.map((t) => t.value);
const VALID_CARS = CAR_MODELS.map((c) => c.value);
const VALID_SCENES = TRACK_SCENES.map((s) => s.value);
const VALID_CAMERAS = CAMERA_MODES.map((m) => m.value);

const DEFAULT_SETTINGS = {
  theme: /** @type {ThemeName} */ ('night'),
  fontSize: /** @type {FontSizeKey} */ ('M'),
  soundEnabled: false,
  calmMode: false,
  carModel: /** @type {CarModelKey} */ ('formula'),
  trackScene: /** @type {TrackSceneKey} */ ('suzuka'),
  cameraMode: /** @type {CameraModeKey} */ ('chase'),
};

function readInitialSettings() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      theme: VALID_THEMES.includes(parsed.theme) ? parsed.theme : 'night',
      fontSize: ['S', 'M', 'L', 'XL'].includes(parsed.fontSize) ? parsed.fontSize : 'M',
      soundEnabled: Boolean(parsed.soundEnabled),
      calmMode: Boolean(parsed.calmMode),
      carModel: VALID_CARS.includes(parsed.carModel) ? parsed.carModel : 'formula',
      trackScene: VALID_SCENES.includes(parsed.trackScene) ? parsed.trackScene : 'suzuka',
      cameraMode: VALID_CAMERAS.includes(parsed.cameraMode) ? parsed.cameraMode : 'chase',
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function applySettingsToDocument(settings) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-theme', settings.theme);
  root.setAttribute('data-calm', String(Boolean(settings.calmMode)));
  const sizePx = { S: 18, M: 22, L: 26, XL: 30 }[settings.fontSize] || 22;
  root.style.setProperty('--typing-font-size', `${sizePx}px`);
}

function persistSettings(settings) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

const initial = readInitialSettings();
applySettingsToDocument(initial);

export const useSettingsStore = create((set, get) => ({
  ...initial,

  /**
   * Update one or more user settings locally and on DOM attributes.
   * @param {Partial<typeof DEFAULT_SETTINGS>} patch
   */
  updateLocal(patch) {
    const next = { ...get(), ...patch };
    const clean = {
      theme: VALID_THEMES.includes(next.theme) ? next.theme : 'night',
      fontSize: ['S', 'M', 'L', 'XL'].includes(next.fontSize) ? next.fontSize : 'M',
      soundEnabled: Boolean(next.soundEnabled),
      calmMode: Boolean(next.calmMode),
      carModel: VALID_CARS.includes(next.carModel) ? next.carModel : 'formula',
      trackScene: VALID_SCENES.includes(next.trackScene) ? next.trackScene : 'suzuka',
      cameraMode: VALID_CAMERAS.includes(next.cameraMode) ? next.cameraMode : 'chase',
    };
    persistSettings(clean);
    applySettingsToDocument(clean);
    set(clean);
  },

  /**
   * Reconcile server settings after login.
   * @param {Partial<typeof DEFAULT_SETTINGS>} serverSettings
   */
  reconcileFromServer(serverSettings) {
    if (!serverSettings || typeof serverSettings !== 'object') return;
    get().updateLocal(serverSettings);
  },
}));
