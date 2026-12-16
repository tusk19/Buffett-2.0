export interface Arc {
  path: string
  /** Радиус скругления углов: фигура обводится линией толщиной corner × 2. */
  corner: number
  /** Середина сегмента, для значка. */
  x: number
  y: number
  share: number
}

export const DONUT_SIZE = 400
const CENTER = DONUT_SIZE / 2
const OUTER = 194
const INNER = 124
const GAP = 5
const MAX_CORNER = 9
const MIN_ANGLE = (5 * Math.PI) / 180

function point(radius: number, angle: number): [number, number] {
  return [CENTER + radius * Math.sin(angle), CENTER - radius * Math.cos(angle)]
}

const round = (value: number) => Math.round(value * 100) / 100

/** Совсем мелкие доли рисуются не тоньше 5°, иначе их не видно и в них не попасть. */
function visibleAngles(values: number[]): number[] {
  const total = values.reduce((sum, value) => sum + value, 0)
  if (total <= 0) return values.map(() => 0)
  const angles = values.map((value) => (value / total) * Math.PI * 2)
  const small = angles.filter((angle) => angle < MIN_ANGLE).length
  const largeSum = angles.reduce((sum, angle) => sum + (angle < MIN_ANGLE ? 0 : angle), 0)
  const scale = largeSum > 0 ? (Math.PI * 2 - small * MIN_ANGLE) / largeSum : 1
  return angles.map((angle) => (angle < MIN_ANGLE ? MIN_ANGLE : angle * scale))
}

export function donutArcs(values: number[]): Arc[] {
  const total = values.reduce((sum, value) => sum + value, 0)
  const middle = (OUTER + INNER) / 2

  if (values.length === 1) {
    const ring = (radius: number, sweep: 0 | 1) =>
      `M${CENTER} ${CENTER - radius}A${radius} ${radius} 0 1 ${sweep} ${CENTER} ${CENTER + radius}A${radius} ${radius} 0 1 ${sweep} ${CENTER} ${CENTER - radius}Z`
    return [{ path: ring(OUTER, 1) + ring(INNER, 0), corner: 0, x: CENTER, y: CENTER - middle, share: 1 }]
  }

  let start = 0
  return visibleAngles(values).map((angle, index) => {
    const from = start
    const to = start + angle
    start = to

    const corner = Math.min(MAX_CORNER, Math.max(0.5, (angle * INNER * 0.9 - GAP) / 2))
    const outer = OUTER - corner
    const inner = INNER + corner
    const inset = GAP / 2 + corner
    const outerPad = Math.asin(Math.min(1, inset / outer))
    const innerPad = Math.min(Math.asin(Math.min(1, inset / inner)), angle / 2 - 0.001)
    const large = angle - outerPad * 2 > Math.PI ? 1 : 0

    const [x1, y1] = point(outer, from + outerPad).map(round)
    const [x2, y2] = point(outer, to - outerPad).map(round)
    const [x3, y3] = point(inner, to - innerPad).map(round)
    const [x4, y4] = point(inner, from + innerPad).map(round)
    const [x, y] = point(middle, (from + to) / 2).map(round)

    return {
      path: `M${x1} ${y1}A${outer} ${outer} 0 ${large} 1 ${x2} ${y2}L${x3} ${y3}A${inner} ${inner} 0 ${large} 0 ${x4} ${y4}Z`,
      corner,
      x,
      y,
      share: values[index] / total,
    }
  })
}
