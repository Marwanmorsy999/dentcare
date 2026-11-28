/** Professional DentCare mark — monogram tooth with care cross */
export function BrandMark({ size = 20 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M12 3.2c-1.6 0-2.9.7-3.7 1.8-.5.7-.8 1.6-.9 2.6-.1 1.2.1 2.5.4 3.7.3 1.2.7 2.3 1 3.3.2.7.4 1.4.5 2.1.1.8.2 1.6.6 2.2.5.7 1.3 1.1 2.1 1.1s1.6-.4 2.1-1.1c.4-.6.5-1.4.6-2.2.1-.7.3-1.4.5-2.1.3-1 .7-2.1 1-3.3.3-1.2.5-2.5.4-3.7-.1-1-.4-1.9-.9-2.6C14.9 3.9 13.6 3.2 12 3.2Z"
        fill="currentColor"
        opacity="0.95"
      />
      <path
        d="M9.2 9.6h5.6M12 7.2v4.8"
        stroke="#fff"
        strokeWidth="1.6"
        strokeLinecap="round"
        opacity="0.9"
      />
    </svg>
  )
}

export function BrandLockup({
  showTagline = false,
  className = "dc-brand",
}: {
  showTagline?: boolean
  className?: string
}) {
  return (
    <span className={className}>
      <span className="dc-brand-mark" aria-hidden="true">
        <BrandMark size={18} />
      </span>
      {showTagline ? (
        <span className="dc-brand-word">
          <strong>DentCare</strong>
          <small>Practice workspace</small>
        </span>
      ) : (
        <span>DentCare</span>
      )}
    </span>
  )
}
