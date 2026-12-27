import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RiskMatrix, type RiskMatrixItem } from './RiskMatrix'

vi.mock('../../utils/announce', () => ({ announce: vi.fn() }))
import { announce } from '../../utils/announce'

const announceMock = vi.mocked(announce)

const items: readonly RiskMatrixItem[] = [
  { id: 'a', label: 'Vendor concentration', likelihood: 4, impact: 5 },
  { id: 'b', label: 'Legacy access', likelihood: 2, impact: 4, tone: 'b' },
  { id: 'c', label: 'Reporting lag', likelihood: 5, impact: 1, tone: 'c' },
]

function marks(container: HTMLElement): SVGGElement[] {
  return Array.from(
    container.querySelectorAll<SVGGElement>('.folio-risk-mark'),
  )
}

function expectFiniteMarkup(container: HTMLElement): void {
  expect(container.innerHTML).not.toMatch(/NaN|Infinity/)
  expect(container.textContent ?? '').not.toMatch(/NaN|Infinity/)
}

describe('RiskMatrix', () => {
  beforeEach(() => announceMock.mockClear())

  it('plots items on the likelihood/impact grid with accessible names', () => {
    const { container } = render(
      <RiskMatrix
        items={items}
        title="Audit risk matrix"
        likelihoodLabel="Likelihood"
        impactLabel="Impact"
      />,
    )
    const svg = screen.getByRole('group', { name: 'Audit risk matrix' })
    expect(svg).toHaveClass('folio-risk')
    const rendered = marks(container)
    expect(rendered).toHaveLength(3)
    expect(rendered[0]).toHaveClass('folio-series-a')
    expect(rendered[1]).toHaveClass('folio-series-b')
    expect(rendered[0]).toHaveAttribute('role', 'img')
    expect(rendered[0]).toHaveAttribute(
      'aria-label',
      'Vendor concentration: likelihood 4, impact 5',
    )
    expect(rendered[0]).toHaveAttribute('tabindex', '0')
    expect(rendered[1]).toHaveAttribute('tabindex', '-1')
    expect(screen.getByText('Likelihood')).toBeInTheDocument()
    expect(screen.getByText('Impact')).toBeInTheDocument()
    const first = rendered[0].querySelector('circle')
    const second = rendered[1].querySelector('circle')
    expect(Number(first?.getAttribute('cx'))).toBeGreaterThan(
      Number(second?.getAttribute('cx')),
    )
    expect(Number(first?.getAttribute('cy'))).toBeLessThan(
      Number(second?.getAttribute('cy')),
    )
    expect(container.innerHTML).not.toMatch(/NaN|Infinity/)
  })

  it('clamps out-of-range values and navigates by arrow keys', () => {
    const { container } = render(
      <RiskMatrix
        items={[
          { id: 'a', label: 'Low', likelihood: 1, impact: 1 },
          { id: 'b', label: 'High', likelihood: 99, impact: 99 },
        ]}
        max={5}
      />,
    )
    const rendered = marks(container)
    const high = rendered[1].querySelector('circle')
    expect(Number(high?.getAttribute('cx'))).toBeLessThanOrEqual(480)
    expect(Number(high?.getAttribute('cy'))).toBeGreaterThan(0)
    expect(rendered[1]).toHaveAttribute(
      'aria-label',
      'High: likelihood 5, impact 5',
    )

    rendered[0].focus()
    fireEvent.keyDown(rendered[0], { key: 'ArrowRight' })
    expect(rendered[1]).toHaveAttribute('tabindex', '0')
    expect(document.activeElement).toBe(rendered[1])
    fireEvent.keyDown(rendered[1], { key: 'Enter' })
    expect(announceMock).toHaveBeenCalledWith(
      'High: likelihood 5, impact 5',
    )
    fireEvent.keyDown(rendered[1], { key: 'Home' })
    expect(rendered[0]).toHaveAttribute('tabindex', '0')
  })

  it('offsets marks that share the same likelihood and impact', () => {
    const { container } = render(
      <RiskMatrix
        items={[
          { id: 'a', label: 'First', likelihood: 3, impact: 3 },
          { id: 'b', label: 'Second', likelihood: 3, impact: 3 },
          { id: 'c', label: 'Third', likelihood: 3, impact: 3 },
        ]}
      />,
    )
    const circles = marks(container).map((mark) =>
      mark.querySelector('circle'),
    )
    const centers = circles.map((circle) => ({
      x: Number(circle?.getAttribute('cx')),
      y: Number(circle?.getAttribute('cy')),
    }))
    expect(new Set(centers.map((center) => `${center.x}:${center.y}`)).size).toBe(3)
    expectFiniteMarkup(container)
  })

  it('moves focus in every arrow direction and with End', () => {
    const { container } = render(
      <RiskMatrix
        items={[
          { id: 'center', label: 'Center', likelihood: 2, impact: 2 },
          { id: 'right', label: 'Right', likelihood: 4, impact: 2 },
          { id: 'up', label: 'Up', likelihood: 2, impact: 4 },
          { id: 'down', label: 'Down', likelihood: 2, impact: 1 },
          { id: 'left', label: 'Left', likelihood: 1, impact: 2 },
        ]}
      />,
    )
    const rendered = marks(container)
    const press = (key: string) => {
      fireEvent.keyDown(document.activeElement as Element, { key })
    }
    rendered[0].focus()
    press('ArrowRight')
    expect(rendered[1]).toHaveAttribute('tabindex', '0')
    expect(document.activeElement).toBe(rendered[1])
    press('Home')
    press('ArrowLeft')
    expect(rendered[4]).toHaveAttribute('tabindex', '0')
    press('Home')
    press('ArrowUp')
    expect(rendered[2]).toHaveAttribute('tabindex', '0')
    press('Home')
    press('ArrowDown')
    expect(rendered[3]).toHaveAttribute('tabindex', '0')
    press('End')
    expect(rendered[4]).toHaveAttribute('tabindex', '0')
    expect(document.activeElement).toBe(rendered[4])
  })

  it('shows an empty state and filters invalid items', () => {
    const { container, rerender } = render(<RiskMatrix items={[]} />)
    expect(screen.getByText('No data')).toBeInTheDocument()
    expect(container.querySelector('svg')).toBeNull()

    rerender(
      <RiskMatrix
        items={[
          {
            id: 'bad',
            label: 'Invalid',
            likelihood: Number.NaN,
            impact: 2,
          },
        ]}
      />,
    )
    expect(screen.getByText('No data')).toBeInTheDocument()
  })
})
