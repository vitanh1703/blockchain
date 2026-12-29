import { useEffect, useState } from 'react'
import { shortAddress } from '../lib/caro'

const COPIED_MS = 1500

/** Địa chỉ ví rút gọn; bấm vào để copy địa chỉ đầy đủ. */
export default function CopyAddress({ address }) {
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const id = setTimeout(() => setCopied(false), COPIED_MS)
    return () => clearTimeout(id)
  }, [copied])

  async function copy() {
    try {
      await navigator.clipboard.writeText(address)
      setCopied(true)
    } catch {
      // Trình duyệt chặn clipboard: hiện địa chỉ đầy đủ để copy bằng tay
      window.prompt('Copy địa chỉ ví:', address)
    }
  }

  return (
    <button type="button" className="bt-copy" onClick={copy} title={`Copy ${address}`}>
      <code>{shortAddress(address)}</code> <span aria-live="polite">{copied ? '✅ Đã copy' : '📋 Copy'}</span>
    </button>
  )
}
