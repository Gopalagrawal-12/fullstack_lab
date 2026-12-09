import { useEffect, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { useSettingsStore, applySettingsToDocument } from '../stores/settingsStore.js';
import { useAuthStore } from '../stores/authStore.js';
import { copy } from '../copy.js';
import { RulerSkeleton } from '../components/RulerSkeleton.jsx';
import '../api/http.js';

export function Providers({ children }) {
  const theme = useSettingsStore((s) => s.theme);
  const fontSize = useSettingsStore((s) => s.fontSize);
  const calmMode = useSettingsStore((s) => s.calmMode);
  const soundEnabled = useSettingsStore((s) => s.soundEnabled);

  const authStatus = useAuthStore((s) => s.status);
  const boot = useAuthStore((s) => s.boot);
  const [showSplash, setShowSplash] = useState(false);

  useEffect(() => {
    applySettingsToDocument({ theme, fontSize, calmMode, soundEnabled });
  }, [theme, fontSize, calmMode, soundEnabled]);

  useEffect(() => {
    boot();
  }, [boot]);

  useEffect(() => {
    if (authStatus !== 'booting') {
      setShowSplash(false);
      return undefined;
    }
    const timer = setTimeout(() => setShowSplash(true), 300);
    return () => clearTimeout(timer);
  }, [authStatus]);

  return (
    <MotionConfig reducedMotion={calmMode ? 'always' : 'user'}>
      {authStatus === 'booting' && showSplash ? (
        <div className="flex min-h-screen items-center justify-center bg-bg px-6">
          <div className="w-full max-w-md">
            <RulerSkeleton rows={3} label={copy.status.booting} />
          </div>
        </div>
      ) : (
        children
      )}
    </MotionConfig>
  );
}
