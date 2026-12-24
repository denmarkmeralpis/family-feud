import { useEffect, useState, type ReactNode } from 'react';

/** Two-click destructive button: the first click arms it for a few seconds. */
export function ConfirmButton(props: {
  onConfirm(): void;
  children: ReactNode;
  confirmLabel: ReactNode;
  className?: string;
  title?: string;
}) {
  const { onConfirm, children, confirmLabel, className = '', title } = props;
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3500);
    return () => clearTimeout(t);
  }, [armed]);

  return (
    <button
      type="button"
      className={`ui-btn ui-btn--sm ${armed ? 'ui-btn--danger' : 'ui-btn--ghost'} ${className}`}
      title={armed ? 'Click again to confirm' : title}
      onClick={() => (armed ? onConfirm() : setArmed(true))}
      onBlur={() => setArmed(false)}
    >
      {armed ? confirmLabel : children}
    </button>
  );
}
