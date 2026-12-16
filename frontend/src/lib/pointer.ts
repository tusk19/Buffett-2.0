import { useRef } from 'react'
import type { PointerEvent } from 'react'

const STILL_DISTANCE = 8

/**
 * Отчёт часто появляется прямо под курсором: человек нажал кнопку и не двигал мышь.
 * Пока курсор не сдвинулся, это не наведение, и кольцо должно остаться цветным.
 */
export function useMouseMoved(): (event: PointerEvent) => boolean {
  const start = useRef<{ x: number; y: number }>()
  const moved = useRef(false)

  return (event) => {
    if (event.pointerType !== 'mouse') return false
    start.current ??= { x: event.clientX, y: event.clientY }
    moved.current ||= Math.hypot(event.clientX - start.current.x, event.clientY - start.current.y) >= STILL_DISTANCE
    return moved.current
  }
}
