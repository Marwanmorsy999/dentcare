/**
 * DentCare mark: a flat tooth glyph on a solid accent tile.
 * One component is used everywhere (site, login, workspace sidebar) and the
 * same artwork lives in /public/favicon.svg.
 */
export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      focusable="false"
      style={{ flexShrink: 0, display: "block" }}
    >
      <rect width="32" height="32" rx="8" fill="var(--blue, #175cd3)" />
      <path
        fill="#fff"
        d="M16 9.6C14.9 8.6 13.4 8 11.9 8 9.5 8 8 10 8 12.5c0 2.1.8 3.5 1.4 5.1.6 1.7.8 3.4 1.3 5 .3 1 1 1.4 1.7 1.4 1 0 1.5-.8 1.8-2l.5-2.4c.2-1 .7-1.4 1.3-1.4s1.1.4 1.3 1.4l.5 2.4c.3 1.2.8 2 1.8 2 .7 0 1.4-.4 1.7-1.4.5-1.6.7-3.3 1.3-5 .6-1.6 1.4-3 1.4-5.1C24 10 22.5 8 20.1 8c-1.5 0-3 .6-4.1 1.6Z"
      />
    </svg>
  )
}

/** Mark + wordmark. `tone="light"` is for dark backgrounds (sidebar, login). */
export function BrandLockup({
  size = 28,
  tone = "dark",
  className = "dc-brand",
}: {
  size?: number
  tone?: "dark" | "light"
  className?: string
}) {
  return (
    <span className={className}>
      <BrandMark size={size} />
      <span
        className="dc-wordmark"
        style={tone === "light" ? { color: "#fff" } : undefined}
      >
        DentCare
      </span>
    </span>
  )
}
