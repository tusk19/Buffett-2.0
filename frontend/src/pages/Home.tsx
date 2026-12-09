import { useEffect, useMemo, useState } from 'react'
import { apiClient } from '../apiclient/apiClient'
import type { AnalyticsResponse, Statement, Transaction } from '../apiclient/data-contracts'
import { Dashboard } from '../components/Dashboard'
import { FileUpload } from '../components/FileUpload'
import { FinancialAdvisor } from '../components/FinancialAdvisor'
import { TransactionTable } from '../components/TransactionTable'
import { formatPeriod, pluralize } from '../lib/format'

const PAGE_SIZE = 25
const SEARCH_DELAY_MS = 300

interface LastUpload {
  statementId: string
  bank: string
}

function errorText(reason: unknown, fallback: string): string {
  return reason instanceof Error ? reason.message : fallback
}

function isAbort(reason: unknown): boolean {
  return reason instanceof DOMException && reason.name === 'AbortError'
}

function Welcome({ onUpload, uploading }: { onUpload: (file: File) => void; uploading: boolean }) {
  return (
    <>
      <div className="welcome">
        <div>
          <h1>Куда ушли деньги за месяц</h1>
          <p className="welcome-lead">
            Загрузите PDF-выписку из банка. Покажем доходы, расходы по категориям и что можно поправить — с расчётом, который можно проверить на калькуляторе.
          </p>
        </div>
        <FileUpload onUpload={onUpload} uploading={uploading} />
      </div>
      <ul className="facts">
        <li><b>Файл не хранится</b>PDF читается в памяти и сразу удаляется, остаются только операции.</li>
        <li><b>Проверяемые советы</b>Каждая рекомендация считается по формуле, которую видно под советом.</li>
        <li><b>Ставки ЦБ</b>Ключевая ставка и инфляция берутся с сайта Банка России.</li>
      </ul>
    </>
  )
}

export default function Home() {
  const [statements, setStatements] = useState<Statement[]>([])
  const [selectedStatementId, setSelectedStatementId] = useState('')
  const [analysisStatementIds, setAnalysisStatementIds] = useState<string[] | null>(null)
  const [dashboardData, setDashboardData] = useState<AnalyticsResponse | null>(null)
  const [overviewLoaded, setOverviewLoaded] = useState(false)
  const [overviewError, setOverviewError] = useState('')

  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [totalTransactions, setTotalTransactions] = useState(0)
  const [allTransactionsCount, setAllTransactionsCount] = useState(0)
  const [categories, setCategories] = useState<string[]>([])
  const [page, setPage] = useState(1)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [transactionsError, setTransactionsError] = useState('')

  const [dataVersion, setDataVersion] = useState(0)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const [lastUpload, setLastUpload] = useState<LastUpload | null>(null)
  const [showUploader, setShowUploader] = useState(false)
  const [showHome, setShowHome] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [message, setMessage] = useState('')

  const statementId = selectedStatementId || undefined
  const statementIds = !statementId && analysisStatementIds?.length ? analysisStatementIds : undefined
  const hasFilters = Boolean(search || category)

  useEffect(() => {
    const controller = new AbortController()

    async function loadOverview() {
      setOverviewError('')
      try {
        const [analytics, statementData] = await Promise.all([
          apiClient.get_dashboard_data({
            statement_id: statementId,
            ...(statementIds ? { statement_ids: statementIds } : {}),
          }, controller.signal),
          apiClient.list_statements(controller.signal),
        ])
        if (controller.signal.aborted) return
        setDashboardData(analytics)
        setStatements(statementData.statements)
      } catch (reason) {
        if (!isAbort(reason) && !controller.signal.aborted) setOverviewError(errorText(reason, 'Не удалось загрузить данные'))
      } finally {
        if (!controller.signal.aborted) setOverviewLoaded(true)
      }
    }

    loadOverview()
    return () => controller.abort()
  }, [statementId, statementIds, dataVersion])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(1)
    }, SEARCH_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  useEffect(() => {
    const controller = new AbortController()

    async function loadTransactions() {
      setTransactionsError('')
      try {
        const result = await apiClient.list_transactions(
          {
            page,
            limit: PAGE_SIZE,
            statement_id: statementId,
            ...(statementIds ? { statement_ids: statementIds } : {}),
            search,
            category,
          },
          controller.signal,
        )
        if (controller.signal.aborted) return
        setTransactions(result.transactions)
        setTotalTransactions(result.total)
        setCategories(result.categories)
        if (!search && !category) setAllTransactionsCount(result.total)
      } catch (reason) {
        if (!isAbort(reason) && !controller.signal.aborted) setTransactionsError(errorText(reason, 'Не удалось загрузить операции'))
      }
    }

    loadTransactions()
    return () => controller.abort()
  }, [statementId, statementIds, page, search, category, dataVersion])

  const dayTotals = useMemo(() => {
    if (hasFilters || !dashboardData) return undefined
    return new Map(dashboardData.daily_history.map((entry) => [entry.date.slice(0, 10), entry.income - entry.expense]))
  }, [dashboardData, hasFilters])

  const selectStatement = (id: string) => {
    setSelectedStatementId(id)
    setPage(1)
    setCategory('')
    setSearchInput('')
  }

  const uploadStatement = async (file: File, mode: 'new' | 'append') => {
    setUploading(true)
    setUploadError('')
    setMessage('')
    try {
      const result = await apiClient.upload_statement({ file })
      setLastUpload({ statementId: result.statement_id, bank: result.bank })
      setShowUploader(false)
      setShowHome(false)
      if (mode === 'new') {
        setAnalysisStatementIds([result.statement_id])
        selectStatement(result.statement_id)
      } else {
        const currentIds = analysisStatementIds ?? statements.map((statement) => statement.id)
        setAnalysisStatementIds(Array.from(new Set([...currentIds, result.statement_id])))
        selectStatement('')
      }
      setDataVersion((value) => value + 1)
    } catch (reason) {
      setUploadError(errorText(reason, 'Не удалось обработать выписку'))
    } finally {
      setUploading(false)
    }
  }

  const deleteData = async () => {
    if (!window.confirm('Удалить все загруженные вами выписки и операции? Это действие нельзя отменить.')) return
    setDeleting(true)
    setMessage('')
    try {
      const result = await apiClient.delete_session_data()
      setLastUpload(null)
      setAnalysisStatementIds(null)
      selectStatement('')
      setDataVersion((value) => value + 1)
      setMessage(`${result.message}. Удалено выписок: ${result.deleted_statements}.`)
    } catch (reason) {
      setOverviewError(errorText(reason, 'Не удалось удалить данные'))
    } finally {
      setDeleting(false)
    }
  }

  const hasData = statements.length > 0
  const analysisStatements = analysisStatementIds === null
    ? statements
    : statements.filter((statement) => analysisStatementIds.includes(statement.id))
  const selectedStatement = analysisStatements.find((statement) => statement.id === selectedStatementId)
  const onlyStatement = analysisStatements.length === 1 ? analysisStatements[0] : undefined
  const analysisCount = analysisStatementIds?.length ?? statements.length
  const combinedName = `${analysisCount} ${pluralize(analysisCount, 'выписка', 'выписки', 'выписок')} вместе`
  const scopeName = selectedStatement?.filename ?? onlyStatement?.filename ?? combinedName
  const bank = lastUpload && lastUpload.statementId === (selectedStatement ?? onlyStatement)?.id ? lastUpload.bank : ''
  const history = dashboardData?.daily_history ?? []
  const period = history.length ? formatPeriod(history[0].date, history[history.length - 1].date) : ''
  const operationsText = `${allTransactionsCount} ${pluralize(allTransactionsCount, 'операция', 'операции', 'операций')}`
  const meta = [bank, scopeName, period, operationsText].filter(Boolean).join(' · ')

  return (
    <>
      <header className="page topbar">
        <div className="wordmark">Баффет 2.0 <span>/ разбор выписки</span></div>
        {hasData && (
          <div className="topbar-actions">
            <button
              type="button"
              className="link-button"
              onClick={() => { setShowHome((value) => !value); setShowUploader(false); setUploadError('') }}
            >
              {showHome ? 'Вернуться к анализу' : 'На главную'}
            </button>
            {!showHome && (
              <button type="button" className="link-button" onClick={() => setShowUploader((value) => !value)} aria-expanded={showUploader}>
                {showUploader ? 'Скрыть загрузку' : 'Загрузить выписку'}
              </button>
            )}
            <button type="button" className="link-button danger" onClick={deleteData} disabled={deleting}>
              {deleting ? 'Удаляем…' : 'Удалить данные'}
            </button>
          </div>
        )}
      </header>

      <main className="page">
        {message && <p role="status" className="notice">{message}</p>}
        {uploadError && <p role="alert" className="notice error">{uploadError}</p>}
        {overviewError && (
          <p role="alert" className="notice error">
            {overviewError}{' '}
            <button type="button" className="link-button" onClick={() => setDataVersion((value) => value + 1)}>Повторить</button>
          </p>
        )}

        {!overviewLoaded && <p className="loading-line" role="status">Загружаем…</p>}

        {overviewLoaded && (showHome || !hasData) && !overviewError && <Welcome onUpload={(file) => uploadStatement(file, 'new')} uploading={uploading} />}

        {hasData && !showHome && (
          <>
            {showUploader && (
              <div className="uploader-strip">
                <FileUpload onUpload={(file) => uploadStatement(file, 'append')} uploading={uploading} />
              </div>
            )}

            {analysisStatements.length > 1 && (
              <div className="uploader-strip">
                <select
                  aria-label="Выписка для анализа"
                  className="field"
                  value={selectedStatementId}
                  onChange={(event) => selectStatement(event.target.value)}
                >
                  <option value="">Все выписки вместе</option>
                  {analysisStatements.map((statement) => <option key={statement.id} value={statement.id}>{statement.filename}</option>)}
                </select>
              </div>
            )}

            {dashboardData && <Dashboard data={dashboardData} meta={meta} onAddStatement={() => setShowUploader(true)} />}

            <FinancialAdvisor statementId={statementId} statementIds={statementIds} hasTransactions={allTransactionsCount > 0} dataVersion={dataVersion} />

            <section className="section" aria-labelledby="transactions-title">
              <div className="section-title">
                <h2 id="transactions-title">Все операции</h2>
                <p>{hasFilters ? `найдено ${totalTransactions} из ${allTransactionsCount}` : operationsText}</p>
              </div>
              <div className="ops-tools">
                <input
                  type="search"
                  className="field"
                  placeholder="Найти: пятёрочка, ozon, метро…"
                  aria-label="Поиск по операциям"
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                />
                <select
                  aria-label="Категория"
                  className="field"
                  value={category}
                  onChange={(event) => { setCategory(event.target.value); setPage(1) }}
                >
                  <option value="">Все категории</option>
                  {categories.map((name) => <option key={name} value={name}>{name}</option>)}
                </select>
              </div>
              {transactionsError
                ? <p role="alert" className="notice error">{transactionsError}</p>
                : <TransactionTable transactions={transactions} total={totalTransactions} page={page} pageSize={PAGE_SIZE} onPageChange={setPage} dayTotals={dayTotals} />}
            </section>
          </>
        )}
      </main>

      <footer className="page footer">
        <span>Баффет 2.0 — учебный проект Университетского лицея № 1523</span>
        <span>Советы — ориентир, а не индивидуальная инвестиционная рекомендация</span>
      </footer>
    </>
  )
}
