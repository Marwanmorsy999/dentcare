/**
 * DentCare emblem: a deep-teal disc, a fine champagne ring and an outlined
 * ivory tooth. The same artwork lives in /public/favicon.svg.
 */
const TOOTH =
  "M24 14.8c-1.6-1.3-3.7-2-5.8-2-3.5 0-5.7 2.9-5.7 6.5 0 3 1.2 5 2 7.3.9 2.4 1.1 5 1.9 7.2.4 1.3 1.4 2 2.4 2 1.5 0 2.2-1.2 2.6-3l.7-3.4c.3-1.4 1-2 1.9-2s1.6.6 1.9 2l.7 3.4c.4 1.8 1.1 3 2.6 3 1 0 2-.7 2.4-2 .8-2.2 1-4.8 1.9-7.2.8-2.3 2-4.3 2-7.3 0-3.6-2.2-6.5-5.7-6.5-2.1 0-4.2.7-5.8 2Z"

export function BrandMark({ size = 32 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      focusable="false"
      style={{ flexShrink: 0, display: "block" }}
    >
      <circle cx="24" cy="24" r="24" fill="#0c2f32" />
      <circle cx="24" cy="24" r="21.6" stroke="#c9a96a" strokeOpacity=".7" strokeWidth=".9" />
      <path d={TOOTH} stroke="#f6f1e7" strokeWidth="1.7" strokeLinejoin="round" />
    </svg>
  )
}

/** Emblem + serif wordmark. `tone="light"` is for dark backgrounds. */
export function BrandLockup({
  size = 32,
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
      <span className="dc-wordmark" style={tone === "light" ? { color: "#f6f1e7" } : undefined}>
        DentCare
      </span>
    </span>
  )
}
