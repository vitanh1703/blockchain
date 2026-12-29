import { useEffect, useRef, useState } from 'react'
import confetti from 'canvas-confetti'
import { SIZE, findWinningLine } from '../lib/caro'
import { BOT_LEVELS } from '../lib/bot'
import Board from './Board'

const MIN_THINK_MS = 350 // máy đi ngay lập tức thì khó thấy nước vừa đánh
const emptyBoard = () => new Array(SIZE * SIZE).fill(0)
const COLORS = { 1: 'var(--bt-x)', 2: 'var(--bt-o)' }

function Side({ mark, name, note, active, lost, right }) {
  return (
    <div
      className={`bt-player ${right ? 'is-right' : ''} ${active ? 'is-turn' : ''} ${lost ? 'is-lost' : ''}`}
      style={{ '--pc': COLORS[mark] }}
    >
      <div className="bt-player-avatar">{mark === 1 ? 'X' : 'O'}</div>
      <div className="bt-player-info">
        <div className="bt-player-name">{name}</div>
        <div className="bt-player-cash">{note}</div>
      </div>
    </div>
  )
}

/** Chơi với máy: không cược, không cần ví, không ghi lên blockchain hay bảng xếp hạng. */
export default function BotGame({ onBack }) {
  const [levelId, setLevelId] = useState(2)
  const [myMark, setMyMark] = useState(1) // X luôn đi trước
  const [started, setStarted] = useState(false)
  const [cells, setCells] = useState(emptyBoard)
  const [lastMove, setLastMove] = useState(null)
  const [failed, setFailed] = useState(false)
  const workerRef = useRef(null)
  const requestRef = useRef(0)

  const level = BOT_LEVELS[levelId - 1]
  const botMark = 3 - myMark
  const moveCount = cells.reduce((n, c) => n + (c !== 0), 0)
  const turn = moveCount % 2 === 0 ? 1 : 2
  const winLine = moveCount ? findWinningLine(cells, 3 - turn) : new Set()
  const winner = winLine.size ? 3 - turn : 0
  const over = winner !== 0 || moveCount === cells.length
  const botTurn = started && !over && turn === botMark
  const iWon = winner === myMark

  useEffect(() => {
    const worker = new Worker(new URL('../lib/bot.worker.js', import.meta.url), { type: 'module' })
    workerRef.current = worker
    return () => worker.terminate()
  }, [])

  // Đến lượt máy: nhờ worker tính, bỏ qua kết quả của ván cũ (đã bấm ván mới)
  useEffect(() => {
    if (!botTurn) return
    const worker = workerRef.current
    const id = ++requestRef.current
    const startedAt = Date.now()
    let timer
    const onMessage = ({ data }) => {
      if (data.id !== id) return
      timer = setTimeout(
        () => {
          setCells((prev) => prev.map((c, i) => (i === data.move ? botMark : c)))
          setLastMove(data.move)
        },
        Math.max(0, MIN_THINK_MS - (Date.now() - startedAt)),
      )
    }
    const onError = () => setFailed(true)
    worker.addEventListener('message', onMessage)
    worker.addEventListener('error', onError)
    worker.postMessage({ id, cells, mark: botMark, level: levelId })
    return () => {
      clearTimeout(timer)
      worker.removeEventListener('message', onMessage)
      worker.removeEventListener('error', onError)
    }
  }, [botTurn, cells, botMark, levelId])

  useEffect(() => {
    if (iWon) confetti({ particleCount: 180, spread: 100, origin: { y: 0.6 }, disableForReducedMotion: true })
  }, [iWon])

  function play(x, y) {
    const idx = y * SIZE + x
    setCells((prev) => prev.map((c, i) => (i === idx ? myMark : c)))
    setLastMove(idx)
  }

  function start() {
    setCells(emptyBoard())
    setLastMove(null)
    setStarted(true)
  }

  if (!started) {
    return (
      <div className="bt-sheet bt-bot-setup">
        <h2>🤖 Chơi với máy</h2>
        <p className="bt-tagline">Không cược, không cần ví, không tính vào bảng xếp hạng. Chọn độ khó:</p>
        <div className="bt-bot-levels" role="radiogroup" aria-label="Độ khó">
          {BOT_LEVELS.map((l) => (
            <button
              key={l.id}
              type="button"
              role="radio"
              aria-checked={l.id === levelId}
              className={`bt-bot-level ${l.id === levelId ? 'is-on' : ''}`}
              onClick={() => setLevelId(l.id)}
            >
              <span className="bt-bot-icon">{l.icon}</span>
              <span>
                <b>
                  Bậc {l.id} · {l.name}
                </b>
                <small>{l.hint}</small>
              </span>
            </button>
          ))}
        </div>
        <div className="bt-tabs">
          <button type="button" className={myMark === 1 ? 'is-active' : ''} onClick={() => setMyMark(1)}>
            Bạn đi trước (X)
          </button>
          <button type="button" className={myMark === 2 ? 'is-active' : ''} onClick={() => setMyMark(2)}>
            Máy đi trước (X)
          </button>
        </div>
        <button type="button" className="bt-cta" onClick={start}>
          BẮT ĐẦU
        </button>
        <button type="button" className="bt-btn is-ghost" onClick={onBack}>
          ← Về sảnh
        </button>
      </div>
    )
  }

  const side = (mark, right) => (
    <Side
      mark={mark}
      right={right}
      name={mark === myMark ? 'Bạn' : `${level.icon} Máy`}
      note={mark === myMark ? 'Không cược' : `Bậc ${level.id} · ${level.name}`}
      active={!over && turn === mark}
      lost={winner === 3 - mark}
    />
  )
  let status = '👉 Đến lượt bạn, chọn một ô'
  if (failed) status = '⚠️ Máy gặp lỗi khi tính nước đi, hãy tải lại trang'
  else if (winner) status = iWon ? '🏆 Bạn thắng!' : '😢 Máy thắng, thử lại nhé!'
  else if (over) status = '🤝 Hoà, bàn cờ đã kín'
  else if (botTurn) status = '🤖 Máy đang suy nghĩ…'

  return (
    <div className="bt-game">
      <div className="bt-game-top">
        {side(1, false)}
        <div className="bt-topbar">
          <div className="bt-topbar-round">Chơi với máy</div>
          <div className="bt-topbar-log">{moveCount} nước</div>
        </div>
        {side(2, true)}
      </div>
      <Board cells={cells} canPlay={!over && !botTurn} winLine={winLine} lastMove={lastMove} onMove={play} />
      <div className="bt-game-bottom">
        <div className={`bt-status-pill ${over ? 'is-done' : botTurn ? '' : 'is-turn'}`} aria-live="polite">
          {status}
        </div>
        <div className="bt-game-actions">
          <button className="bt-btn is-ghost" onClick={onBack}>
            ← Về sảnh
          </button>
          <button className="bt-btn is-ghost" onClick={() => setStarted(false)}>
            Đổi độ khó
          </button>
          <button className="bt-btn is-primary" onClick={start}>
            🔄 Ván mới
          </button>
        </div>
      </div>
    </div>
  )
}
