import { useId } from 'react'
import type { PointerEvent, ReactNode } from 'react'
import { categoryStyle } from '../lib/categories'
import { DONUT_SIZE, donutArcs } from '../lib/donut'
import { useMouseMoved } from '../lib/pointer'

const ICON_SIZE = 30
const MIN_SHARE_FOR_ICON = 0.045

interface Props {
  items: { category: string; amount: number }[]
  active?: string
  onHover?: (category: string | undefined) => void
  onSelect?: (category: string) => void
  children?: ReactNode
}

/** Кольцо трат. Для клавиатуры и скринридера те же данные есть в списке рядом, поэтому само кольцо скрыто. */
export function Donut({ items, active, onHover, onSelect, children }: Props) {
  const maskId = useId()
  const arcs = donutArcs(items.map((item) => item.amount))
  const middle = DONUT_SIZE / 2
  const mouseMoved = useMouseMoved()
  const hover = (event: PointerEvent, category: string) => { if (mouseMoved(event)) onHover?.(category) }

  return (
    <div className="donut">
      <svg viewBox={`0 0 ${DONUT_SIZE} ${DONUT_SIZE}`} aria-hidden="true" onPointerLeave={() => onHover?.(undefined)}>
        <mask id={maskId}>
          <circle className="donut-sweep" cx={middle} cy={middle} r={150} pathLength={1} transform={`rotate(-90 ${middle} ${middle})`} />
        </mask>
        <g mask={`url(#${maskId})`}>
          {arcs.map((arc, index) => {
            const { category } = items[index]
            const { color, on, Icon } = categoryStyle(category)
            const state = active === undefined ? '' : active === category ? 'active' : 'dim'
            return (
              <g
                key={category}
                className={`donut-part ${state} ${onSelect ? 'clickable' : ''}`}
                onPointerEnter={(event) => hover(event, category)}
                onPointerMove={(event) => hover(event, category)}
                onClick={() => onSelect?.(category)}
              >
                <path d={arc.path} fill={color} stroke={color} strokeWidth={arc.corner * 2} strokeLinejoin="round" />
                {arc.share >= MIN_SHARE_FOR_ICON && (
                  <Icon x={arc.x - ICON_SIZE / 2} y={arc.y - ICON_SIZE / 2} width={ICON_SIZE} height={ICON_SIZE} color={on} strokeWidth={2} />
                )}
              </g>
            )
          })}
        </g>
      </svg>
      <div className="donut-center">{children}</div>
    </div>
  )
}
