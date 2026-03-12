import type { BarcodeReference } from '../types/barcode'

export const barcodeReferences: BarcodeReference[] = [
  {
    id: 'box-d',
    label: 'D',
    category: 'green',
    ean13: '0750958744586',
    dimensions: { L: 32, H: 19, W: 24 },
  },
  {
    id: 'box-e',
    label: 'E',
    category: 'green',
    ean13: '0750958744593',
    dimensions: { L: 50, H: 20, W: 30 },
  },
  {
    id: 'box-g',
    label: 'G',
    category: 'green',
    ean13: '9300601000036',
    dimensions: { L: 59, H: 36, W: 24 },
  },
  {
    id: 'box-j',
    label: 'J',
    category: 'green',
    ean13: '0789219674140',
    dimensions: { L: null, H: null, W: null },
  },
  {
    id: 'box-plain-d',
    label: 'Plain D',
    category: 'plain',
    ean13: '0750958744463',
    dimensions: { L: 32, H: 19, W: 24 },
  },
  {
    id: 'box-plain-e',
    label: 'Plain E',
    category: 'plain',
    ean13: '0750958744470',
    dimensions: { L: 50, H: 20, W: 30 },
  },
  {
    id: 'satchel',
    label: 'Satchel',
    category: 'misc',
    ean13: '0750958744470',
    dimensions: { L: 50, H: 20, W: 30 },
  },
]
