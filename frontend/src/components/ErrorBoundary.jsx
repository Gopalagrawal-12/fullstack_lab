import { Component } from 'react';
import { Link } from 'react-router-dom';
import { AlertGlyph } from './glyphs/index.jsx';

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <section
          role="alert"
          className="mx-auto my-12 max-w-2xl border border-hairline bg-surface p-8"
        >
          <div className="flex items-center gap-3 text-error">
            <AlertGlyph size={20} />
            <span className="font-mono-label">SECTOR FAULT // TELEMETRY INTERRUPTED</span>
          </div>
          <h1 className="mt-4 font-display text-5xl font-extrabold uppercase tracking-tight">
            Instrument crash
          </h1>
          <p className="mt-3 text-sm text-pending">
            {this.state.error?.message || 'Unexpected rendering error in this sector.'}
          </p>
          <div className="mt-6 flex flex-wrap gap-4">
            <button
              type="button"
              onClick={() => this.setState({ error: null })}
              className="notch-sm bg-accent px-5 py-2.5 font-mono text-xs font-bold uppercase tracking-widest text-accent-ink"
            >
              Retry sector
            </button>
            <Link
              to="/"
              onClick={() => this.setState({ error: null })}
              className="border border-hairline px-5 py-2.5 font-mono text-xs uppercase tracking-widest text-correct hover:border-accent"
            >
              Return to grid
            </Link>
          </div>
        </section>
      );
    }
    return this.props.children;
  }
}
