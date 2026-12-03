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

