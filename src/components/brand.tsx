/** A bell pull: a rail, a cord and a tassel. */
export function BellpullMark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="#9e4421" />
      <path d="M8 7.5h16" stroke="#f6efe4" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M16 7.5v9" stroke="#f6efe4" strokeWidth="2" strokeLinecap="round" />
      <circle cx="16" cy="18.2" r="2.3" fill="#f6efe4" />
      <path d="M13 20.2h6l1.3 5.3h-8.6z" fill="#f6efe4" />
      <path d="M14.4 21.5v3.2M16 21.5v3.2M17.6 21.5v3.2" stroke="#9e4421" strokeWidth="0.9" />
    </svg>
  )
}

export function Wordmark() {
  return (
    <span className="flex items-center gap-2.5">
      <BellpullMark />
      <span className="font-display text-xl font-bold tracking-tight">Bellpull</span>
    </span>
  )
}
