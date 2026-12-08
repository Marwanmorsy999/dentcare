export type TrendSeries = { label: string; values: number[]; color: string }

/** A small line chart for readings over time: axis range, first and last dates,
 *  and the latest value of each series. Values are oldest first. */
export function TrendChart({
  title,
  unit = "",
  series,
  dates,
  band,
}: {
  title: string
  unit?: string
  series: TrendSeries[]
  /** One label per reading, oldest first */
  dates: string[]
  /** Optional normal range to shade, e.g. { low: 60, high: 90 } */
  band?: { low: number; high: number }
}) {
  const all = series.flatMap((s) => s.values)
  if (all.length < 2 || dates.length < 2) return null
  let min = Math.min(...all, band?.low ?? Infinity)
  let max = Math.max(...all, band?.high ?? -Infinity)
  if (min === max) {
    min -= 1
    max += 1
  }
  const pad = (max - min) * 0.1
  min -= pad
  max += pad
  const W = 320
  const H = 120
  const L = 34
  const R = 8
  const T = 8
  const B = 22
  const x = (i: number, n: number) => L + (n <= 1 ? 0 : (i / (n - 1)) * (W - L - R))
  const y = (v: number) => T + (1 - (v - min) / (max - min)) * (H - T - B)
  const round = (v: number) => (Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10)
  const summary = series.map((s) => `${s.label} ${s.values[s.values.length - 1]}${unit}`).join(", ")

  return (
    <figure className="trend">
      <figcaption>
        <strong>{title}</strong>
        <span>
          {series.map((s) => (
            <i key={s.label} style={{ color: s.color }}>
              ● {s.label} {s.values[s.values.length - 1]}
              {unit}
            </i>
          ))}
        </span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}: ${summary}, ${dates.length} readings from ${dates[0]} to ${dates[dates.length - 1]}`}>
        {band && (
          <rect x={L} width={W - L - R} y={y(band.high)} height={Math.max(0, y(band.low) - y(band.high))} fill="currentColor" opacity="0.07" />
        )}
        {[min + pad, (min + max) / 2, max - pad].map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="currentColor" opacity="0.12" />
            <text x={L - 4} y={y(v) + 3} textAnchor="end" fontSize="9" fill="currentColor" opacity="0.7">
              {round(v)}
            </text>
          </g>
        ))}
        {series.map((s) => (
          <g key={s.label} style={{ color: s.color }}>
            <polyline
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={s.values.map((v, i) => `${x(i, s.values.length)},${y(v)}`).join(" ")}
            />
            {s.values.map((v, i) => (
              <circle key={i} cx={x(i, s.values.length)} cy={y(v)} r={i === s.values.length - 1 ? 3.5 : 2.2} fill="currentColor" />
            ))}
          </g>
        ))}
        <text x={L} y={H - 6} fontSize="9" fill="currentColor" opacity="0.7">
          {dates[0]}
        </text>
        <text x={W - R} y={H - 6} fontSize="9" textAnchor="end" fill="currentColor" opacity="0.7">
          {dates[dates.length - 1]}
        </text>
      </svg>
    </figure>
  )
}
