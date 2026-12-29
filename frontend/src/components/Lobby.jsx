import { useState } from 'react'
import { formatEther, parseEther } from 'ethers'
import { IS_PUBLIC_NETWORK, STATUS, STATUS_LABEL, ZERO_ADDRESS, sameAddress } from '../lib/caro'
import TopPlayers from './TopPlayers'

// Faucet Sepolia chỉ cho ít ETH mỗi ngày nên mức cược gợi ý nhỏ hơn
const QUICK_BETS = IS_PUBLIC_NETWORK ? ['0.005', '0.01', '0.02', '0.05'] : ['0.01', '0.05', '0.1', '0.5']
const DEFAULT_BET = IS_PUBLIC_NETWORK ? '0.01' : '0.05'

/** Số tiền cược (wei), hoặc null nếu để trống, bằng 0 hay sai định dạng. */
function parseBet(text) {
  try {
    const wei = parseEther(text)
    return wei > 0n ? wei : null
  } catch {
    return null
  }
}

/** Một dòng trong danh sách phòng chơi hoặc lịch sử trận. */
function RoomItem({ g, me, nameOf, busy, onJoin, onCancel, onOpen }) {
  const isX = sameAddress(g.playerX, me)
  const mine = isX || sameAddress(g.playerO, me)
  const waiting = g.status === STATUS.Waiting
  const finished = g.status === STATUS.Finished
  const label = (addr) => (sameAddress(addr, me) ? 'Bạn' : nameOf(addr))
  return (
    <div className={`bt-live-item ${mine ? 'is-mine' : ''}`}>
      <div className="bt-live-marks">
        <span className="bt-mini m1">X</span>
        <span className={`bt-mini ${waiting ? 'is-empty' : 'm2'}`}>{waiting ? '?' : 'O'}</span>
      </div>
      <div className="bt-live-info">
        <b>
          #{g.id} · {label(g.playerX)}
          {!waiting && ` vs ${label(g.playerO)}`}
        </b>
        <span>
          <em className={`bt-status s${g.status}`}>
            {!finished ? STATUS_LABEL[g.status] : g.winner === ZERO_ADDRESS ? '🤝 Hoà' : `🏆 ${label(g.winner)} thắng`}
          </em>{' '}
          · Cược {formatEther(g.betAmount)} ETH
        </span>
      </div>
      {waiting && isX && (
        <button className="bt-live-btn is-cancel" onClick={() => onCancel(g.id)} disabled={busy}>
          Huỷ
        </button>
      )}
      {waiting && !isX && (
        <button className="bt-live-btn is-join" onClick={() => onJoin(g)} disabled={!me || busy}>
          🪑 Vào
        </button>
      )}
      {!waiting && (
        <button className="bt-live-btn" onClick={() => onOpen(g.id)}>
          {mine && g.status === STATUS.Playing ? '🎮 Chơi' : '👀 Xem'}
        </button>
      )}
    </div>
  )
}

export default function Lobby({ games, me, nameOf, busy, quick, onCreate, onJoin, onCancel, onOpen, onOpenBot, onOpenQuick, onShowLeaderboard, rankingAddress }) {
  const [bet, setBet] = useState(DEFAULT_BET)
  const betWei = parseBet(bet)

  function create(e) {
    e.preventDefault()
    if (betWei != null) onCreate(betWei)
  }

  const rooms = games.filter((g) => g.status === STATUS.Waiting || g.status === STATUS.Playing)
  const history = games.filter((g) => g.status === STATUS.Finished)
  const openCount = rooms.filter((g) => g.status === STATUS.Waiting).length
  const roomItem = (g) => (
    <RoomItem key={g.id} g={g} me={me} nameOf={nameOf} busy={busy} onJoin={onJoin} onCancel={onCancel} onOpen={onOpen} />
  )

  return (
    <div className="bt-lobby">
      <div className="bt-logo">
        <div className="bt-logo-globe">❌⭕</div>
        <div className="bt-logo-main">CỜ CARO</div>
        <div className="bt-logo-sub">ĐẶT CƯỢC</div>
      </div>

      <div className="bt-sheet">
        <p className="bt-tagline">
          Đặt cược ETH, ai có <b>5 quân liên tiếp</b> trước là thắng. Smart contract giữ tiền cược và tự trả thưởng.
        </p>

        <form className="bt-create" onSubmit={create}>
          <label htmlFor="bet">Tiền cược mỗi bên</label>
          <div className="bt-bet-input">
            <input
              id="bet"
              className="bt-input"
              type="number"
              min="0"
              step={IS_PUBLIC_NETWORK ? '0.001' : '0.01'}
              value={bet}
              onChange={(e) => setBet(e.target.value)}
            />
            <span>ETH</span>
          </div>
          <div className="bt-chips">
            {QUICK_BETS.map((b) => (
              <button type="button" key={b} className={`bt-chip ${bet === b ? 'is-on' : ''}`} onClick={() => setBet(b)}>
                {b}
              </button>
            ))}
          </div>
          <button className="bt-cta" type="submit" disabled={!me || busy || betWei == null}>
            TẠO PHÒNG
          </button>
          <p className="bt-muted">
            {me ? `Ví game thiếu tiền thì phần còn thiếu được nạp từ ${quick ? 'ví chơi nhanh' : 'MetaMask'} trong cùng giao dịch.` : 'Kết nối ví MetaMask ở góc trên để chơi.'}
          </p>
        </form>

        <div className="bt-modes">
          <button type="button" className="bt-mode" onClick={onOpenBot}>
            <b>🤖 Chơi với máy</b>
            <small>5 bậc, không cược, không cần ví</small>
          </button>
          <button type="button" className={`bt-mode ${quick ? 'is-on' : ''}`} onClick={onOpenQuick}>
            <b>⚡ Chơi nhanh: {quick ? 'bật' : 'tắt'}</b>
            <small>Cược không cần xác nhận MetaMask</small>
          </button>
        </div>

        <TopPlayers me={rankingAddress} onShowAll={onShowLeaderboard} />

        <div className="bt-live">
          <div className="bt-live-head">
            <span className="bt-live-dot" /> Phòng chơi
            {openCount > 0 && <span className="bt-live-count">{openCount} đang chờ</span>}
          </div>
          {rooms.length === 0 ? (
            <p className="bt-live-empty">Chưa có phòng nào đang mở. Hãy tạo phòng để chơi!</p>
          ) : (
            <div className="bt-live-list">
              {rooms.map(roomItem)}
            </div>
          )}
        </div>

        {history.length > 0 && (
          <div className="bt-live">
            <div className="bt-live-head">🕘 Lịch sử trận</div>
            <div className="bt-live-list">{history.map(roomItem)}</div>
          </div>
        )}
      </div>
    </div>
  )
}
