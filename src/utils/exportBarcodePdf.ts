import JsBarcode from 'jsbarcode'
import { jsPDF } from 'jspdf'
import { toJpeg } from 'html-to-image'
import type { BarcodeCategory, BarcodeReference } from '../types/barcode'

export type PdfPaddingPreset = 'tight' | 'safe' | 'extra-safe'

export interface ExportBarcodePdfOptions {
  references: BarcodeReference[]
  quantity: number
  paddingPreset: PdfPaddingPreset
  includeDimensions: boolean
  includeNote: boolean
  fileName?: string
}

export interface BuildBarcodePdfPreviewOptions {
  reference: BarcodeReference
  paddingPreset: PdfPaddingPreset
  includeDimensions: boolean
  includeNote: boolean
}

const A6_WIDTH_MM = 148
const A6_HEIGHT_MM = 105
const PADDING_MM_BY_PRESET: Record<PdfPaddingPreset, number> = {
  tight: 3,
  safe: 5,
  'extra-safe': 7,
}

const RENDER_WIDTH_PX = 1520
const RENDER_HEIGHT_PX = 1080
const RENDER_ASPECT = RENDER_WIDTH_PX / RENDER_HEIGHT_PX
const PREVIEW_PIXELS_PER_MM = 10
const PREVIEW_PAGE_WIDTH_PX = Math.round(A6_WIDTH_MM * PREVIEW_PIXELS_PER_MM)
const PREVIEW_PAGE_HEIGHT_PX = Math.round(A6_HEIGHT_MM * PREVIEW_PIXELS_PER_MM)

type CategoryRenderStyle = {
  background: string
  color: string
  border: string
}

const CATEGORY_RENDER_STYLES: Record<BarcodeCategory, CategoryRenderStyle> = {
  green: {
    background: '#206d37',
    color: '#ffffff',
    border: '#206d37',
  },
  plain: {
    background: '#9c8b67',
    color: '#ffffff',
    border: '#9c8b67',
  },
  misc: {
    background: '#ffffff',
    color: '#0f172a',
    border: '#cbd5e1',
  },
}

function toDimensionLabel(value: number | null): string {
  return value === null ? '--' : `${value}`
}

function buildFileName(): string {
  const now = new Date()
  const yyyy = now.getFullYear()
  const mm = String(now.getMonth() + 1).padStart(2, '0')
  const dd = String(now.getDate()).padStart(2, '0')
  const hh = String(now.getHours()).padStart(2, '0')
  const min = String(now.getMinutes()).padStart(2, '0')
  return `barcode-labels-a6-${yyyy}${mm}${dd}-${hh}${min}.pdf`
}

function createLabelElement(reference: BarcodeReference, options: Pick<ExportBarcodePdfOptions, 'includeDimensions' | 'includeNote'>): HTMLElement {
  const host = document.createElement('div')
  host.style.width = `${RENDER_WIDTH_PX}px`
  host.style.height = `${RENDER_HEIGHT_PX}px`
  host.style.background = '#ffffff'
  host.style.boxSizing = 'border-box'
  host.style.padding = '34px'
  host.style.display = 'flex'
  host.style.fontFamily = '"Space Grotesk", "Segoe UI", Arial, sans-serif'
  host.style.color = '#0f172a'

  const card = document.createElement('section')
  card.style.width = '100%'
  card.style.height = '100%'
  card.style.display = 'flex'
  card.style.flexDirection = 'column'
  card.style.border = 'none'
  card.style.borderRadius = '34px'
  card.style.boxSizing = 'border-box'
  card.style.padding = '34px'
  card.style.background = '#ffffff'

  const header = document.createElement('header')
  header.style.display = 'flex'
  header.style.alignItems = 'flex-start'
  header.style.justifyContent = 'space-between'
  header.style.gap = '20px'
  header.style.marginBottom = '10px'

  const title = document.createElement('h1')
  title.textContent = reference.label
  title.style.margin = '0'
  title.style.fontSize = '98px'
  title.style.lineHeight = '0.96'
  title.style.letterSpacing = '-0.02em'
  title.style.fontWeight = '600'

  const category = document.createElement('span')
  const categoryStyle = CATEGORY_RENDER_STYLES[reference.category]
  category.textContent = reference.category
  category.style.padding = '12px 22px'
  category.style.fontSize = '32px'
  category.style.fontWeight = '400'
  category.style.letterSpacing = '0.1em'
  category.style.textTransform = 'uppercase'
  category.style.borderRadius = '999px'
  category.style.border = 'none'
  category.style.background = categoryStyle.background
  category.style.color = categoryStyle.color
  category.style.lineHeight = '1'

  header.append(title, category)

  const barcodeArea = document.createElement('div')
  barcodeArea.style.border = 'none'
  barcodeArea.style.borderRadius = '26px'
  barcodeArea.style.background = '#ffffff'
  barcodeArea.style.padding = '8px 4px 8px'
  barcodeArea.style.display = 'flex'
  barcodeArea.style.justifyContent = 'center'
  barcodeArea.style.alignItems = 'center'
  barcodeArea.style.flex = '1'
  barcodeArea.style.minHeight = '0'

  const barcodeSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  barcodeSvg.setAttribute('width', '1440')
  barcodeSvg.setAttribute('height', '531')
  barcodeSvg.style.width = '90%'
  barcodeSvg.style.maxWidth = '100%'
  barcodeSvg.style.height = '531px'
  barcodeSvg.style.display = 'block'

  JsBarcode(barcodeSvg, reference.ean13, {
    format: 'EAN13',
    displayValue: false,
    background: '#ffffff',
    lineColor: '#0f172a',
    margin: 0,
    width: 16.9,
    height: 531,
  })

  barcodeArea.appendChild(barcodeSvg)

  const footer = document.createElement('footer')
  footer.style.marginTop = '6px'
  footer.style.minHeight = '96px'
  footer.style.display = 'flex'
  footer.style.flexDirection = 'column'
  footer.style.justifyContent = 'flex-start'
  footer.style.gap = '10px'

  if (options.includeDimensions) {
    const dimensions = document.createElement('p')
    dimensions.style.margin = '0'
    dimensions.style.display = 'flex'
    dimensions.style.flexWrap = 'wrap'
    dimensions.style.alignItems = 'center'
    dimensions.style.justifyContent = 'center'
    dimensions.style.gap = '10px'
    dimensions.style.fontSize = '52px'
    dimensions.style.color = '#475569'

    dimensions.innerHTML =
      `<span style="font-weight:700;color:#334155">L</span> ${toDimensionLabel(reference.dimensions.L)} ` +
      `<span style="font-weight:700;color:#64748b">x</span> ` +
      `<span style="font-weight:700;color:#334155">H</span> ${toDimensionLabel(reference.dimensions.H)} ` +
      `<span style="font-weight:700;color:#64748b">x</span> ` +
      `<span style="font-weight:700;color:#334155">W</span> ${toDimensionLabel(reference.dimensions.W)}`
    footer.appendChild(dimensions)
  }

  if (options.includeNote && reference.note) {
    const note = document.createElement('p')
    note.textContent = reference.note
    note.style.margin = '0'
    note.style.textAlign = 'center'
    note.style.fontSize = '32px'
    note.style.color = '#64748b'
    footer.appendChild(note)
  }

  card.append(header, barcodeArea, footer)
  host.appendChild(card)
  return host
}

function buildQueue(references: BarcodeReference[], quantity: number): BarcodeReference[] {
  const queue: BarcodeReference[] = []
  for (const reference of references) {
    for (let count = 0; count < quantity; count += 1) {
      queue.push(reference)
    }
  }
  return queue
}

async function captureCardImage(reference: BarcodeReference, options: Pick<ExportBarcodePdfOptions, 'includeDimensions' | 'includeNote'>): Promise<string> {
  const element = createLabelElement(reference, options)
  const mount = document.createElement('div')
  mount.style.position = 'fixed'
  mount.style.left = '0'
  mount.style.top = '0'
  mount.style.width = '0'
  mount.style.height = '0'
  mount.style.overflow = 'hidden'
  mount.style.pointerEvents = 'none'
  mount.style.zIndex = '-1'
  mount.appendChild(element)
  document.body.appendChild(mount)

  try {
    if ('fonts' in document) {
      await document.fonts.ready
    }

    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 24)))
    })

    return await toJpeg(element, {
      cacheBust: true,
      pixelRatio: 2.4,
      quality: 0.98,
      backgroundColor: '#ffffff',
      width: RENDER_WIDTH_PX,
      height: RENDER_HEIGHT_PX,
      canvasWidth: RENDER_WIDTH_PX,
      canvasHeight: RENDER_HEIGHT_PX,
      style: {
        margin: '0',
        transform: 'none',
      },
    })
  } finally {
    mount.remove()
  }
}

function loadImageElement(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.decoding = 'async'
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Could not load preview image.'))
    image.src = dataUrl
  })
}

export async function buildBarcodePdfPreview(options: BuildBarcodePdfPreviewOptions): Promise<string> {
  const cardDataUrl = await captureCardImage(options.reference, {
    includeDimensions: options.includeDimensions,
    includeNote: options.includeNote,
  })

  const canvas = document.createElement('canvas')
  canvas.width = PREVIEW_PAGE_WIDTH_PX
  canvas.height = PREVIEW_PAGE_HEIGHT_PX

  const context = canvas.getContext('2d')
  if (!context) {
    throw new Error('Could not create preview canvas.')
  }

  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, PREVIEW_PAGE_WIDTH_PX, PREVIEW_PAGE_HEIGHT_PX)

  const paddingPx = PADDING_MM_BY_PRESET[options.paddingPreset] * PREVIEW_PIXELS_PER_MM
  const innerWidth = PREVIEW_PAGE_WIDTH_PX - paddingPx * 2
  const innerHeight = PREVIEW_PAGE_HEIGHT_PX - paddingPx * 2

  let renderWidth = innerWidth
  let renderHeight = renderWidth / RENDER_ASPECT
  if (renderHeight > innerHeight) {
    renderHeight = innerHeight
    renderWidth = renderHeight * RENDER_ASPECT
  }

  const x = (PREVIEW_PAGE_WIDTH_PX - renderWidth) / 2
  const y = (PREVIEW_PAGE_HEIGHT_PX - renderHeight) / 2
  const cardImage = await loadImageElement(cardDataUrl)
  context.drawImage(cardImage, x, y, renderWidth, renderHeight)
  return canvas.toDataURL('image/jpeg', 0.97)
}

export async function exportBarcodeCardsPdf(options: ExportBarcodePdfOptions): Promise<void> {
  const quantity = Math.max(1, Math.floor(options.quantity))
  const references = options.references.filter(Boolean)
  if (references.length === 0) {
    throw new Error('Select at least one card to export.')
  }

  const queue = buildQueue(references, quantity)
  const padding = PADDING_MM_BY_PRESET[options.paddingPreset]
  const pageWidth = A6_WIDTH_MM
  const pageHeight = A6_HEIGHT_MM
  const innerWidth = pageWidth - padding * 2
  const innerHeight = pageHeight - padding * 2

  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a6',
    compress: true,
  })

  for (let index = 0; index < queue.length; index += 1) {
    const reference = queue[index]
    const cardDataUrl = await captureCardImage(reference, options)
    if (index > 0) {
      pdf.addPage('a6', 'landscape')
    }

    let renderWidth = innerWidth
    let renderHeight = renderWidth / RENDER_ASPECT
    if (renderHeight > innerHeight) {
      renderHeight = innerHeight
      renderWidth = renderHeight * RENDER_ASPECT
    }

    const x = (pageWidth - renderWidth) / 2
    const y = (pageHeight - renderHeight) / 2
    pdf.addImage(cardDataUrl, 'JPEG', x, y, renderWidth, renderHeight, undefined, 'FAST')
  }

  pdf.save(options.fileName ?? buildFileName())
}
