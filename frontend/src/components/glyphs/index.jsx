/**
 * Custom 1.5px stroke SVG glyph set for The Pit Wall.
 * Angular, technical, 0px-radius aesthetic. Never uses emoji or stock icon packs.
 */

const baseProps = {
  width: 18,
  height: 18,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'square',
  strokeLinejoin: 'miter',
  'aria-hidden': 'true',
};

export function CarGlyph({ className = '', size = 18 }) {
  return (
    <svg {...baseProps} width={size} height={size} className={className}>
      <path d="M2 14h20M4 14l2-5h8l4 3h2v2M6 14v3M18 14v3M7 9l2-3h4l2 3" />
      <circle cx="7" cy="17" r="1.5" />
      <circle cx="17" cy="17" r="1.5" />
    </svg>
  );
}

export function FlagGlyph({ className = '', size = 18 }) {
  return (
    <svg {...baseProps} width={size} height={size} className={className}>
      <path d="M5 3v18M5 4h13l-2 4 2 4H5" />
    </svg>
  );
}

export function CheckeredFlagGlyph({ className = '', size = 18 }) {
  return (
    <svg {...baseProps} width={size} height={size} className={className}>
      <path d="M4 3v18M4 4h15v9H4M9 4v9M14 4v9M4 8.5h15" />
    </svg>
  );
}

export function LightsGlyph({ className = '', size = 18 }) {
  return (
    <svg {...baseProps} width={size} height={size} className={className}>
      <path d="M3 7h18v10H3zM12 3v4" />
      <circle cx="7" cy="12" r="1.5" />
      <circle cx="12" cy="12" r="1.5" />
      <circle cx="17" cy="12" r="1.5" />
    </svg>
  );
}

export function KeyboardGlyph({ className = '', size = 18 }) {
  return (
    <svg {...baseProps} width={size} height={size} className={className}>
      <path d="M2 6h20v12H2zM5 10h2M9 10h2M13 10h2M17 10h2M6 14h12" />
    </svg>
  );
}

export function ReplayGlyph({ className = '', size = 18 }) {
  return (
    <svg {...baseProps} width={size} height={size} className={className}>
      <path d="M4 12a8 8 0 1 0 2.3-5.6L4 9M4 4v5h5M10 9.5l5 2.5-5 2.5z" />
    </svg>
  );
}

export function StampGlyph({ className = '', size = 18 }) {
  return (
    <svg {...baseProps} width={size} height={size} className={className}>
      <path d="M9 4h6v5l-2 2v3h5v3H6v-3h5v-3L9 9zM5 20h14" />
    </svg>
  );
}

export function TapeGlyph({ className = '', size = 18 }) {
  return (
    <svg {...baseProps} width={size} height={size} className={className}>
      <path d="M3 8h18v8H3zM7 8l-3 8M13 8l-3 8M19 8l-3 8" />
    </svg>
  );
}

export function GhostGlyph({ className = '', size = 18 }) {
  return (
    <svg {...baseProps} width={size} height={size} className={className}>
      <path d="M6 20V10a6 6 0 0 1 12 0v10l-3-2-3 2-3-2zM9.5 10.5h.5M14 10.5h.5" />
    </svg>
  );
}

export function CopyGlyph({ className = '', size = 18 }) {
  return (
    <svg {...baseProps} width={size} height={size} className={className}>
      <path d="M9 9h11v11H9zM5 15H4V4h11v1" />
    </svg>
  );
}

export function KickGlyph({ className = '', size = 18 }) {
  return (
    <svg {...baseProps} width={size} height={size} className={className}>
      <path d="M9 4H4v16h5M14 8l5 4-5 4M9 12h10" />
    </svg>
  );
}

export function CrownGlyph({ className = '', size = 18 }) {
  return (
    <svg {...baseProps} width={size} height={size} className={className}>
      <path d="M3 18h18l-1.5-10-4.5 4-3-6-3 6-4.5-4z" />
    </svg>
  );
}

export function PlayGlyph({ className = '', size = 18 }) {
  return (
    <svg {...baseProps} width={size} height={size} className={className}>
      <path d="M7 5l12 7-12 7z" />
    </svg>
  );
}

export function PauseGlyph({ className = '', size = 18 }) {
  return (
    <svg {...baseProps} width={size} height={size} className={className}>
      <path d="M7 5h3v14H7zM14 5h3v14h-3z" />
    </svg>
  );
}

export function SoundOnGlyph({ className = '', size = 18 }) {
  return (
    <svg {...baseProps} width={size} height={size} className={className}>
      <path d="M4 9h4l5-4v14l-5-4H4zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />
    </svg>
  );
}

export function SoundOffGlyph({ className = '', size = 18 }) {
  return (
    <svg {...baseProps} width={size} height={size} className={className}>
      <path d="M4 9h4l5-4v14l-5-4H4zM16 9l5 6M21 9l-5 6" />
    </svg>
  );
}

export function ClockGlyph({ className = '', size = 18 }) {
  return (
    <svg {...baseProps} width={size} height={size} className={className}>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

export function SignalGlyph({ className = '', size = 18 }) {
  return (
    <svg {...baseProps} width={size} height={size} className={className}>
      <path d="M4 19v-3M9 19v-6M14 19v-9M19 19V7" />
    </svg>
  );
}

export function ShieldGlyph({ className = '', size = 18 }) {
  return (
    <svg {...baseProps} width={size} height={size} className={className}>
      <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4" />
    </svg>
  );
}

export function AlertGlyph({ className = '', size = 18 }) {
  return (
    <svg {...baseProps} width={size} height={size} className={className}>
      <path d="M12 3L2 20h20zM12 10v4M12 17h.01" />
    </svg>
  );
}

export function TrackGlyph({ className = '', size = 18 }) {
  return (
    <svg {...baseProps} width={size} height={size} className={className}>
      <path d="M4 17h10a4 4 0 0 0 0-8H9a3 3 0 0 1 0-6h11" />
      <circle cx="4" cy="17" r="1.5" />
    </svg>
  );
}

export function GaugeGlyph({ className = '', size = 18 }) {
  return (
    <svg {...baseProps} width={size} height={size} className={className}>
      <path d="M4 16a8 8 0 1 1 16 0M12 14l4-4M4 16h16" />
    </svg>
  );
}

export function CloseGlyph({ className = '', size = 18 }) {
  return (
    <svg {...baseProps} width={size} height={size} className={className}>
      <path d="M5 5l14 14M19 5L5 19" />
    </svg>
  );
}

export function CheckGlyph({ className = '', size = 18 }) {
  return (
    <svg {...baseProps} width={size} height={size} className={className}>
      <path d="M4 12l5 5 11-11" />
    </svg>
  );
}

export function SearchGlyph({ className = '', size = 18 }) {
  return (
    <svg {...baseProps} width={size} height={size} className={className}>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.5 15.5L20 20" />
    </svg>
  );
}

export function SlidersGlyph({ className = '', size = 18 }) {
  return (
    <svg {...baseProps} width={size} height={size} className={className}>
      <path d="M4 7h16M4 12h16M4 17h16M9 5v4M15 10v4M11 15v4" />
    </svg>
  );
}
