import { useEffect, useMemo, useRef } from 'react'
import JsBarcode from 'jsbarcode'

interface BarcodeSvgProps {
  value: string
  className?: string
}

function ean13Error(value: string): string | null {
  if (!/^\d{13}$/.test(value)) return 'EAN-13 must be 13 digits'

  const digits = value.split('').map(Number)
  const checksumBase = digits
    .slice(0, 12)
    .reduce((sum, digit, index) => sum + digit * (index % 2 === 0 ? 1 : 3), 0)

  const checksum = (10 - (checksumBase % 10)) % 10
  return checksum === digits[12] ? null : 'Invalid EAN-13 checksum'
}

function BarcodeSvg({ value, className }: BarcodeSvgProps) {
  const svgRef = useRef<SVGSVGElement>(null)
  const errorText = useMemo(() => ean13Error(value), [value])

  useEffect(() => {
    if (!svgRef.current || errorText) return

    JsBarcode(svgRef.current, value, {
      format: 'EAN13',
      displayValue: false,
      background: '#ffffff',
      lineColor: '#0f1720',
      margin: 0,
      width: 2.05,
      height: 92,
    })
  }, [value, errorText])

  if (errorText) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
        {errorText}
      </div>
    )
  }

  return <svg ref={svgRef} className={className} role="img" aria-label={`Barcode ${value}`} />
}

export default BarcodeSvg
