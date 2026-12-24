import type { CSSProperties } from 'react';
import './setup.css';

/** CSS-only show logo: gold beveled oval with "FAMILY / FEUD". `width` in px. */
export function HeroLogo({ width = 300, className = '' }: { width?: number; className?: string }) {
  return (
    <div
      className={`setup-logo ${className}`}
      style={{ '--logo-w': `${width}px` } as CSSProperties}
      role="img"
      aria-label="Family Feud"
    >
      <div className="setup-logo__rim">
        <div className="setup-logo__face">
          <span className="setup-logo__word setup-logo__word--top" aria-hidden="true">
            FAMILY
          </span>
          <span className="setup-logo__word setup-logo__word--bottom" aria-hidden="true">
            FEUD
          </span>
        </div>
      </div>
    </div>
  );
}
