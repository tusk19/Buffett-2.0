import { categoryStyle } from '../lib/categories'

export function CategoryIcon({ category }: { category: string | null | undefined }) {
  const { color, on, Icon } = categoryStyle(category)
  return (
    <span className="category-icon" style={{ background: color, color: on }} aria-hidden="true">
      <Icon size={20} strokeWidth={2} />
    </span>
  )
}
