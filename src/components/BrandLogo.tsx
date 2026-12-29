/**
 * DentCare logo. The source image lives in /public/logo.jpg.
 */
export function BrandMark({ size = 32 }: { size?: number }) {
  return (
    <img
      src="/logo.jpg"
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      style={{ flexShrink: 0, display: "block", width: size, height: size, objectFit: "contain", borderRadius: 8 }}
      draggable={false}
    />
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
