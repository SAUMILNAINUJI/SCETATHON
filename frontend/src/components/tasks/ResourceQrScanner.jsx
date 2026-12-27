import { useEffect, useId, useRef } from 'react'
import { Html5QrcodeScanner } from 'html5-qrcode'

export default function ResourceQrScanner({ onScan }) {
  const containerRef = useRef(null)
  const onScanRef = useRef(onScan)
  const scannerId = useId().replaceAll(':', '')

  useEffect(() => {
    onScanRef.current = onScan
  }, [onScan])

  useEffect(() => {
    if (!containerRef.current) return undefined
    const scanner = new Html5QrcodeScanner(
      scannerId,
      { fps: 8, qrbox: { width: 230, height: 230 }, aspectRatio: 1 },
      false,
    )
    let delivered = false
    scanner.render((decodedText) => {
      if (delivered) return
      delivered = true
      onScanRef.current(decodedText)
    }, () => {})

    return () => {
      scanner.clear().catch((error) => console.error('Unable to stop the resource QR scanner.', error))
    }
  }, [scannerId])

  return <div className="resource-qr-scanner" id={scannerId} ref={containerRef} />
}
