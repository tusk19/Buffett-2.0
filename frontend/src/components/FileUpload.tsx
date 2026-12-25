import { useEffect, useState } from 'react'
import { FileUp, ShieldCheck } from 'lucide-react'
import { hasFiles } from '../lib/drag'
import { validateStatementFile } from '../lib/format'

interface Props {
  onUpload: (file: File) => void
  uploading: boolean
  /** Ошибка разбора: показывается там же, где ошибки самого файла. */
  uploadError?: string
  /** Выписка добавляется к открытому отчёту. */
  append?: boolean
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

export function FileUpload({ onUpload, uploading, uploadError, append }: Props) {
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState('')
  const [filename, setFilename] = useState('')

  const selectFile = (file: File | undefined) => {
    if (!file || uploading) return
    const validationError = validateStatementFile(file)
    if (validationError) {
      setError(validationError)
      return
    }
    setError('')
    setFilename(file.name)
    onUpload(file)
  }

  const tryDemo = async (demo: string) => {
    if (uploading) return
    try {
      setError('')
      setFilename(demo)
      onUpload(await loadDemoStatement(demo))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Не удалось загрузить пример выписки')
    }
  }

  // Файл принимается в любом месте страницы: промахнуться мимо карточки нельзя.
  useEffect(() => {
    const dragOver = (event: DragEvent) => { if (hasFiles(event)) setDragging(true) }
    const dragLeave = (event: DragEvent) => { if (!event.relatedTarget) setDragging(false) }
    const drop = (event: DragEvent) => {
      setDragging(false)
      if (!hasFiles(event)) return
      const files = Array.from(event.dataTransfer?.files ?? [])
      if (files.length === 1) selectFile(files[0])
      else setError('За раз можно загрузить один файл')
    }
    window.addEventListener('dragover', dragOver)
    window.addEventListener('dragleave', dragLeave)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragover', dragOver)
      window.removeEventListener('dragleave', dragLeave)
      window.removeEventListener('drop', drop)
    }
  })

  return (
    <div className={`drop ${dragging ? 'dragging' : ''}`}>
      {uploading && (
        <div role="status" className="drop-busy">
          <p className="drop-title">Читаем выписку и считаем траты</p>
          {filename && <p className="drop-note">{filename}</p>}
          <div className="progress" aria-hidden="true"><i /></div>
        </div>
      )}
      <div className={`drop-form ${uploading ? 'is-busy' : ''}`}>
        <div className="drop-main">
          <label className="file-label">
            <span className="button"><FileUp size={20} aria-hidden="true" />Выбрать PDF</span>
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
          <div>
            <p className="drop-title pointer-only">или перетащите выписку сюда</p>
            <p className="drop-note">Сбер, Т-Банк, ВТБ и другие банки, до&nbsp;10&nbsp;МБ</p>
          </div>
        </div>
        <div className="examples">
          <span>{append ? 'Или добавьте пример:' : 'Нет выписки? Откройте пример:'}</span>
          {DEMO_STATEMENTS.map(({ bank, file }) => (
            <button key={file} type="button" className="chip" onClick={() => tryDemo(file)}>{bank}</button>
          ))}
        </div>
        <details className="statement-help">
          <summary>Где взять выписку в банке?</summary>
          <div className="statement-help-body">
            <p><strong>Нужен PDF со списком операций</strong>, а не справка об остатке или оборотах.</p>
            <div className="statement-help-grid">
              <section>
                <h3>Сбер</h3>
                <ol>
                  <li>Откройте карту и <strong>Выписки и справки</strong>.</li>
                  <li>Выберите «Выписка по счёту дебетовой карты», карту и период.</li>
                  <li>Нажмите «Сформировать» и скачайте PDF.</li>
                </ol>
              </section>
              <section>
                <h3>Т-Банк</h3>
                <ol>
                  <li>Откройте «Рублёвый счёт» → «Справки из банка».</li>
                  <li>Выберите <strong>Справка о движении средств</strong> и укажите период.</li>
                  <li>Дождитесь документа и скачайте PDF.</li>
                </ol>
              </section>
              <section>
                <h3>ВТБ</h3>
                <ol>
                  <li>Откройте карту или счёт и <strong>Справки и выписки</strong>.</li>
                  <li>Выберите «Выписка по счёту» и нужный период.</li>
                  <li>Сформируйте документ и сохраните PDF.</li>
                </ol>
              </section>
            </div>
            <p className="statement-help-note">Названия пунктов могут немного отличаться в разных версиях приложений. На iPhone PDF можно сохранить через «Поделиться» → «Сохранить в Файлы».</p>
          </div>
        </details>
        <p className="drop-privacy"><ShieldCheck size={18} aria-hidden="true" />Выписка остаётся на вашем устройстве: считаем прямо в браузере</p>
      </div>
      {!uploading && (error || uploadError) && <p role="alert" className="notice error">{error || uploadError}</p>}
    </div>
  )
}
