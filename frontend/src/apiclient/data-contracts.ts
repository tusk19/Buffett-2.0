export interface Transaction {
  id: string
  statement_id: string
  transaction_date: string
  amount: number
  category: string | null
  description: string | null
  balance: number | null
}

export interface CategoryBreakdown {
  category: string
  amount: number
  percentage: number
}

export interface DailyHistoryEntry {
  date: string
  income: number
  expense: number
}

export interface DailyCategoryEntry {
  date: string
  category: string
  amount: number
}

export interface AnalyticsResponse {
  total_income: number
  total_expenses: number
  net_balance: number
  savings_rate: number
  category_breakdown: CategoryBreakdown[]
  daily_history: DailyHistoryEntry[]
  daily_categories?: DailyCategoryEntry[]
  internal_transfers_out?: number
  internal_transfers_in?: number
}

export interface Statement {
  id: string
  filename: string
  uploaded_at: string
  status: string
}

export interface UploadResponse {
  statement_id: string
  filename: string
  bank: string
  transaction_count: number
  message: string
}

export interface TransactionListResponse {
  transactions: Transaction[]
  total: number
  page: number
  limit: number
  categories: string[]
}

export interface StatementListResponse {
  statements: Statement[]
}

export type TipKind = 'savings' | 'limit' | 'deficit' | 'subscriptions' | 'small' | 'inflation'

export interface Tip {
  kind: TipKind
  title: string
  text: string
  formula: string
  calculation: string
  figure: string
  figure_label: string
}

export interface MacroIndicators {
  key_rate: number
  key_rate_date: string
  inflation: number
  inflation_period: string
  inflation_target: number
  source: string
  source_urls: string[]
  is_stale?: boolean
}

export interface InsightsResponse {
  observations: string[]
  tips: Tip[]
  metrics: {
    income: number
    expenses: number
    balance: number
    savings_rate: number
    period_days?: number
  }
  macro: MacroIndicators | null
  source: 'local_rules'
}
