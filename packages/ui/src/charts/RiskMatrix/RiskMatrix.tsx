import { useRef, useState, type KeyboardEvent } from 'react'
import { announce } from '../../utils/announce'
import { cx } from '../../utils/cx'
import { clamp, SERIES_TONES, truncateLabel } from '../chart-math'

export type RiskMatrixTone = 'a' | 'b' | 'c'

export interface RiskMatrixItem {
  id: string
  label: string
  likelihood: number
  impact: number
  tone?: RiskMatrixTone
}

export interface RiskMatrixProps {
  items: readonly RiskMatrixItem[]
  title?: string
  likelihoodLabel?: string
  impactLabel?: string
  max?: number
}

const VIEW_WIDTH = 480
const VIEW_HEIGHT = 460
const PLOT_LEFT = 64
const PLOT_TOP = 24
const PLOT_SIZE = 360
const PLOT_RIGHT = PLOT_LEFT + PLOT_SIZE
const PLOT_BOTTOM = PLOT_TOP + PLOT_SIZE

export function RiskMatrix({
  items,
  title,
  likelihoodLabel = 'Likelihood',
  impactLabel = 'Impact',
  max = 5,
}: RiskMatrixProps) {
  const [rawActiveId, setRawActiveId] = useState<string | null>(null)
  const markRefs = useRef(new Map<string, SVGGElement>())
  const safeMax = Number.isFinite(max) && max > 0 ? max : 5
  const safeItems = items
    .filter(
      (item) =>
        Number.isFinite(item.likelihood) && Number.isFinite(item.impact),
    )
    .map((item, index) => ({
      ...item,
      tone: item.tone ?? SERIES_TONES[index % SERIES_TONES.length],
      likelihood: clamp(item.likelihood, 0, safeMax),
      impact: clamp(item.impact, 0, safeMax),
    }))

  if (safeItems.length === 0) {
    return (
      <div className="folio-risk-matrix">
        <p className="folio-chart-empty">No data</p>
      </div>
    )
  }

  const xFor = (likelihood: number) =>
    PLOT_LEFT + (likelihood / safeMax) * PLOT_SIZE
  const yFor = (impact: number) =>
    PLOT_BOTTOM - (impact / safeMax) * PLOT_SIZE
  const ticks =
    safeMax <= 10
      ? [
          ...Array.from(
            { length: Math.floor(safeMax) + 1 },
            (_, index) => index,
          ),
          ...(Number.isInteger(safeMax) ? [] : [safeMax]),
        ]
      : [0, safeMax / 4, safeMax / 2, (3 * safeMax) / 4, safeMax]
  const mid = safeMax / 2
  const activeId = safeItems.some((item) => item.id === rawActiveId)
    ? rawActiveId
    : (safeItems[0]?.id ?? null)
  const coordinateGroups = new Map<string, number[]>()
  safeItems.forEach((item, index) => {
    const key = `${item.likelihood}:${item.impact}`
    const group = coordinateGroups.get(key)
    if (group) group.push(index)
    else coordinateGroups.set(key, [index])
  })
  const markOffsets = safeItems.map(() => ({ dx: 0, dy: 0 }))
  for (const group of coordinateGroups.values()) {
    if (group.length < 2) continue
    const radius = group.length <= 6 ? 9 : 14
    group.forEach((itemIndex, position) => {
      const angle = (2 * Math.PI * position) / group.length - Math.PI / 2
      markOffsets[itemIndex] = {
        dx: Math.cos(angle) * radius,
        dy: Math.sin(angle) * radius,
      }
    })
  }

  const moveFrom = (item: (typeof safeItems)[number], key: string) => {
    let dx = 0
    let dy = 0
    if (key === 'ArrowLeft') dx = -1
    else if (key === 'ArrowRight') dx = 1
    else if (key === 'ArrowUp') dy = 1
    else if (key === 'ArrowDown') dy = -1
    else if (key === 'Home') {
      const first = safeItems[0]
      if (!first) return false
      setRawActiveId(first.id)
      markRefs.current.get(first.id)?.focus()
      return true
    } else if (key === 'End') {
      const last = safeItems[safeItems.length - 1]
      if (!last) return false
      setRawActiveId(last.id)
      markRefs.current.get(last.id)?.focus()
      return true
    } else return false

    let best: (typeof safeItems)[number] | null = null
    let bestDistance = Number.POSITIVE_INFINITY
    for (const candidate of safeItems) {
      if (candidate.id === item.id) continue
      const offsetX = candidate.likelihood - item.likelihood
      const offsetY = candidate.impact - item.impact
      if (dx === 1 && !(offsetX > 0)) continue
      if (dx === -1 && !(offsetX < 0)) continue
      if (dy === 1 && !(offsetY > 0)) continue
      if (dy === -1 && !(offsetY < 0)) continue
      const distance = Math.hypot(offsetX, offsetY)
      if (!Number.isFinite(distance) || distance >= bestDistance) continue
      bestDistance = distance
      best = candidate
    }
    if (!best) return true
    setRawActiveId(best.id)
    markRefs.current.get(best.id)?.focus()
    return true
  }

  const handleMarkKeyDown = (
    event: KeyboardEvent<SVGGElement>,
    item: (typeof safeItems)[number],
  ) => {
    const name = `${item.label}: likelihood ${item.likelihood}, impact ${item.impact}`
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      announce(name)
      return
    }
    if (moveFrom(item, event.key)) event.preventDefault()
  }

  return (
    <div className="folio-risk-matrix">
      <svg
        className="folio-risk"
        viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
        role="group"
        aria-label={title ?? 'Risk matrix'}
      >
        {ticks.map((tick) => {
          const x = xFor(tick)
          const y = yFor(tick)
          return (
            <g key={tick}>
              {tick > 0 ? (
                <>
                  <line
                    className="folio-risk-grid"
                    x1={x}
                    y1={PLOT_TOP}
                    x2={x}
                    y2={PLOT_BOTTOM}
                  />
                  <line
                    className="folio-risk-grid"
                    x1={PLOT_LEFT}
                    y1={y}
                    x2={PLOT_RIGHT}
                    y2={y}
                  />
                </>
              ) : null}
              <text
                className="folio-risk-tick"
                x={x}
                y={PLOT_BOTTOM + 20}
                textAnchor="middle"
              >
                {tick}
              </text>
              <text
                className="folio-risk-tick"
                x={PLOT_LEFT - 12}
                y={y + 4}
                textAnchor="end"
              >
                {tick}
              </text>
            </g>
          )
        })}
        <line
          className="folio-risk-divider"
          x1={xFor(mid)}
          y1={PLOT_TOP}
          x2={xFor(mid)}
          y2={PLOT_BOTTOM}
        />
        <line
          className="folio-risk-divider"
          x1={PLOT_LEFT}
          y1={yFor(mid)}
          x2={PLOT_RIGHT}
          y2={yFor(mid)}
        />
        <line
          className="folio-risk-axis"
          x1={PLOT_LEFT}
          y1={PLOT_BOTTOM}
          x2={PLOT_RIGHT}
          y2={PLOT_BOTTOM}
        />
        <line
          className="folio-risk-axis"
          x1={PLOT_LEFT}
          y1={PLOT_TOP}
          x2={PLOT_LEFT}
          y2={PLOT_BOTTOM}
        />
        <text
          className="folio-risk-axis-label"
          x={PLOT_LEFT + PLOT_SIZE / 2}
          y={VIEW_HEIGHT - 10}
          textAnchor="middle"
        >
          {likelihoodLabel}
        </text>
        <text
          className="folio-risk-axis-label"
          x={18}
          y={PLOT_TOP + PLOT_SIZE / 2}
          textAnchor="middle"
          transform={`rotate(-90 18 ${PLOT_TOP + PLOT_SIZE / 2})`}
        >
          {impactLabel}
        </text>
        {safeItems.map((item, index) => {
          const offset = markOffsets[index] ?? { dx: 0, dy: 0 }
          const x = xFor(item.likelihood) + offset.dx
          const y = yFor(item.impact) + offset.dy
          const name = `${item.label}: likelihood ${item.likelihood}, impact ${item.impact}`
          const active = item.id === activeId
          return (
            <g
              key={item.id}
              ref={(element) => {
                if (element) markRefs.current.set(item.id, element)
                else markRefs.current.delete(item.id)
              }}
              className={cx('folio-risk-mark', `folio-series-${item.tone}`)}
              data-risk-id={item.id}
              role="img"
              aria-label={name}
              tabIndex={active ? 0 : -1}
              onFocus={() => {
                setRawActiveId(item.id)
                announce(name)
              }}
              onKeyDown={(event) => handleMarkKeyDown(event, item)}
            >
              <title>{name}</title>
              <circle cx={x} cy={y} r={7} />
              <text
                className="folio-risk-label"
                x={x > PLOT_LEFT + PLOT_SIZE * 0.7 ? x - 11 : x + 11}
                y={y + 4}
                textAnchor={
                  x > PLOT_LEFT + PLOT_SIZE * 0.7 ? 'end' : 'start'
                }
              >
                {truncateLabel(item.label, 16)}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
