import { Link } from 'react-router-dom';
import { KeyboardGlyph } from '../components/glyphs/index.jsx';
import { PitButton } from '../components/ui/PitButton.jsx';
import { copy } from '../copy.js';

export default function KeyboardRequired() {
  return (
    <section className="mx-auto my-12 max-w-xl border border-hairline bg-surface p-8">
      <div className="flex items-center gap-3 text-accent">
        <KeyboardGlyph size={20} />
        <span className="font-mono-label">HARDWARE CHECK // INPUT</span>
      </div>
      <h1 className="font-display mt-3 text-5xl font-extrabold uppercase">
        {copy.status.keyboardRequired}
      </h1>
      <p className="mt-3 font-mono text-sm leading-relaxed text-pending">
        {copy.status.keyboardRequiredDetail}
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link to="/leaderboard">
          <PitButton variant="primary">View Standings</PitButton>
        </Link>
        <Link to="/">
          <PitButton variant="secondary">Return to Grid</PitButton>
        </Link>
      </div>
    </section>
  );
}
