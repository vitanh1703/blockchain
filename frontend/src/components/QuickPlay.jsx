import { useEffect, useState } from 'react'
import { formatEther, parseEther } from 'ethers'
import { FAUCET_URL, IS_PUBLIC_NETWORK, readContract, readProvider } from '../lib/caro'
import CopyAddress from './CopyAddress'

const AMOUNTS = IS_PUBLIC_NETWORK ? ['0.01', '0.03', '0.05'] : ['0.1', '0.5', '1']
const REFRESH_MS = 5000

const fmt = (wei) => (wei == null ? '…' : Number(formatEther(wei)).toFixed(5).replace(/\.?0+$/, '') || '0')

function parse(text) {
  try {
    const v = parseEther(text)
    return v > 0n ? v : null
  } catch {
    return null
  }
}

/** Hộp thoại quản lý ví chơi nhanh: bật/tắt, nạp từ MetaMask, rút hết về MetaMask. */
export default function QuickPlay({ wallet, enabled, busy, onEnable, onDisable, onFund, onSweep, onClose }) {
  const [amount, setAmount] = useState(AMOUNTS[1])
  const [balance, setBalance] = useState(null) // { eth, game }
  const address = wallet?.address
  const value = parse(amount)
  const empty = balance != null && balance.eth === 0n && balance.game === 0n

  useEffect(() => {
    if (!address) return
    let alive = true
    const load = () =>
      Promise.all([readProvider.getBalance(address), readContract.balances(address)])
        .then(([eth, game]) => alive && setBalance({ eth, game }))
        .catch(() => {}) // RPC lỗi tạm thời: giữ số cũ, lần sau đọc lại
    load()
    const id = setInterval(load, REFRESH_MS)
    return () => {
      alive = false
      clearInterval(id)
    }
  }, [address, busy])

  return (
    <div className="bt-modal-backdrop" onClick={onClose}>
      <div className="bt-panel" onClick={(e) => e.stopPropagation()}>
        <div className="bt-panel-head">
          ⚡ Chơi nhanh
          <button className="bt-panel-close" onClick={onClose} aria-label="Đóng">
            ✕
          </button>
        </div>
        <div className="bt-panel-body bt-panel-scroll">
          <p className="bt-quick-text">
            Trình duyệt tạo một <b>ví phụ</b> và tự ký giao dịch, nên bạn tạo phòng, vào phòng và nhận thưởng mà không phải
            xác nhận trong MetaMask. Chỉ lúc nạp tiền vào ví phụ mới cần MetaMask.
          </p>
          <p className="bt-field-error">
            ⚠️ Khoá của ví phụ nằm trong trình duyệt này. Xoá dữ liệu trình duyệt là mất tiền trong ví, nên chỉ nạp ít và rút
            về khi chơi xong.
          </p>

          {!wallet ? (
            <button className="bt-btn is-primary" onClick={onEnable} disabled={busy}>
              Tạo ví phụ và bật Chơi nhanh
            </button>
          ) : (
            <>
              <div className="bt-balance-row">
                Trạng thái <b>{enabled ? '⚡ Đang bật' : 'Đang tắt'}</b>
              </div>
              <div className="bt-balance-row">
                Địa chỉ ví phụ <CopyAddress address={address} />
              </div>
              <div className="bt-balance-row">
                ETH trong ví phụ <b>{fmt(balance?.eth)} ETH</b>
              </div>
              <div className="bt-balance-row">
                Số dư ví game <b>{fmt(balance?.game)} ETH</b>
              </div>

              <input
                className="bt-input"
                type="number"
                min="0"
                step="0.001"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                aria-label="Số ETH nạp vào ví phụ"
              />
              <div className="bt-chips">
                {AMOUNTS.map((a) => (
                  <button key={a} className={`bt-chip ${amount === a ? 'is-on' : ''}`} onClick={() => setAmount(a)}>
                    {a}
                  </button>
                ))}
              </div>
              <div className="bt-actions">
                <button className="bt-btn is-primary" onClick={() => onFund(value)} disabled={busy || value == null}>
                  🦊 Nạp từ MetaMask
                </button>
                <button className="bt-btn is-gold" onClick={onSweep} disabled={busy || balance == null || empty}>
                  Rút hết về MetaMask
                </button>
              </div>
              {IS_PUBLIC_NETWORK && (
                <p className="bt-muted">
                  Hoặc copy địa chỉ ví phụ rồi{' '}
                  <a href={FAUCET_URL} target="_blank" rel="noopener noreferrer">
                    xin ETH từ faucet
                  </a>{' '}
                  gửi thẳng vào đó.
                </p>
              )}
              <button className="bt-btn is-ghost" onClick={enabled ? onDisable : onEnable} disabled={busy}>
                {enabled ? 'Tắt Chơi nhanh' : '⚡ Bật Chơi nhanh'}
              </button>
              <p className="bt-muted">Ví phụ là một địa chỉ khác, nên thành tích trên bảng xếp hạng tính riêng với ví MetaMask.</p>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
