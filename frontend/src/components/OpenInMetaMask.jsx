import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { metaMaskAppLink } from '../lib/caro'

const RENEW_MS = 4 * 60 * 1000 // mã chuyển phiên hết hạn sau 5 phút

/** Hiện khi bấm "Kết nối ví" trên điện thoại: ví chỉ dùng được trong trình duyệt của app MetaMask. */
export default function OpenInMetaMask({ hasQuickWallet, onClose }) {
  const [link, setLink] = useState(null)
  const [error, setError] = useState(null)

  // Lấy mã trước khi bấm: điện thoại chỉ mở app khi người dùng bấm thẳng vào link
  useEffect(() => {
    let closed = false
    const load = () =>
      api('/auth/handoff', { method: 'POST' })
        .then(({ code }) => {
          if (closed) return
          setLink(metaMaskAppLink(code))
          setError(null)
        })
        .catch((err) => {
          if (closed) return
          setLink(null)
          setError(err.message)
        })
    // Quay lại từ app khác: mã cũ có thể đã dùng hoặc hết hạn
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      setLink(null)
      load()
    }
    load()
    const id = setInterval(load, RENEW_MS)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      closed = true
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  return (
    <div className="bt-modal-backdrop" onClick={onClose}>
      <div className="bt-panel" onClick={(e) => e.stopPropagation()}>
        <div className="bt-panel-head">
          🦊 Mở bằng MetaMask
          <button className="bt-panel-close" onClick={onClose} aria-label="Đóng">
            ×
          </button>
        </div>
        <div className="bt-panel-body bt-rules">
          <p>
            Trên điện thoại, ví chỉ kết nối được trong <b>trình duyệt của app MetaMask</b>. Bấm nút dưới để mở trang này
            trong app, bạn không cần đăng nhập lại.
          </p>
          {link ? (
            <a className="bt-btn is-primary bt-install-btn" href={link}>
              Mở bằng MetaMask ↗
            </a>
          ) : (
            <button className="bt-btn is-primary" disabled>
              {error ? 'Chưa mở được MetaMask' : 'Đang chuẩn bị…'}
            </button>
          )}
          {error && <p className="bt-field-error">⚠️ {error}</p>}
          <ul>
            <li>
              Khi trang mở trong MetaMask, bấm <b>Kết nối ví</b> và chọn đồng ý.
            </li>
            <li>Chưa có app: nút trên sẽ dẫn tới trang tải MetaMask. Cài và tạo ví xong, quay lại đây bấm lần nữa.</li>
            <li>Không gửi link này cho người khác: ai mở link sẽ vào tài khoản của bạn.</li>
            {hasQuickWallet && (
              <li>
                Ví <b>Chơi nhanh</b> chỉ nằm trong trình duyệt này, không chuyển sang MetaMask. Tiền trong ví đó vẫn còn ở
                đây.
              </li>
            )}
          </ul>
        </div>
      </div>
    </div>
  )
}
