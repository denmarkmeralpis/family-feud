import { useEffect, useState, type ReactNode } from 'react';

interface ConfirmButtonProps {
  className?: string;
  disabled?: boolean;
  /** Shown while armed; a second click within a few seconds runs onConfirm. */
  confirmLabel: ReactNode;
  onConfirm(): void;
  title?: string;
  children: ReactNode;
}

/** Two-step button: the first click arms it, the second confirms. Esc or a timeout disarms. */
export function ConfirmButton({ className = '', disabled, confirmLabel, onConfirm, title, children }: ConfirmButtonProps) {
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) return;
    const timeout = setTimeout(() => setArmed(false), 4000);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setArmed(false);
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(timeout);
      window.removeEventListener('keydown', onKey);
    };
  }, [armed]);

  const isArmed = armed && !disabled;
  return (
    <button
      type="button"
      className={`${className}${isArmed ? ' host-armed' : ''}`}
      disabled={disabled}
      title={title}
      onClick={() => {
        if (isArmed) {
          setArmed(false);
          onConfirm();
        } else {
          setArmed(true);
        }
      }}
      onBlur={() => setArmed(false)}
    >
      {isArmed ? confirmLabel : children}
    </button>
  );
}
