/**
 * Что сейчас открыто: после обновления страницы и в новой вкладке отчёт остаётся тем же.
 * Сами операции лежат рядом, в local/storage.ts.
 */
export interface SavedSession {
  selectedId: string
  /** null: показываются все выписки посетителя. */
  analysisIds: string[] | null
  /** Банк по номеру выписки. */
  banks: Record<string, string>
  /** Номер выписки по отпечатку файла: один и тот же файл не считается дважды. */
  files: Record<string, string>
}

const KEY = 'buffett-report'

export const EMPTY_SESSION: SavedSession = { selectedId: '', analysisIds: null, banks: {}, files: {} }

export function loadSession(): SavedSession {
  try {
    return { ...EMPTY_SESSION, ...JSON.parse(sessionStorage.getItem(KEY) ?? localStorage.getItem(KEY) ?? '{}') }
  } catch {
    return EMPTY_SESSION
  }
}

export function saveSession(session: SavedSession): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(session))
    localStorage.setItem(KEY, JSON.stringify(session))
  } catch {
    // Хранилище может быть запрещено в браузере: тогда отчёт просто не запомнится.
  }
}

export async function fileFingerprint(file: File): Promise<string | undefined> {
  try {
    const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
  } catch {
    return undefined
  }
}
