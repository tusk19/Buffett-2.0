import { useState } from 'react'
import type { DragEvent } from 'react'
import { validateStatementFile } from '../lib/format'

interface Props {
  onUpload: (file: File) => void
  uploading: boolean
}

const DEMO_STATEMENTS = [
  { bank: 'Сбер', file: 'demo-sber.pdf' },
  { bank: 'Т-Банк', file: 'demo-tbank.pdf' },
  { bank: 'ВТБ', file: 'demo-vtb.pdf' },
]

async function loadDemoStatement(filename: string): Promise<File> {
  const response = await fetch(`${import.meta.env.BASE_URL}demo/${filename}`)
  if (!response.ok) throw new Error('Не удалось загрузить пример выписки')
  return new File([await response.blob()], filename, { type: 'application/pdf' })
}

export function FileUpload({ onUpload, uploading }: Props) {
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState('')

  const selectFile = (file: File | undefined) => {
    if (!file || uploading) return
    const validationError = validateStatementFile(file)
    if (validationError) {
      setError(validationError)
      return
    }
    setError('')
    onUpload(file)
  }

  const tryDemo = async (filename: string) => {
    if (uploading) return
    try {
      setError('')
      onUpload(await loadDemoStatement(filename))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Не удалось загрузить пример выписки')
    }
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragging(false)
    const files = Array.from(event.dataTransfer.files)
    if (files.length !== 1) {
      setError('Загрузите ровно один PDF-файл')
      return
    }
    selectFile(files[0])
  }

  return (
    <div
      className={`drop ${dragging ? 'dragging' : ''}`}
      onDragEnter={(event) => { event.preventDefault(); setDragging(true) }}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
    >
      {uploading ? (
        <p role="status" className="drop-title">Читаем выписку и считаем бюджет…</p>
      ) : (
        <>
          <p className="drop-title">Перетащите выписку сюда</p>
          <p className="drop-note">PDF до 10 МБ: Сбербанк, Т-Банк, ВТБ и другие банки</p>
          <label className="file-label">
            <span className="button">Выбрать файл</span>
            <input
              aria-label="Выберите PDF-файл"
              type="file"
              accept=".pdf,application/pdf"
              className="sr-only"
              disabled={uploading}
              onChange={(event) => {
                selectFile(event.target.files?.[0])
                event.target.value = ''
              }}
            />
          </label>
          <div className="examples">
            Нет выписки — откройте пример:
            {DEMO_STATEMENTS.map(({ bank, file }) => (
              <button key={file} type="button" className="link-button" onClick={() => tryDemo(file)}>{bank}</button>
            ))}
          </div>
        </>
      )}
      {error && <p role="alert" className="notice error">{error}</p>}
    </div>
  )
}
