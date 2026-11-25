import type { AnalyticsResponse } from '../apiclient/data-contracts'
import { Categories } from './Categories'
import { SpendingCalendar } from './SpendingCalendar'
import { Summary } from './Summary'

interface Props {
  data: AnalyticsResponse
  meta: string
}

export function Dashboard({ data, meta }: Props) {
  return (
    <>
      <Summary data={data} meta={meta} />
      <Categories categories={data.category_breakdown} />
      <SpendingCalendar history={data.daily_history} />
    </>
  )
}
