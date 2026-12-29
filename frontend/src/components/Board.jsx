import { SIZE } from '../lib/caro'

/** Lưới bàn cờ 15×15, dùng chung cho ván đặt cược và ván với máy. */
export default function Board({ cells, canPlay, winLine, lastMove, onMove }) {
  return (
    <div className="bt-board" style={{ '--size': SIZE }}>
      {cells.map((cell, idx) => {
        const playable = canPlay && cell === 0
        return (
          <button
            key={idx}
            className={`bt-cell m${cell} ${playable ? 'can-play' : ''} ${winLine.has(idx) ? 'is-win' : ''} ${
              idx === lastMove && !winLine.size ? 'is-last' : ''
            }`}
            disabled={!playable}
            onClick={() => onMove(idx % SIZE, Math.floor(idx / SIZE))}
            aria-label={`Ô ${idx % SIZE}, ${Math.floor(idx / SIZE)}`}
          >
            {cell === 1 ? 'X' : cell === 2 ? 'O' : ''}
          </button>
        )
      })}
    </div>
  )
}
