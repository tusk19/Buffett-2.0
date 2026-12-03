import type { CategoryBreakdown } from '../apiclient/data-contracts'
import { formatPercent, formatRoundMoney } from '../lib/format'

const SHADES = ['#141414', '#3d3d3a', '#5c5c57', '#7a7a74', '#96968f', '#b0b0a9', '#c6c6c0', '#d6d6d0', '#e2e2dd']

function shadeAt(index: number): string {
  return SHADES[Math.min(index, SHADES.length - 1)]
}

export function Categories({ categories }: { categories: CategoryBreakdown[] }) {
  const sorted = [...categories].sort((a, b) => b.amount - a.amount)

  return (
    <section className="section" aria-labelledby="categories-title">
      <div className="section-title">
        <h2 id="categories-title">На что</h2>
        <p>доля от всех расходов</p>
      </div>

      {sorted.length === 0 ? (
        <p className="empty-text">Расходов за период нет.</p>
      ) : (
        <>
          <div className="split" aria-hidden="true">
            {sorted.map((item, index) => (
              <div
                key={item.category}
                title={`${item.category} — ${formatPercent(item.percentage, 1)}`}
                style={{ flex: item.percentage, background: shadeAt(index) }}
              />
            ))}
          </div>
          <table className="categories">
            <caption className="sr-only">Расходы по категориям</caption>
            <tbody>
              {sorted.map((item, index) => (
                <tr key={item.category} className={index === 0 ? 'top' : ''}>
                  <td className="swatch"><i style={{ background: shadeAt(index) }} /></td>
                  <td>{item.category}</td>
                  <td className="amount num">{formatRoundMoney(item.amount)}</td>
                  <td className="share num">{formatPercent(item.percentage, 1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  )
}
