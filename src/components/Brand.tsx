/** The Vazhi mark: a route from where you start to where you are going. */
export function BrandMark({ className = "size-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" className={className} aria-hidden="true">
      <rect width="28" height="28" rx="7" fill="#a8371f" />
      <path d="M9 19.5c0-6 10-4.5 10-10.5" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="9" cy="19.5" r="2.2" fill="#fff" />
      <circle cx="19" cy="8.6" r="2.3" fill="#a8371f" stroke="#fff" strokeWidth="1.9" />
    </svg>
  );
}

/** "Vazhi" with the Tamil word it comes from: வழி, the way. */
export function Wordmark() {
  return (
    <span className="flex items-baseline gap-2">
      <span className="font-display text-[23px] font-semibold leading-none tracking-[-0.015em] text-ink">Vazhi</span>
      <span lang="ta" className="text-[13px] leading-none text-ink-3">வழி</span>
    </span>
  );
}
