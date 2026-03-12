import { Suspense, lazy, useEffect, useMemo, useState, type DragEventHandler } from 'react'
import { createPortal } from 'react-dom'
import BarcodeCard from './components/BarcodeCard'
import { barcodeReferences } from './data/barcodeReferences'
import type { BarcodeCategory, BarcodeReference } from './types/barcode'
import type { PdfPaddingPreset } from './utils/exportBarcodePdf'

const LogoScene = lazy(() => import('./components/LogoScene'))
const PipLogoScene = lazy(() => import('./components/PipLogoScene'))
const SORT_MODE_STORAGE_KEY = 'bpp:sort-mode'
const MODIFIED_ORDER_STORAGE_KEY = 'bpp:modified-order'
const SMALL_DESKTOP_MIN_WIDTH = 768
const WIDE_DESKTOP_MIN_WIDTH = 1024

type SortMode = 'alphabetical' | 'category' | 'modified'
type DropPosition = 'before' | 'after'
type MoveDirection = 'up' | 'down' | 'left' | 'right'
type PdfExportMode = 'single' | 'selected'
type PdfPreviewItem = {
  id: string
  dataUrl: string
}
type DocumentPictureInPictureRequestOptions = {
  width?: number
  height?: number
  disallowReturnToOpener?: boolean
  preferInitialWindowPlacement?: boolean
}

type DocumentPictureInPictureApi = {
  requestWindow: (options?: DocumentPictureInPictureRequestOptions) => Promise<Window>
}

const categoryOrder: Record<BarcodeCategory, number> = {
  green: 0,
  plain: 1,
  misc: 2,
}

function getDocumentPictureInPictureApi(): DocumentPictureInPictureApi | null {
  if (typeof window === 'undefined') return null

  const hostWindow = window as Window & { documentPictureInPicture?: DocumentPictureInPictureApi }
  return hostWindow.documentPictureInPicture ?? null
}

function copyStylesToPiPWindow(pipWindow: Window): void {
  const pipDocument = pipWindow.document

  for (const styleNode of document.head.querySelectorAll('link[rel="stylesheet"], style')) {
    pipDocument.head.append(styleNode.cloneNode(true))
  }
}

function isSortMode(value: string | null): value is SortMode {
  return value === 'alphabetical' || value === 'category' || value === 'modified'
}

function reconcileOrder(savedOrder: string[], allIds: string[]): string[] {
  const idSet = new Set(allIds)
  const deduped = savedOrder.filter((id, index) => idSet.has(id) && savedOrder.indexOf(id) === index)
  const missing = allIds.filter((id) => !deduped.includes(id))
  return [...deduped, ...missing]
}

function reorderIds(
  currentOrder: string[],
  draggedId: string,
  targetId: string,
  position: DropPosition,
): string[] {
  if (draggedId === targetId) return currentOrder

  const fromIndex = currentOrder.indexOf(draggedId)
  const targetIndex = currentOrder.indexOf(targetId)
  if (fromIndex < 0 || targetIndex < 0) return currentOrder

  const next = [...currentOrder]
  next.splice(fromIndex, 1)

  const adjustedTargetIndex = next.indexOf(targetId)
  const insertIndex = position === 'before' ? adjustedTargetIndex : adjustedTargetIndex + 1
  next.splice(insertIndex, 0, draggedId)
  return next
}

function moveIdByDirection(
  currentOrder: string[],
  id: string,
  direction: MoveDirection,
  columnCount: number,
): string[] {
  const fromIndex = currentOrder.indexOf(id)
  if (fromIndex < 0) return currentOrder
  if (columnCount <= 0) return currentOrder

  const column = fromIndex % columnCount
  let targetIndex = fromIndex

  if (direction === 'up') {
    targetIndex = fromIndex - columnCount
  }

  if (direction === 'down') {
    targetIndex = fromIndex + columnCount
  }

  if (direction === 'left') {
    if (column === 0) return currentOrder
    targetIndex = fromIndex - 1
  }

  if (direction === 'right') {
    if (column === columnCount - 1) return currentOrder
    targetIndex = fromIndex + 1
  }

  if (targetIndex < 0 || targetIndex >= currentOrder.length) return currentOrder

  const next = [...currentOrder]
  const [movedId] = next.splice(fromIndex, 1)
  if (!movedId) return currentOrder
  next.splice(targetIndex, 0, movedId)
  return next
}

function App() {
  const allIds = useMemo(() => barcodeReferences.map((reference) => reference.id), [])
  const referenceById = useMemo(
    () => new Map(barcodeReferences.map((reference) => [reference.id, reference])),
    [],
  )

  const [sortMode, setSortMode] = useState<SortMode>(() => {
    const storedMode = window.localStorage.getItem(SORT_MODE_STORAGE_KEY)
    return isSortMode(storedMode) ? storedMode : 'category'
  })
  const [modifiedOrder, setModifiedOrder] = useState<string[]>(() => {
    const fallback = allIds
    const storedOrder = window.localStorage.getItem(MODIFIED_ORDER_STORAGE_KEY)
    if (!storedOrder) return fallback

    try {
      const parsed = JSON.parse(storedOrder)
      if (!Array.isArray(parsed)) return fallback
      const saved = parsed.filter((value): value is string => typeof value === 'string')
      return reconcileOrder(saved, allIds)
    } catch {
      return fallback
    }
  })
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [dropHint, setDropHint] = useState<{ id: string; position: DropPosition } | null>(null)
  const [activeCardId, setActiveCardId] = useState<string | null>(() =>
    sortMode === 'modified' ? modifiedOrder[0] ?? null : null,
  )
  const [isModifyMode, setIsModifyMode] = useState(false)
  const [alwaysOnTopWindow, setAlwaysOnTopWindow] = useState<Window | null>(null)
  const [alwaysOnTopStatus, setAlwaysOnTopStatus] = useState<string | null>(null)
  const [isPdfDialogOpen, setIsPdfDialogOpen] = useState(false)
  const [isPdfExporting, setIsPdfExporting] = useState(false)
  const [pdfExportError, setPdfExportError] = useState<string | null>(null)
  const [pdfExportMode, setPdfExportMode] = useState<PdfExportMode>('single')
  const [pdfSingleCardId, setPdfSingleCardId] = useState<string>(() => allIds[0] ?? '')
  const [pdfSelectedCardIds, setPdfSelectedCardIds] = useState<string[]>([])
  const [pdfQuantity, setPdfQuantity] = useState(1)
  const [pdfPaddingPreset, setPdfPaddingPreset] = useState<PdfPaddingPreset>('safe')
  const [pdfIncludeDimensions, setPdfIncludeDimensions] = useState(true)
  const [pdfIncludeNote, setPdfIncludeNote] = useState(false)
  const [isPdfPreviewLoading, setIsPdfPreviewLoading] = useState(false)
  const [pdfPreviewItems, setPdfPreviewItems] = useState<PdfPreviewItem[]>([])
  const [pdfPreviewError, setPdfPreviewError] = useState<string | null>(null)

  const reorderEnabled = sortMode === 'modified' && isModifyMode
  const alwaysOnTopSupported = useMemo(() => Boolean(getDocumentPictureInPictureApi()), [])

  const modifiedReferences = useMemo(
    () =>
      modifiedOrder
        .map((id) => referenceById.get(id))
        .filter((reference): reference is BarcodeReference => Boolean(reference)),
    [modifiedOrder, referenceById],
  )

  const displayedReferences = useMemo(() => {
    if (sortMode === 'alphabetical') {
      return [...barcodeReferences].sort((first, second) => first.label.localeCompare(second.label))
    }

    if (sortMode === 'category') {
      return [...barcodeReferences].sort((first, second) => {
        const categoryCompare = categoryOrder[first.category] - categoryOrder[second.category]
        return categoryCompare !== 0 ? categoryCompare : first.label.localeCompare(second.label)
      })
    }

    return modifiedReferences
  }, [sortMode, modifiedReferences])

  const pdfDropdownReferences = useMemo(
    () => [...barcodeReferences].sort((first, second) => first.label.localeCompare(second.label)),
    [],
  )

  const pdfPreviewReferences = useMemo(() => {
    if (!isPdfDialogOpen) return null

    if (pdfExportMode === 'single') {
      const singleReference =
        displayedReferences.find((reference) => reference.id === pdfSingleCardId) ?? null
      return singleReference ? [singleReference] : []
    }

    return pdfDropdownReferences.filter((reference) => pdfSelectedCardIds.includes(reference.id))
  }, [
    displayedReferences,
    isPdfDialogOpen,
    pdfDropdownReferences,
    pdfExportMode,
    pdfSelectedCardIds,
    pdfSingleCardId,
  ])

  useEffect(() => {
    window.localStorage.setItem(SORT_MODE_STORAGE_KEY, sortMode)
  }, [sortMode])

  useEffect(() => {
    window.localStorage.setItem(MODIFIED_ORDER_STORAGE_KEY, JSON.stringify(modifiedOrder))
  }, [modifiedOrder])

  useEffect(() => {
    setPdfSingleCardId((current) => {
      if (current && allIds.includes(current)) return current
      return allIds[0] ?? ''
    })
    setPdfSelectedCardIds((current) => {
      return current.filter((id) => allIds.includes(id))
    })
  }, [allIds])

  useEffect(() => {
    if (!reorderEnabled) return
    if (!activeCardId) return

    const handleKeyboardMove = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return

      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return
      }

      const key = event.key.toLowerCase()
      const gridColumnCount =
        window.innerWidth >= WIDE_DESKTOP_MIN_WIDTH
          ? 3
          : window.innerWidth >= SMALL_DESKTOP_MIN_WIDTH
            ? 2
            : 1
      const direction =
        gridColumnCount > 1
          ? ({ w: 'up', a: 'left', s: 'down', d: 'right' }[key] as MoveDirection | undefined)
          : ({ w: 'up', s: 'down' }[key] as MoveDirection | undefined)
      if (!direction) return

      event.preventDefault()
      setModifiedOrder((previous) =>
        moveIdByDirection(previous, activeCardId, direction, gridColumnCount),
      )
    }

    window.addEventListener('keydown', handleKeyboardMove)
    return () => window.removeEventListener('keydown', handleKeyboardMove)
  }, [reorderEnabled, activeCardId])

  useEffect(() => {
    if (!isPdfDialogOpen) return

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || isPdfExporting) return
      setIsPdfDialogOpen(false)
      setPdfExportError(null)
    }

    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [isPdfDialogOpen, isPdfExporting])

  useEffect(() => {
    if (!isPdfDialogOpen) {
      setIsPdfPreviewLoading(false)
      setPdfPreviewItems([])
      setPdfPreviewError(null)
      return
    }

    if (!pdfPreviewReferences || pdfPreviewReferences.length === 0) {
      setIsPdfPreviewLoading(false)
      setPdfPreviewItems([])
      setPdfPreviewError(null)
      return
    }

    let cancelled = false
    const timeout = window.setTimeout(async () => {
      try {
        setIsPdfPreviewLoading(true)
        setPdfPreviewError(null)
        const { buildBarcodePdfPreview } = await import('./utils/exportBarcodePdf')
        const previewItems: PdfPreviewItem[] = []

        for (const reference of pdfPreviewReferences) {
          const previewDataUrl = await buildBarcodePdfPreview({
            reference,
            paddingPreset: pdfPaddingPreset,
            includeDimensions: pdfIncludeDimensions,
            includeNote: pdfIncludeNote,
          })

          if (cancelled) return

          previewItems.push({
            id: reference.id,
            dataUrl: previewDataUrl,
          })
        }

        if (cancelled) return
        setPdfPreviewItems(previewItems)
      } catch (error) {
        if (cancelled) return
        const message = error instanceof Error ? error.message : 'Could not render preview.'
        setPdfPreviewError(message)
        setPdfPreviewItems([])
      } finally {
        if (!cancelled) {
          setIsPdfPreviewLoading(false)
        }
      }
    }, 90)

    return () => {
      cancelled = true
      window.clearTimeout(timeout)
    }
  }, [
    isPdfDialogOpen,
    pdfPreviewReferences,
    pdfPaddingPreset,
    pdfIncludeDimensions,
    pdfIncludeNote,
  ])

  useEffect(() => {
    if (!alwaysOnTopWindow) return

    const handleWindowClose = () => {
      setAlwaysOnTopWindow(null)
    }

    alwaysOnTopWindow.addEventListener('pagehide', handleWindowClose)
    alwaysOnTopWindow.addEventListener('beforeunload', handleWindowClose)

    return () => {
      alwaysOnTopWindow.removeEventListener('pagehide', handleWindowClose)
      alwaysOnTopWindow.removeEventListener('beforeunload', handleWindowClose)
    }
  }, [alwaysOnTopWindow])

  useEffect(
    () => () => {
      if (alwaysOnTopWindow && !alwaysOnTopWindow.closed) {
        alwaysOnTopWindow.close()
      }
    },
    [alwaysOnTopWindow],
  )

  const handleSortChange = (nextSortMode: SortMode) => {
    setSortMode(nextSortMode)

    if (nextSortMode !== 'modified') {
      setIsModifyMode(false)
    }

    setActiveCardId((current) => {
      if (nextSortMode !== 'modified' || !isModifyMode) return null
      return current && modifiedOrder.includes(current) ? current : (modifiedOrder[0] ?? null)
    })
    setDraggingId(null)
    setDropHint(null)
  }

  const handleModifyModeToggle = () => {
    if (sortMode !== 'modified') {
      setSortMode('modified')
    }

    setIsModifyMode((current) => {
      const next = !current

      if (next) {
        setActiveCardId((currentId) =>
          currentId && modifiedOrder.includes(currentId) ? currentId : (modifiedOrder[0] ?? null),
        )
      } else {
        setActiveCardId(null)
      }

      return next
    })

    setDraggingId(null)
    setDropHint(null)
  }

  const handleCardDragStart = (cardId: string): DragEventHandler<HTMLElement> => (event) => {
    if (!reorderEnabled) return

    setActiveCardId(cardId)
    setDraggingId(cardId)
    setDropHint(null)
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', cardId)
  }

  const handleCardDragOver = (cardId: string): DragEventHandler<HTMLElement> => (event) => {
    if (!reorderEnabled || !draggingId || draggingId === cardId) return

    event.preventDefault()

    const bounds = event.currentTarget.getBoundingClientRect()
    const nextPosition: DropPosition =
      event.clientY < bounds.top + bounds.height / 2 ? 'before' : 'after'

    setDropHint((current) =>
      current?.id === cardId && current.position === nextPosition
        ? current
        : { id: cardId, position: nextPosition },
    )

    event.dataTransfer.dropEffect = 'move'
  }

  const handleCardDrop = (cardId: string): DragEventHandler<HTMLElement> => (event) => {
    if (!reorderEnabled) return

    event.preventDefault()
    const droppedCardId = event.dataTransfer.getData('text/plain') || draggingId
    const dropPosition = dropHint?.id === cardId ? dropHint.position : 'after'

    if (!droppedCardId || droppedCardId === cardId) {
      setDraggingId(null)
      setDropHint(null)
      return
    }

    setModifiedOrder((previous) => reorderIds(previous, droppedCardId, cardId, dropPosition))
    setActiveCardId(droppedCardId)
    setDraggingId(null)
    setDropHint(null)
  }

  const handleCardDragEnd: DragEventHandler<HTMLElement> = () => {
    setDraggingId(null)
    setDropHint(null)
  }

  const closeAlwaysOnTopWindow = () => {
    if (alwaysOnTopWindow && !alwaysOnTopWindow.closed) {
      alwaysOnTopWindow.close()
    }
    setAlwaysOnTopWindow(null)
  }

  const handleAlwaysOnTopClick = async () => {
    if (alwaysOnTopWindow && !alwaysOnTopWindow.closed) {
      closeAlwaysOnTopWindow()
      return
    }

    const documentPictureInPicture = getDocumentPictureInPictureApi()
    if (!documentPictureInPicture) {
      setAlwaysOnTopStatus('Always on Top mini window is currently supported in Chrome or Edge.')
      return
    }

    try {
      const pipWindow = await documentPictureInPicture.requestWindow({
        width: 520,
        height: 760,
        preferInitialWindowPlacement: true,
      })

      pipWindow.document.head.replaceChildren()
      copyStylesToPiPWindow(pipWindow)
      pipWindow.document.title = 'Barcode Reference (Always On Top)'
      pipWindow.document.body.replaceChildren()
      pipWindow.document.body.className = 'bg-shell text-ink'
      pipWindow.document.body.style.margin = '0'
      pipWindow.focus()

      setAlwaysOnTopWindow(pipWindow)
      setAlwaysOnTopStatus(null)
    } catch {
      setAlwaysOnTopStatus('Could not open the Always on Top mini window.')
    }
  }

  const openPdfDialog = () => {
    setPdfExportError(null)
    setPdfIncludeDimensions(true)
    setPdfIncludeNote(false)
    setPdfSelectedCardIds([])
    setIsPdfPreviewLoading(false)
    setPdfPreviewItems([])
    setPdfPreviewError(null)
    setIsPdfDialogOpen(true)
  }

  const closePdfDialog = () => {
    if (isPdfExporting) return
    setIsPdfDialogOpen(false)
    setPdfExportError(null)
    setIsPdfPreviewLoading(false)
    setPdfPreviewItems([])
    setPdfPreviewError(null)
  }

  const togglePdfSelectedCard = (cardId: string) => {
    setPdfSelectedCardIds((current) =>
      current.includes(cardId) ? current.filter((id) => id !== cardId) : [...current, cardId],
    )
  }

  const selectAllDisplayedCardsForPdf = () => {
    setPdfSelectedCardIds(pdfDropdownReferences.map((reference) => reference.id))
  }

  const clearPdfSelection = () => {
    setPdfSelectedCardIds([])
  }

  const handlePdfExport = async () => {
    setPdfExportError(null)

    const referencesToExport =
      pdfExportMode === 'single'
        ? displayedReferences.filter((reference) => reference.id === pdfSingleCardId)
        : pdfDropdownReferences.filter((reference) => pdfSelectedCardIds.includes(reference.id))

    if (referencesToExport.length === 0) {
      setPdfExportError('Choose at least one card to export.')
      return
    }

    try {
      setIsPdfExporting(true)
      const { exportBarcodeCardsPdf } = await import('./utils/exportBarcodePdf')
      await exportBarcodeCardsPdf({
        references: referencesToExport,
        quantity: pdfQuantity,
        paddingPreset: pdfPaddingPreset,
        includeDimensions: pdfIncludeDimensions,
        includeNote: pdfIncludeNote,
      })
      setIsPdfDialogOpen(false)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not export PDF.'
      setPdfExportError(message)
    } finally {
      setIsPdfExporting(false)
    }
  }

  const alwaysOnTopPortal =
    alwaysOnTopWindow && !alwaysOnTopWindow.closed
      ? createPortal(
          <div className="min-h-screen bg-shell text-ink">
            <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 px-3 py-2 backdrop-blur">
              <div className="flex items-start gap-3">
                <div className="relative h-24 w-1/2 overflow-hidden rounded-xl bg-white">
                  <Suspense fallback={<div className="h-full w-full" />}>
                    <PipLogoScene />
                  </Suspense>
                </div>
                <div className="ml-auto flex h-24 items-start">
                  <button
                    type="button"
                    onClick={closeAlwaysOnTopWindow}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-700 transition-colors hover:border-slate-400"
                  >
                    Close
                  </button>
                </div>
              </div>
            </header>
            <main className="p-3">
              <div className="grid grid-cols-1 gap-3">
                {displayedReferences.map((reference) => (
                  <BarcodeCard
                    key={`always-on-top-${reference.id}`}
                    reference={reference}
                  />
                ))}
              </div>
            </main>
          </div>,
          alwaysOnTopWindow.document.body,
        )
      : null
  const alwaysOnTopHint = alwaysOnTopSupported
    ? alwaysOnTopStatus
    : 'Always on Top mini window is currently supported in Chrome or Edge.'

  return (
    <div className="relative min-h-screen overflow-hidden bg-shell text-ink">
      <main className="relative mx-auto flex w-full max-w-6xl flex-col gap-12 px-4 pt-8 pb-16 sm:px-8 sm:pt-10 sm:pb-24 lg:gap-14 lg:pb-28">
        <header className="flex w-full flex-col items-center text-center">
          <div className="relative h-44 w-full sm:h-56 md:h-64 lg:h-72">
            <Suspense fallback={<div className="h-full w-full" />}>
              <LogoScene />
            </Suspense>
          </div>
        </header>

        <section aria-label="Barcode references">
          <div className="mb-4 flex flex-wrap items-center justify-end gap-2">
            <label
              htmlFor="sort-order"
              className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500"
            >
              Sort
            </label>
            <div className="relative w-40">
              <select
                id="sort-order"
                value={sortMode}
                onChange={(event) => handleSortChange(event.target.value as SortMode)}
                className="w-full appearance-none rounded-xl border border-slate-300 bg-white px-3 py-1.5 pr-8 text-xs font-medium uppercase tracking-[0.08em] text-slate-700 shadow-sm outline-none transition-colors focus:border-tag-green"
              >
                <option value="alphabetical">Alphabetical</option>
                <option value="category">Category</option>
                <option value="modified">Modified</option>
              </select>
              <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-[10px] text-slate-500">
                v
              </span>
            </div>
            <button
              type="button"
              onClick={handleModifyModeToggle}
              aria-label={isModifyMode ? 'Disable modify mode' : 'Enable modify mode'}
              title={isModifyMode ? 'Disable Modify Mode' : 'Enable Modify Mode'}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border shadow-sm transition-colors focus:outline-none focus:ring-2 focus:ring-[#c1e803]/55 focus:ring-offset-2 focus:ring-offset-shell ${
                isModifyMode
                  ? 'border-[#8cab00] bg-[#c1e803] text-[#173f24]'
                  : 'border-[#9fb648] bg-[#c1e803] text-[#1f4f2e] hover:border-[#8cab00]'
              }`}
            >
              <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                className="h-3.5 w-3.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M6 4v8" />
                <path d="M18 12v8" />
                <path d="M12 8v12" />
                <circle cx="6" cy="15" r="2" fill="currentColor" stroke="none" />
                <circle cx="12" cy="4" r="2" fill="currentColor" stroke="none" />
                <circle cx="18" cy="9" r="2" fill="currentColor" stroke="none" />
              </svg>
            </button>

            <button
              type="button"
              onClick={openPdfDialog}
              aria-label="Open export PDF dialog"
              title="Export PDF"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 shadow-sm transition-colors hover:border-slate-400 hover:text-slate-800 focus:outline-none focus:ring-2 focus:ring-tag-green/35 focus:ring-offset-2 focus:ring-offset-shell"
            >
              <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M14 3H8a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V9Z" />
                <path d="M14 3v6h6" />
                <path d="M12 12v6" />
                <path d="m9.5 15.5 2.5 2.5 2.5-2.5" />
              </svg>
            </button>

            <button
              type="button"
              onClick={handleAlwaysOnTopClick}
              aria-label={
                alwaysOnTopWindow && !alwaysOnTopWindow.closed
                  ? 'Close always-on-top mini window'
                  : 'Open always-on-top mini window'
              }
              title={
                alwaysOnTopWindow && !alwaysOnTopWindow.closed
                  ? 'Close Always on Top'
                  : 'Open Always on Top'
              }
              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#1a5d2f] bg-[#206d37] text-white shadow-sm transition-colors hover:bg-[#1a5d2f] focus:outline-none focus:ring-2 focus:ring-[#206d37]/35 focus:ring-offset-2 focus:ring-offset-shell ${
                alwaysOnTopWindow && !alwaysOnTopWindow.closed ? 'ring-2 ring-white/55' : ''
              }`}
            >
              <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M8 3h8l-1.4 5.2 3.5 3.5H5.9l3.5-3.5L8 3Z" />
                <path d="M12 12v9" />
              </svg>
            </button>
          </div>

          {alwaysOnTopHint ? (
            <p className="mb-3 text-xs text-slate-500">{alwaysOnTopHint}</p>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:gap-6 md:grid-cols-2 md:gap-4 lg:grid-cols-3 lg:gap-4">
            {displayedReferences.map((reference) => (
              <BarcodeCard
                key={reference.id}
                reference={reference}
                reorderEnabled={reorderEnabled}
                isActive={reorderEnabled && activeCardId === reference.id}
                isDragging={reorderEnabled && draggingId === reference.id}
                isDropTarget={
                  reorderEnabled &&
                  Boolean(dropHint?.id === reference.id && draggingId !== reference.id)
                }
                dropPosition={dropHint?.id === reference.id ? dropHint.position : null}
                onSelect={() => setActiveCardId(reference.id)}
                onDragStart={handleCardDragStart(reference.id)}
                onDragOver={handleCardDragOver(reference.id)}
                onDrop={handleCardDrop(reference.id)}
                onDragEnd={handleCardDragEnd}
              />
            ))}
          </div>
        </section>

        {isPdfDialogOpen ? (
          <div
            className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/45 p-4"
            onPointerDown={(event) => {
              if (event.target !== event.currentTarget) return
              closePdfDialog()
            }}
            onContextMenu={(event) => {
              if (event.target !== event.currentTarget) return
              event.preventDefault()
              closePdfDialog()
            }}
          >
            <div className="w-full max-w-6xl rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6">
              <div className="relative z-20 mb-4">
                <h2 className="text-lg font-semibold text-ink sm:text-xl">Export Labels</h2>
              </div>

              <div className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(340px,0.9fr)]">
                <div className="flex h-full flex-col justify-center gap-6">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPdfExportMode('single')}
                      className={`rounded-lg border px-3 py-2 text-xs font-semibold uppercase tracking-[0.08em] transition-colors ${
                        pdfExportMode === 'single'
                          ? 'border-tag-green bg-tag-green text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400'
                      }`}
                    >
                      Single Label
                    </button>
                    <button
                      type="button"
                      onClick={() => setPdfExportMode('selected')}
                      className={`rounded-lg border px-3 py-2 text-xs font-semibold uppercase tracking-[0.08em] transition-colors ${
                        pdfExportMode === 'selected'
                          ? 'border-tag-green bg-tag-green text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400'
                      }`}
                    >
                      Multiple
                    </button>
                  </div>

                  {pdfExportMode === 'single' ? (
                    <div className="space-y-1">
                      <label
                        htmlFor="pdf-single-card"
                        className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500"
                      >
                        Label
                      </label>
                      <select
                        id="pdf-single-card"
                        value={pdfSingleCardId}
                        onChange={(event) => setPdfSingleCardId(event.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none transition-colors focus:border-tag-green"
                      >
                        {pdfDropdownReferences.map((reference) => (
                          <option key={`pdf-single-${reference.id}`} value={reference.id}>
                            {reference.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="mb-2 flex items-center justify-between gap-3">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                          Selected Cards ({pdfDropdownReferences.filter((reference) => pdfSelectedCardIds.includes(reference.id)).length})
                        </p>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={selectAllDisplayedCardsForPdf}
                            className="rounded-md border border-slate-300 px-2 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:border-slate-400"
                          >
                            Select all
                          </button>
                          <button
                            type="button"
                            onClick={clearPdfSelection}
                            className="rounded-md border border-slate-300 px-2 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:border-slate-400"
                          >
                            Clear
                          </button>
                        </div>
                      </div>
                      <div className="max-h-40 overflow-y-auto rounded-xl border border-slate-200 p-2">
                        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                          {pdfDropdownReferences.map((reference) => (
                            <label
                              key={`pdf-select-${reference.id}`}
                              className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm text-slate-700 transition-colors hover:bg-slate-50"
                            >
                              <input
                                type="checkbox"
                                checked={pdfSelectedCardIds.includes(reference.id)}
                                onChange={() => togglePdfSelectedCard(reference.id)}
                                className="h-4 w-4 accent-tag-green"
                              />
                              <span>{reference.label}</span>
                            </label>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <label className="block">
                      <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                        Quantity
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={50}
                        value={pdfQuantity}
                        onChange={(event) => {
                          const parsed = Number.parseInt(event.target.value, 10)
                          setPdfQuantity(Number.isFinite(parsed) ? Math.min(50, Math.max(1, parsed)) : 1)
                        }}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none transition-colors focus:border-tag-green"
                      />
                    </label>

                    <label className="block sm:col-span-2">
                      <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                        Safe Padding
                      </span>
                      <select
                        value={pdfPaddingPreset}
                        onChange={(event) => setPdfPaddingPreset(event.target.value as PdfPaddingPreset)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none transition-colors focus:border-tag-green"
                      >
                        <option value="tight">Tight (3mm)</option>
                        <option value="safe">Safe (5mm)</option>
                        <option value="extra-safe">Extra-safe (7mm)</option>
                      </select>
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        checked={pdfIncludeDimensions}
                        onChange={(event) => setPdfIncludeDimensions(event.target.checked)}
                        className="h-4 w-4 accent-tag-green"
                      />
                      Include dimensions
                    </label>
                    <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        checked={pdfIncludeNote}
                        onChange={(event) => setPdfIncludeNote(event.target.checked)}
                        className="h-4 w-4 accent-tag-green"
                      />
                      Include notes
                    </label>
                  </div>

                  {pdfExportError ? (
                    <p className="text-sm text-red-600">{pdfExportError}</p>
                  ) : null}

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={closePdfDialog}
                      disabled={isPdfExporting}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold uppercase tracking-[0.08em] text-slate-700 transition-colors hover:border-slate-400 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handlePdfExport}
                      disabled={isPdfExporting}
                      className="rounded-lg border border-tag-green bg-tag-green px-3 py-2 text-xs font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:border-[#1a5d2f] hover:bg-[#1a5d2f] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isPdfExporting ? 'Exporting...' : 'Export PDF'}
                    </button>
                  </div>
                </div>

                <aside>
                  <div className="relative aspect-[148/105] w-full">
                    {pdfExportMode === 'selected' ? (
                      <div className="h-full space-y-3 overflow-y-auto pr-1">
                        {pdfPreviewItems.map((item) => (
                          <div
                            key={`pdf-preview-${item.id}`}
                            className={`aspect-[148/105] w-full overflow-hidden transition-opacity ${
                              isPdfPreviewLoading ? 'opacity-80' : 'opacity-100'
                            }`}
                          >
                            <img
                              src={item.dataUrl}
                              alt="PDF page preview"
                              className="h-full w-full object-contain"
                            />
                          </div>
                        ))}

                        {!isPdfPreviewLoading &&
                        !pdfPreviewError &&
                        pdfPreviewItems.length === 0 ? (
                          <p className="text-center text-xs text-slate-500">Select labels to preview.</p>
                        ) : null}
                      </div>
                    ) : (
                      <div className="h-full overflow-y-auto pr-1">
                        {pdfPreviewItems[0] ? (
                          <div
                            className={`aspect-[148/105] w-full overflow-hidden transition-opacity ${
                              isPdfPreviewLoading ? 'opacity-80' : 'opacity-100'
                            }`}
                          >
                            <img
                              src={pdfPreviewItems[0].dataUrl}
                              alt="PDF page preview"
                              className="h-full w-full object-contain"
                            />
                          </div>
                        ) : null}
                      </div>
                    )}

                    {pdfPreviewError ? (
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-3 text-center text-xs text-red-600">
                        {pdfPreviewError}
                      </div>
                    ) : null}
                  </div>
                </aside>
              </div>
            </div>
          </div>
        ) : null}

      </main>
      {alwaysOnTopPortal}
    </div>
  )
}

export default App
