import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'

export interface TextPiece {
  text: string
  x: number
  y: number
  width: number
}

/** Допуски в пунктах: куски ближе этого по высоте стоят в одной строке, ближе по ширине — в одном слове. */
const LINE_TOLERANCE = 3
const WORD_GAP = 3

/** Собирает строки таблицы из кусков текста, разбросанных по странице. */
export function piecesToLines(pieces: TextPiece[]): string[] {
  const visible = pieces.filter((piece) => piece.text.trim()).sort((a, b) => a.y - b.y)
  const rows: TextPiece[][] = []
  let lastY = -Infinity
  for (const piece of visible) {
    if (piece.y - lastY > LINE_TOLERANCE) rows.push([])
    rows[rows.length - 1].push(piece)
    lastY = piece.y
  }
  return rows.map((row) => {
    let line = ''
    let end = -Infinity
    for (const piece of row.sort((a, b) => a.x - b.x)) {
      line += (line && piece.x - end > WORD_GAP ? ' ' : '') + piece.text
      end = Math.max(end, piece.x + piece.width)
    }
    return line.replace(/\s+/g, ' ').trim()
  })
}

// Библиотека большая, поэтому лежит отдельно от первого экрана.
const loadPdfjs = () => import('pdfjs-dist/legacy/build/pdf.mjs')

/** Обработчик PDF, уже скачанный в память страницы: ему не нужна сеть. */
let preloadedWorker: string | undefined

/** Загружает библиотеку заранее: потом выписка разберётся даже без интернета. */
export async function preloadPdfReader(): Promise<void> {
  try {
const [response] = await Promise.all([fetch(workerUrl), loadPdfjs()])
    if (response.ok) preloadedWorker = URL.createObjectURL(new Blob([await response.arrayBuffer()], { type: 'text/javascript' }))
  } catch {
    // Не вышло сейчас: загрузится вместе с выпиской.
  }
}

/** Читает текст PDF прямо в браузере. Файл никуда не отправляется. */
export async function readPdfLines(data: Uint8Array): Promise<string[]> {
  const pdfjs = await loadPdfjs()
  pdfjs.GlobalWorkerOptions.workerSrc = preloadedWorker ?? workerUrl
  const task = pdfjs.getDocument({ data, disableFontFace: true, useSystemFonts: false, verbosity: 0 })
  try {
    const document = await task.promise
    const lines: string[] = []
    for (let number = 1; number <= document.numPages; number += 1) {
      const page = await document.getPage(number)
      const viewport = page.getViewport({ scale: 1 })
      const { items } = await page.getTextContent()
      const pieces: TextPiece[] = []
      for (const item of items) {
        if (!('str' in item)) continue
        const [, , , , x, y] = pdfjs.Util.transform(viewport.transform, item.transform)
        pieces.push({ text: item.str, x, y, width: item.width })
      }
      lines.push(...piecesToLines(pieces))
      page.cleanup()
    }
    return lines
  } finally {
    await task.destroy()
  }
}
