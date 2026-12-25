import type { Statement, Transaction } from '../apiclient/data-contracts'

/** Выписка целиком: лежит только в браузере посетителя. */
export interface StoredStatement extends Statement {
  transactions: Transaction[]
}

const KEY = 'buffett-statements'

/** Запасной вариант, если браузер запретил хранилище или в нём кончилось место: отчёт живёт до закрытия вкладки. */
let memory: StoredStatement[] | null = null

export function loadStatements(): StoredStatement[] {
  if (memory) return memory
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]')
  } catch {
    return []
  }
}

export function addStatement(statement: StoredStatement): void {
  const statements = [...loadStatements(), statement]
  try {
    localStorage.setItem(KEY, JSON.stringify(statements))
    memory = null
  } catch {
    memory = statements
  }
}

export function clearStatements(): number {
  const count = loadStatements().length
  memory = null
  try {
    localStorage.removeItem(KEY)
  } catch {
    // Хранилище запрещено: значит, и удалять из него нечего.
  }
  return count
}
