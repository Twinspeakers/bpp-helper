export type BarcodeCategory = 'green' | 'plain' | 'misc'

export interface BoxDimensionsMm {
  L: number | null
  H: number | null
  W: number | null
}

export interface BarcodeReference {
  id: string
  label: string
  category: BarcodeCategory
  ean13: string
  dimensions: BoxDimensionsMm
  note?: string
}
