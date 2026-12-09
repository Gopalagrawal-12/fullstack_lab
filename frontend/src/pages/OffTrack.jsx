import { Link } from 'react-router-dom';
import { copy } from '../copy.js';
import { FlagGlyph } from '../components/glyphs/index.jsx';

export default function OffTrack() {
  return (
    <section className="mx-auto flex min-h-[65vh] max-w-3xl flex-col justify-center py-12">
      <div className="flex items-center gap-3 text-error">
        <FlagGlyph size={20} />
        <span className="font-mono-label">404 // SECTOR NOT FOUND</span>
      </div>
      <h1 className="font-display-hero mt-4 text-[96px] uppercase sm:text-[140px]">
        {copy.status.offTrack}
      </h1>
      <p className="mt-4 max-w-md text-sm text-pending">{copy.status.offTrackDetail}</p>
      <div className="mt-8">
        <Link
          to="/"
          className="notch-sm inline-block bg-accent px-6 py-3 font-mono text-xs font-bold uppercase tracking-widest text-accent-ink"
        >
          Back to starting grid
        </Link>
      </div>
    </section>
  );
}
