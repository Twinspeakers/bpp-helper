import BarcodeSvg from './BarcodeSvg'
import type { BarcodeCategory, BarcodeReference } from '../types/barcode'
import type { DragEventHandler } from 'react'

interface BarcodeCardProps {
  reference: BarcodeReference
  reorderEnabled?: boolean
  isActive?: boolean
  isDragging?: boolean
  isDropTarget?: boolean
  dropPosition?: 'before' | 'after' | null
  onSelect?: () => void
  onDragStart?: DragEventHandler<HTMLElement>
  onDragOver?: DragEventHandler<HTMLElement>
  onDrop?: DragEventHandler<HTMLElement>
  onDragEnd?: DragEventHandler<HTMLElement>
}

const categoryStyles: Record<BarcodeCategory, string> = {
  green: 'bg-tag-green text-white border-tag-green',
  plain: 'bg-tag-plain text-white border-tag-plain',
  misc: 'bg-white text-ink border-slate-300',
}

function toMmLabel(value: number | null): string {
  return value === null ? '--' : `${value}`
}

function BarcodeCard({
  reference,
  reorderEnabled = false,
  isActive = false,
  isDragging = false,
  isDropTarget = false,
  dropPosition = null,
  onSelect,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
}: BarcodeCardProps) {
  const categoryClassName = categoryStyles[reference.category]
  const reorderClassName = reorderEnabled
    ? 'cursor-grab select-none transition-transform duration-200 hover:-translate-y-0.5 active:cursor-grabbing'
    : ''
  const activeClassName = isActive
    ? 'border-tag-green/65 ring-2 ring-tag-green/35 ring-offset-2 ring-offset-shell shadow-[0_18px_34px_-28px_rgba(31,122,83,0.8)]'
    : ''
  const draggingClassName = isDragging ? 'scale-[0.985] opacity-70 shadow-none' : ''
  const dropTargetClassName = isDropTarget ? 'ring-2 ring-tag-green/35 ring-offset-2 ring-offset-shell' : ''

  return (
    <article
      className={`relative animate-rise rounded-3xl border border-slate-200 bg-white p-4 shadow-card sm:p-6 ${reorderClassName} ${activeClassName} ${draggingClassName} ${dropTargetClassName}`}
      style={{ animationDelay: '0.14s' }}
      draggable={reorderEnabled}
      aria-grabbed={reorderEnabled ? isDragging : undefined}
      tabIndex={reorderEnabled ? 0 : -1}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
      onClick={reorderEnabled ? onSelect : undefined}
      onFocus={reorderEnabled ? onSelect : undefined}
    >
      {isDropTarget && dropPosition ? (
        <div
          className={`pointer-events-none absolute left-4 right-4 h-1 rounded-full bg-tag-green/70 ${
            dropPosition === 'before' ? 'top-0' : 'bottom-0'
          }`}
        />
      ) : null}

      <header className="mb-3 flex items-start justify-between gap-3 sm:mb-5 sm:gap-4">
        <div>
          <h3 className="text-xl font-semibold tracking-tight text-ink sm:text-[1.85rem]">
            {reference.label}
          </h3>
          {reference.note ? (
            <p className="mt-1 text-xs text-slate-500 sm:text-sm">{reference.note}</p>
          ) : null}
        </div>
        <span
          className={`rounded-full border px-3 py-1 text-xs font-normal uppercase tracking-[0.18em] ${categoryClassName}`}
        >
          {reference.category}
        </span>
      </header>

      <div className="rounded-2xl border border-slate-200 bg-white px-3 py-3 sm:px-6 sm:py-6">
        <BarcodeSvg
          value={reference.ean13}
          className="mx-auto h-auto w-auto max-w-full sm:w-full sm:max-w-[450px]"
        />
      </div>

      <p className="sr-only">
        {reference.ean13}
      </p>

      <p className="mt-2 flex flex-wrap items-center justify-center gap-x-1.5 text-[11px] text-slate-500 sm:mt-3 sm:text-xs">
        <span className="inline-flex items-center gap-1 leading-none">
          <span className="text-[13px] font-bold leading-none text-slate-700 sm:text-sm">L</span>
          <span className="leading-none">{toMmLabel(reference.dimensions.L)}</span>
        </span>
        <span className="font-bold leading-none text-slate-500" aria-hidden="true">
          x
        </span>
        <span className="inline-flex items-center gap-1 leading-none">
          <span className="text-[13px] font-bold leading-none text-slate-700 sm:text-sm">H</span>
          <span className="leading-none">{toMmLabel(reference.dimensions.H)}</span>
        </span>
        <span className="font-bold leading-none text-slate-500" aria-hidden="true">
          x
        </span>
        <span className="inline-flex items-center gap-1 leading-none">
          <span className="text-[13px] font-bold leading-none text-slate-700 sm:text-sm">W</span>
          <span className="leading-none">{toMmLabel(reference.dimensions.W)}</span>
        </span>
      </p>
    </article>
  )
}

export default BarcodeCard
