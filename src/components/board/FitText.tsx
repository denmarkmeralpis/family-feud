import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';

interface FitTextProps {
  text: string;
  /** Largest font size in stage px. */
  max: number;
  min?: number;
  /** Lines allowed before shrinking. */
  lines?: number;
  lineHeight?: number;
  align?: 'start' | 'center' | 'end';
  className?: string;
}

/**
 * Shrinks text until it fits its box. Measures layout px, which ignore the
 * stage's scale transform, so the result is identical at every board size.
 */
export function FitText({
  text,
  max,
  min = Math.round(max * 0.4),
  lines = 1,
  lineHeight = 1.12,
  align = 'start',
  className = '',
}: FitTextProps) {
  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLSpanElement>(null);

  const fit = useCallback(() => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return;
    const avail = outer.clientWidth;
    if (avail <= 0) return;
    inner.style.lineHeight = String(lineHeight);

    if (lines === 1) {
      inner.style.fontSize = `${max}px`;
      const natural = inner.offsetWidth;
      if (natural <= avail) return;
      let size = Math.max(min, Math.floor((max * avail) / natural));
      inner.style.fontSize = `${size}px`;
      while (inner.offsetWidth > avail && size > min) {
        size -= 1;
        inner.style.fontSize = `${size}px`;
      }
      return;
    }

    const fits = (size: number) => {
      inner.style.fontSize = `${size}px`;
      const rows = Math.round(inner.offsetHeight / (size * lineHeight));
      return rows <= lines && inner.scrollWidth <= avail + 1 && inner.offsetHeight <= outer.clientHeight + 1;
    };
    if (fits(max)) return;
    let lo = min;
    let hi = max;
    for (let i = 0; i < 8 && hi - lo > 0.5; i++) {
      const mid = (lo + hi) / 2;
      if (fits(mid)) lo = mid;
      else hi = mid;
    }
    inner.style.fontSize = `${Math.floor(lo)}px`;
  }, [max, min, lines, lineHeight]);

  useLayoutEffect(() => {
    fit();
  }, [fit, text]);

  useEffect(() => {
    const outer = outerRef.current;
    let alive = true;
    const refit = () => {
      if (alive) fit();
    };
    void document.fonts?.ready.then(refit);
    document.fonts?.addEventListener('loadingdone', refit);
    const ro = outer ? new ResizeObserver(refit) : null;
    if (outer) ro?.observe(outer);
    return () => {
      alive = false;
      document.fonts?.removeEventListener('loadingdone', refit);
      ro?.disconnect();
    };
  }, [fit]);

  return (
    <div
      ref={outerRef}
      className={`board-fit board-fit--${lines === 1 ? 'line' : 'multi'} board-fit--${align} ${className}`}
    >
      <span ref={innerRef} className="board-fit__text">
        {text}
      </span>
    </div>
  );
}
