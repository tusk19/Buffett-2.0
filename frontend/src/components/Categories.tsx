import { useState } from 'react'
import type { PointerEvent } from 'react'
import { ArrowDown } from 'lucide-react'
import type { CategoryBreakdown } from '../apiclient/data-contracts'
import { categoryStyle } from '../lib/categories'
import { formatRoundMoney, formatShare } from '../lib/format'
import { useMouseMoved } from '../lib/pointer'
import { CategoryIcon } from './CategoryIcon'
import { Donut } from './Donut'

interface Props {
  categories: CategoryBreakdown[]
  total: number
  perDay: number
  selected?: string
  onSelect: (category: string | undefined) => void
}

/** На компьютере стоит в заголовке, на телефоне под выбранной строкой: заголовок там уже за краем экрана. */
function OperationsLink() {
  return <a className="button soft operations-link" href="#transactions-title">Показать операции<ArrowDown size={18} aria-hidden="true" /></a>
}

export function Categories({ categories, total, perDay, selected, onSelect }: Props) {
  const [hovered, setHovered] = useState<string>()
  const mouseMoved = useMouseMoved()
  const hover = (event: PointerEvent, category: string) => { if (mouseMoved(event)) setHovered(category) }
  const sorted = [...categories].sort((a, b) => b.amount - a.amount)
  const shown = sorted.find((item) => item.category === (hovered ?? selected))
  const toggle = (category: string) => onSelect(category === selected ? undefined : category)

  if (sorted.length === 0) {
    return (
      <section className="panel spending" aria-labelledby="categories-title">
        <h2 id="categories-title">На что ушли деньги</h2>
        <p className="empty-text">Расходов за период нет.</p>
      </section>
    )
  }

  return (
    <section className="panel spending" aria-labelledby="categories-title">
      <div className="panel-head">
        <h2 id="categories-title">На что ушли деньги</h2>
        {selected && <OperationsLink />}
      </div>
      <div className={`spending-body ${sorted.length > 8 ? 'long' : ''}`}>
        <Donut items={sorted} active={shown?.category} onHover={setHovered} onSelect={toggle}>
          <span className="donut-label">{shown ? shown.category : 'Всего за период'}</span>
          <strong>{formatRoundMoney(shown ? shown.amount : total)}</strong>
          <span className="donut-note">
            {shown ? `${formatShare(shown.percentage)} расходов` : `${formatRoundMoney(perDay)} в день`}
          </span>
        </Donut>

        <ul className={`category-list ${selected ? 'filtered' : ''}`} aria-label="Расходы по категориям">
          {sorted.map((item) => (
            <li key={item.category}>
              <button
                type="button"
                className="category-row"
                aria-pressed={item.category === selected}
                onClick={() => toggle(item.category)}
                onPointerEnter={(event) => hover(event, item.category)}
                onPointerMove={(event) => hover(event, item.category)}
                onPointerLeave={() => setHovered(undefined)}
              >
                <CategoryIcon category={item.category} />
                <span className="category-name">{item.category}</span>
                <span className="category-amount num">{formatRoundMoney(item.amount)}</span>
                <span className="category-bar"><i style={{ width: `${(item.amount / sorted[0].amount) * 100}%`, background: categoryStyle(item.category).color }} /></span>
                <span className="category-share num">{formatShare(item.percentage)}</span>
              </button>
              {item.category === selected && <OperationsLink />}
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
