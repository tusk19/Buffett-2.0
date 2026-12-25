import { useEffect, useMemo, useRef, useState } from 'react'
import type { Ref } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { apiClient } from '../apiclient/apiClient'
import type { AnalyticsResponse, Statement, Transaction } from '../apiclient/data-contracts'
import { Dashboard } from '../components/Dashboard'
import { Donut } from '../components/Donut'
import { FileUpload } from '../components/FileUpload'
import { FinancialAdvisor } from '../components/FinancialAdvisor'
import { TransactionTable } from '../components/TransactionTable'
import { hasFiles } from '../lib/drag'
import { formatPeriod, formatRoundMoney, formatShare, pluralize } from '../lib/format'
import { EMPTY_SESSION, fileFingerprint, loadSession, saveSession } from '../lib/session'

const PAGE_SIZE = 25
const SEARCH_DELAY_MS = 300

/** Знак сервиса: то же кольцо трат в трёх цветах категорий. */
function Logo() {
  return (
    <svg className="logo" viewBox="0 0 28 28" aria-hidden="true">
      <g fill="none" strokeWidth="7" transform="rotate(-90 14 14)">
        <circle cx="14" cy="14" r="10" pathLength="100" stroke="#16a75c" strokeDasharray="44 56" />
        <circle cx="14" cy="14" r="10" pathLength="100" stroke="#6b2fd6" strokeDasharray="28 72" strokeDashoffset="-48" />
        <circle cx="14" cy="14" r="10" pathLength="100" stroke="#ee6410" strokeDasharray="16 84" strokeDashoffset="-80" />
      </g>
    </svg>
  )
}

function errorText(reason: unknown, fallback: string): string {
  return reason instanceof Error ? reason.message : fallback
}

function isAbort(reason: unknown): boolean {
  return reason instanceof DOMException && reason.name === 'AbortError'
}

// Суммы из демо-выписки ВТБ (public/demo/demo-vtb.pdf): на первом экране виден настоящий разбор.
const EXAMPLE = [
  { category: 'Супермаркеты', amount: 18_565.68 },
  { category: 'Маркетплейсы', amount: 9_895.31 },
  { category: 'ЖКХ', amount: 6_800 },
  { category: 'Кафе и рестораны', amount: 4_749.14 },
  { category: 'Транспорт', amount: 2_844 },
  { category: 'Развлечения', amount: 848 },
  { category: 'Связь и интернет', amount: 650 },
  { category: 'Здоровье', amount: 270.36 },
]
const EXAMPLE_TOTAL = EXAMPLE.reduce((sum, item) => sum + item.amount, 0)

function Welcome({ onUpload, uploading, uploadError, headingRef }: { onUpload: (file: File) => void; uploading: boolean; uploadError: string; headingRef: Ref<HTMLHeadingElement> }) {
  const [hovered, setHovered] = useState<string>()
  const [picked, setPicked] = useState<string>()
  const active = hovered ?? picked
  const shown = EXAMPLE.find((item) => item.category === active)

  return (
    <div className="welcome">
      <div className="welcome-text">
        <h1 ref={headingRef} tabIndex={-1}>Куда ушли деньги за месяц</h1>
        <p className="welcome-lead">
          Загрузите PDF-выписку из банка. Разложим траты по категориям и по дням, посчитаем, на чём можно сэкономить. Рядом с каждым советом покажем формулу с вашими числами.
        </p>
        <FileUpload onUpload={onUpload} uploading={uploading} uploadError={uploadError} />
      </div>
      <div className="welcome-chart">
        <Donut items={EXAMPLE} active={active} onHover={setHovered} onSelect={(name) => setPicked((value) => (value === name ? undefined : name))}>
          <span className="donut-label">{shown ? shown.category : 'Пример за октябрь'}</span>
          <strong>{formatRoundMoney(shown ? shown.amount : EXAMPLE_TOTAL)}</strong>
          <span className="donut-note">{shown ? `${formatShare((shown.amount / EXAMPLE_TOTAL) * 100)} расходов` : 'потрачено'}</span>
        </Donut>
      </div>
    </div>
  )
}

export default function Home() {
  const [statements, setStatements] = useState<Statement[]>([])
  const [session, setSession] = useState(loadSession)
  const { selectedId: selectedStatementId, analysisIds: analysisStatementIds, banks } = session
  const [dashboardData, setDashboardData] = useState<AnalyticsResponse | null>(null)
  const [overviewLoaded, setOverviewLoaded] = useState(false)
  const [overviewError, setOverviewError] = useState('')

  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [totalTransactions, setTotalTransactions] = useState(0)
  const [allTransactionsCount, setAllTransactionsCount] = useState(0)
  const [categories, setCategories] = useState<string[]>([])
  const [page, setPage] = useState(1)
  const [transactionsLoading, setTransactionsLoading] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [transactionsError, setTransactionsError] = useState('')

  const [dataVersion, setDataVersion] = useState(0)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const [showUploader, setShowUploader] = useState(false)
  const [showHome, setShowHome] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const confirmDelete = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  /** Файл разобран, но отчёт ещё не пришёл: карточка загрузки остаётся на экране до самого отчёта. */
  const awaitingReport = useRef(false)
  const [openedReports, setOpenedReports] = useState(0)
  const [message, setMessage] = useState('')

  const statementId = selectedStatementId || undefined
  const statementIds = !statementId && analysisStatementIds?.length ? analysisStatementIds : undefined
  const hasFilters = Boolean(search || category)

  const navigate = (view: 'home' | 'report') => {
    if (window.history.state?.buffettView !== view) {
      window.history.pushState({ ...window.history.state, buffettView: view }, '')
    }
    setShowHome(view === 'home')
    setShowUploader(false)
    setUploadError('')
  }

  useEffect(() => saveSession(session), [session])

  useEffect(() => {
    const followBrowserHistory = (event: PopStateEvent) => {
      setShowHome(event.state?.buffettView === 'home')
      setShowUploader(false)
      setUploadError('')
    }
    window.addEventListener('popstate', followBrowserHistory)
    return () => window.removeEventListener('popstate', followBrowserHistory)
  }, [])

  // У первого экрана должна быть своя запись в истории: иначе «Назад» сразу покидает сайт.
  useEffect(() => {
    if (!overviewLoaded || window.history.state?.buffettView) return
    const view = showHome || statements.length === 0 ? 'home' : 'report'
    window.history.replaceState({ ...window.history.state, buffettView: view }, '')
  }, [overviewLoaded, showHome, statements.length])

  // Без этого файл, брошенный на страницу, браузер откроет вместо сайта.
  useEffect(() => {
    const keepPage = (event: DragEvent) => { if (hasFiles(event)) event.preventDefault() }
    window.addEventListener('dragover', keepPage)
    window.addEventListener('drop', keepPage)
    return () => {
      window.removeEventListener('dragover', keepPage)
      window.removeEventListener('drop', keepPage)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    let isStale = false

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
        // Сохранённых выписок в браузере может уже не быть: тогда показывается то, что есть.
        const known = new Set(statementData.statements.map((statement) => statement.id))
        isStale = [statementId, ...(analysisStatementIds ?? [])].some((id) => id && !known.has(id))
        if (isStale) {
          setSession(EMPTY_SESSION)
          return
        }
        // Что было открыто, неизвестно: показываем последнюю выписку, а не сумму всех прошлых загрузок.
        if (analysisStatementIds === null && statementData.statements.length > 1) {
          isStale = true
          const latest = statementData.statements.reduce((a, b) => (b.uploaded_at > a.uploaded_at ? b : a)).id
          setSession((value) => ({ ...value, selectedId: latest, analysisIds: [latest] }))
          return
        }
        setDashboardData(analytics)
        setStatements(statementData.statements)
      } catch (reason) {
        if (!isAbort(reason) && !controller.signal.aborted) setOverviewError(errorText(reason, 'Не удалось загрузить данные'))
      } finally {
        if (!controller.signal.aborted && !isStale) {
          setOverviewLoaded(true)
          if (awaitingReport.current) {
            awaitingReport.current = false
            if (window.history.state?.buffettView === 'home') {
              window.history.pushState({ ...window.history.state, buffettView: 'report' }, '')
            }
            setUploading(false)
            setShowUploader(false)
            setShowHome(false)
            setOpenedReports((value) => value + 1)
          }
        }
      }
    }

    loadOverview()
    return () => controller.abort()
  }, [statementId, statementIds, dataVersion])

  // Новый отчёт открывается с начала, и скринридер читает его заголовок.
  useEffect(() => {
    if (openedReports === 0) return
    window.scrollTo({ top: 0, behavior: 'instant' })
    heading.current?.focus({ preventScroll: true })
  }, [openedReports])

  useEffect(() => {
    const next = searchInput.trim()
    if (next === search) return
    const timer = window.setTimeout(() => {
      setSearch(next)
      setPage(1)
    }, SEARCH_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [searchInput, search])

  useEffect(() => {
    const controller = new AbortController()

    async function loadTransactions() {
      setTransactionsError('')
      setTransactionsLoading(true)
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
        setTransactions((loaded) => (page === 1 ? result.transactions : [...loaded.slice(0, (page - 1) * PAGE_SIZE), ...result.transactions]))
        setTotalTransactions(result.total)
        setCategories(result.categories)
        if (!search && !category) setAllTransactionsCount(result.total)
      } catch (reason) {
        if (!isAbort(reason) && !controller.signal.aborted) setTransactionsError(errorText(reason, 'Не удалось загрузить операции'))
      } finally {
        if (!controller.signal.aborted) setTransactionsLoading(false)
      }
    }

    loadTransactions()
    return () => controller.abort()
  }, [statementId, statementIds, page, search, category, dataVersion, attempt])

  const dayTotals = useMemo(() => {
    if (hasFilters || !dashboardData) return undefined
    return new Map(dashboardData.daily_history.map((entry) => [entry.date.slice(0, 10), entry.income - entry.expense]))
  }, [dashboardData, hasFilters])

  const selectStatement = (id: string, analysisIds = analysisStatementIds) => {
    setSession((value) => ({ ...value, selectedId: id, analysisIds }))
    setPage(1)
    setCategory('')
    setSearchInput('')
  }

  const uploadStatement = async (file: File, mode: 'new' | 'append') => {
    setUploading(true)
    setUploadError('')
    setMessage('')
    try {
      const fingerprint = await fileFingerprint(file)
      const currentIds = analysisStatementIds ?? statements.map((statement) => statement.id)
      let id = fingerprint && session.files[fingerprint]
      if (id && !statements.some((statement) => statement.id === id)) id = undefined
      if (id && mode === 'append' && currentIds.includes(id)) throw new Error('Эта выписка уже в отчёте, второй раз её не считаем.')
      if (!id) {
        const result = await apiClient.upload_statement({ file })
        const uploadedId = result.statement_id
        id = uploadedId
        setSession((value) => ({
          ...value,
          banks: { ...value.banks, [uploadedId]: result.bank },
          files: fingerprint ? { ...value.files, [fingerprint]: uploadedId } : value.files,
        }))
      }
      awaitingReport.current = true
      if (mode === 'new') {
        selectStatement(id, [id])
      } else {
        selectStatement('', Array.from(new Set([...currentIds, id])))
      }
      setDataVersion((value) => value + 1)
    } catch (reason) {
      setUploadError(errorText(reason, 'Не удалось обработать выписку'))
      setUploading(false)
    }
  }

  const deleteData = async () => {
    confirmDelete.current?.close()
    setDeleting(true)
    setMessage('')
    try {
      const result = await apiClient.delete_session_data()
      setSession(EMPTY_SESSION)
      selectStatement('', null)
      setAllTransactionsCount(0)
      awaitingReport.current = true
      setDataVersion((value) => value + 1)
      const count = result.deleted_statements
      setMessage(`Удалили ${count} ${pluralize(count, 'выписку', 'выписки', 'выписок')} и все операции`)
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
  const bank = banks[(selectedStatement ?? onlyStatement)?.id ?? '']
  const history = dashboardData?.daily_history ?? []
  const period = history.length ? formatPeriod(history[0].date, history[history.length - 1].date) : ''
  const operationsText = `${allTransactionsCount} ${pluralize(allTransactionsCount, 'операция', 'операции', 'операций')}`

  const selectCategory = (name: string | undefined) => {
    setCategory(name ?? '')
    setPage(1)
  }

  const resetFilters = () => {
    selectCategory(undefined)
    setSearchInput('')
    setSearch('')
    document.getElementById('transactions-title')?.focus({ preventScroll: true })
  }

  return (
    <>
      <header className="page topbar">
        {hasData
          ? <button type="button" className="wordmark" onClick={() => navigate('home')}><Logo />Баффет 2.0</button>
          : <div className="wordmark"><Logo />Баффет 2.0</div>}
        {hasData && (
          <div className="topbar-actions">
            <button
              type="button"
              className="button quiet"
              onClick={() => navigate(showHome ? 'report' : 'home')}
            >
              {showHome ? 'К отчёту' : 'На главную'}
            </button>
            <button type="button" className="button quiet trash" onClick={() => confirmDelete.current?.showModal()} disabled={deleting}>
              <Trash2 size={18} aria-hidden="true" />
              <span className="wide-only">{deleting ? 'Удаляем…' : 'Удалить данные'}</span>
            </button>
          </div>
        )}
      </header>

      <main className="page">
        {message && <p role="status" className="notice">{message}</p>}
        {overviewError && (
          <p role="alert" className="notice error">
            {overviewError}{' '}
            <button type="button" className="link-button" onClick={() => setDataVersion((value) => value + 1)}>Повторить</button>
          </p>
        )}

        {!overviewLoaded && <p className="loading-line" role="status">Загружаем…</p>}

        {overviewLoaded && (showHome || !hasData) && !overviewError && <Welcome onUpload={(file) => uploadStatement(file, 'new')} uploading={uploading} uploadError={uploadError} headingRef={heading} />}

        {hasData && !showHome && (
          <>
            <div className="report-head">
              <div>
                <h1 ref={heading} tabIndex={-1}>{period || scopeName}</h1>
                <p className={`muted report-meta ${bank ? 'known-bank' : ''}`}>
                  {bank && <span>{bank},</span>}
                  {period && <span className="report-file" title={scopeName}>{scopeName},</span>}
                  <span>{operationsText}</span>
                </p>
              </div>
              <div className="report-actions">
                {analysisStatements.length > 1 && (
                  <select
                    aria-label="Выписка для анализа"
                    className="field"
                    value={selectedStatementId}
                    onChange={(event) => selectStatement(event.target.value)}
                  >
                    <option value="">Все выписки вместе</option>
                    {analysisStatements.map((statement) => <option key={statement.id} value={statement.id}>{[banks[statement.id], statement.filename].filter(Boolean).join(', ')}</option>)}
                  </select>
                )}
                <button type="button" className="button light" disabled={uploading} onClick={() => { setShowUploader((value) => !value); setUploadError('') }} aria-expanded={showUploader}>
                  {showUploader ? 'Скрыть загрузку' : <><Plus size={18} aria-hidden="true" />Добавить выписку</>}
                </button>
              </div>
            </div>

            {showUploader && <FileUpload onUpload={(file) => uploadStatement(file, 'append')} uploading={uploading} uploadError={uploadError} append />}

            {dashboardData && <Dashboard data={dashboardData} selected={category || undefined} onSelect={selectCategory} />}

            <FinancialAdvisor statementId={statementId} statementIds={statementIds} hasTransactions={allTransactionsCount > 0} dataVersion={dataVersion} />

            <section className="panel" aria-labelledby="transactions-title">
              <div className="panel-head">
                <h2 id="transactions-title" tabIndex={-1}>Операции</h2>
                <p className="muted">{hasFilters ? `Найдено ${totalTransactions} из ${allTransactionsCount}` : operationsText}</p>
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
                  onChange={(event) => selectCategory(event.target.value || undefined)}
                >
                  <option value="">Все категории</option>
                  {categories.map((name) => <option key={name} value={name}>{name}</option>)}
                </select>
              </div>
              {transactionsError && <p role="alert" className="notice error">{transactionsError}</p>}
              {(!transactionsError || page > 1) && (
                <TransactionTable
                  transactions={transactions}
                  total={totalTransactions}
                  pageSize={PAGE_SIZE}
                  busy={transactionsLoading}
                  onShowMore={() => (transactionsError ? setAttempt((value) => value + 1) : setPage((value) => value + 1))}
                  onReset={hasFilters ? resetFilters : undefined}
                  dayTotals={dayTotals}
                />
              )}
            </section>
          </>
        )}
      </main>

      <dialog ref={confirmDelete} className="confirm" aria-labelledby="confirm-title">
        <h2 id="confirm-title">Удалить все данные?</h2>
        <p className="muted">Сотрём с этого устройства загруженные выписки и операции. Вернуть их не получится, но можно загрузить файлы заново.</p>
        <div>
          <button type="button" className="button soft" onClick={() => confirmDelete.current?.close()}>Отмена</button>
          <button type="button" className="button danger" onClick={deleteData}>Удалить</button>
        </div>
      </dialog>

      <footer className="page footer">
        <span>Учебный проект Университетского лицея № 1523</span>
        <span>Советы показывают ориентир и не заменяют консультацию специалиста</span>
      </footer>
    </>
  )
}
