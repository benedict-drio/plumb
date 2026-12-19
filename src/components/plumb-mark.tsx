// Plumb's mark: a line that reaches the ground because a bob hangs on it (D-007).
export function PlumbMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 14 28" aria-hidden="true" className={className}>
      <line x1="7" y1="0" x2="7" y2="15" stroke="currentColor" strokeWidth="1.5" />
      <path d="M7 28 1 18.5 3 14.5h8l2 4Z" fill="var(--color-traced)" />
    </svg>
  );
}
