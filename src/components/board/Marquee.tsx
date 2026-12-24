import type { ReactNode } from 'react';

/** Gold frame with chasing light bulbs. Size it in multiples of 80px so the bulbs line up. */
export function Marquee({ className = '', children }: { className?: string; children: ReactNode }) {
  return (
    <div className={`board-marquee ${className}`}>
      <div className="board-marquee__bulbs board-marquee__bulbs--a" aria-hidden />
      <div className="board-marquee__bulbs board-marquee__bulbs--b" aria-hidden />
      <div className="board-marquee__inner">{children}</div>
    </div>
  );
}
