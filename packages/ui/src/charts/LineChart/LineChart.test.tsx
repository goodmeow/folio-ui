import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LineChart, type LineChartSeries } from './LineChart'

vi.mock('../../utils/announce', () => ({ announce: vi.fn() }))
import { announce } from '../../utils/announce'

const announceMock = vi.mocked(announce)

const labels = ['2022', '2023', '2024', '2025']
const series: readonly LineChartSeries[] = [
  {
    id: 'print',
    label: 'Print',
    values: [60, 58, 54, 50],
  },
  {
    id: 'digital',
    label: 'Digital',
    values: [20, 28, null, 44],
    tone: 'b',
  },
]

function points(container: HTMLElement): SVGCircleElement[] {
  return Array.from(
    container.querySelectorAll<SVGCircleElement>('.folio-line-point'),
  )
}

function expectFiniteMarkup(container: HTMLElement): void {
  expect(container.innerHTML).not.toMatch(/NaN|Infinity/)
  expect(container.textContent ?? '').not.toMatch(/NaN|Infinity/)
}

describe('LineChart', () => {
  beforeEach(() => announceMock.mockClear())

  it('renders multi-series paths, points, legend, and accessible names', () => {
    const { container } = render(
      <LineChart
        labels={labels}
        series={series}
        title="Revenue mix"
        format={(value) => `${value}%`}
      />,
    )
    const svg = screen.getByRole('group', { name: 'Revenue mix' })
    expect(svg).toHaveClass('folio-line')

    const paths = container.querySelectorAll<SVGPathElement>('.folio-line-series')
    expect(paths).toHaveLength(2)
    expect(paths[0]).toHaveClass('folio-series-a')
    expect(paths[1]).toHaveClass('folio-series-b')
    expect(paths[0].getAttribute('d')).toMatch(/^M/)
    expect(paths[1].getAttribute('d')).toMatch(/M.*M/) // null value breaks the path
    expect(paths[0].getAttribute('d')).not.toContain('NaN')

    const rendered = points(container)
    expect(rendered).toHaveLength(7)
    expect(rendered[0]).toHaveAttribute('role', 'img')
    expect(rendered[0]).toHaveAttribute('aria-label', 'Print, 2022: 60%')
    expect(rendered[0]).toHaveAttribute('tabindex', '0')
    expect(rendered[1]).toHaveAttribute('tabindex', '-1')
    expect(screen.getByText('Print')).toHaveClass('folio-legend-chip')
    expect(screen.getByText('Digital')).toHaveClass('folio-series-b')
    expectFiniteMarkup(container)
  })

  it('supports keyboard navigation across points and announces values', () => {
    const { container } = render(<LineChart labels={labels} series={series} />)
    const rendered = points(container)
    rendered[0].focus()
    fireEvent.keyDown(rendered[0], { key: 'ArrowRight' })
    expect(rendered[1]).toHaveAttribute('tabindex', '0')
    expect(document.activeElement).toBe(rendered[1])
    fireEvent.keyDown(rendered[1], { key: 'Enter' })
    expect(announceMock).toHaveBeenCalledWith('Print, 2023: 58')
    fireEvent.keyDown(rendered[1], { key: 'End' })
    expect(rendered[rendered.length - 1]).toHaveAttribute('tabindex', '0')
    expectFiniteMarkup(container)
  })

  it('pads flat series so y-axis ticks show a real range', () => {
    const { container } = render(
      <LineChart
        labels={['A', 'B']}
        series={[{ id: 'flat', label: 'Flat', values: [50, 50] }]}
      />,
    )
    const yTicks = Array.from(container.querySelectorAll('.folio-line-tick'))
      .filter((tick) => tick.getAttribute('x') === '38')
      .map((tick) => Number(tick.textContent))
    expect(yTicks).toEqual([55, 50, 45])
    expect(new Set(yTicks).size).toBe(3)
    expectFiniteMarkup(container)
  })

  it('handles extreme values and samples dense x-axis labels', () => {
    const denseLabels = Array.from({ length: 10 }, (_, index) => `P${index}`)
    const { container, rerender } = render(
      <LineChart
        labels={denseLabels}
        series={[
          {
            id: 'extreme',
            label: 'Extreme',
            values: denseLabels.map((_, index) =>
              index % 2 === 0 ? Number.MAX_VALUE : -Number.MAX_VALUE,
            ),
          },
        ]}
      />,
    )
    expectFiniteMarkup(container)
    const xLabels = Array.from(
      container.querySelectorAll('.folio-line-tick'),
    ).filter((tick) => tick.getAttribute('x') !== '38')
    expect(xLabels).toHaveLength(4)

    rerender(
      <LineChart
        labels={['A', 'B']}
        series={[
          { id: 'flat', label: 'Flat', values: [Number.MAX_VALUE, Number.MAX_VALUE] },
        ]}
      />,
    )
    expectFiniteMarkup(container)
  })

  it('shows an empty state, keeps the title, and handles all-null series', () => {
    const { container, rerender } = render(
      <LineChart labels={labels} series={[]} title="Empty trend" />,
    )
    expect(screen.getByRole('group', { name: 'Empty trend' })).toBeInTheDocument()
    expect(screen.getByText('No data')).toBeInTheDocument()
    expect(container.querySelector('svg')).toBeNull()

    rerender(
      <LineChart
        labels={labels}
        series={[{ id: 'x', label: 'Missing', values: [null, null, null, null] }]}
      />,
    )
    expect(screen.getByText('No data')).toBeInTheDocument()
    expectFiniteMarkup(container)
  })
})
