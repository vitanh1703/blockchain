// Máy đánh cờ caro 15×15 cho chế độ chơi với máy. Chạy hoàn toàn trong trình duyệt, không đụng tới ví hay blockchain.
// Luật giống contract: từ 5 quân liên tiếp trở lên là thắng, không tính chặn hai đầu.
//
// Cách chấm điểm: xét mọi "cửa sổ" 5 ô liên tiếp. Cửa sổ chỉ có quân của một bên thì bên đó còn cơ hội
// tạo 5 quân tại đây, càng nhiều quân càng nhiều điểm; cửa sổ có quân của cả hai bên thì bỏ đi.

const SIZE = 15
const CELLS = SIZE * SIZE

export const BOT_LEVELS = [
  { id: 1, name: 'Tập chơi', icon: '🐣', hint: 'Đi gần như ngẫu nhiên, hay bỏ sót nước chặn' },
  { id: 2, name: 'Dễ', icon: '🙂', hint: 'Biết chặn 4 quân nhưng hay đi nước chưa tốt' },
  { id: 3, name: 'Vừa', icon: '🤔', hint: 'Luôn chọn nước tốt nhất trước mắt' },
  { id: 4, name: 'Khó', icon: '😈', hint: 'Tính trước vài nước' },
  { id: 5, name: 'Cao thủ', icon: '🧠', hint: 'Tính sâu nhất và tìm chuỗi 4 quân để ép thắng' },
]

const WINDOWS = []
const WINDOWS_OF = Array.from({ length: CELLS }, () => [])
for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const ex = x + 4 * dx
      const ey = y + 4 * dy
      if (ex >= SIZE || ey >= SIZE || ey < 0) continue
      const cells = [0, 1, 2, 3, 4].map((k) => (y + k * dy) * SIZE + x + k * dx)
      for (const c of cells) WINDOWS_OF[c].push(WINDOWS.length)
      WINDOWS.push(cells)
    }
  }
}

const NEIGHBORS = Array.from({ length: CELLS }, (_, i) => {
  const out = []
  const x = i % SIZE
  const y = (i - x) / SIZE
  for (let ny = Math.max(0, y - 2); ny <= Math.min(SIZE - 1, y + 2); ny++) {
    for (let nx = Math.max(0, x - 2); nx <= Math.min(SIZE - 1, x + 2); nx++) {
      if (nx !== x || ny !== y) out.push(ny * SIZE + nx)
    }
  }
  return out
})

const POSITION_VALUE = [0, 1, 12, 130, 1500, 100000] // điểm cửa sổ có n quân của một bên
const ATTACK_VALUE = [2, 12, 80, 900, 1000000] // đi vào cửa sổ đang có n quân mình
const DEFEND_VALUE = [0, 10, 65, 700, 100000] // chặn cửa sổ đang có n quân đối thủ
const WIN = 10000000
const MAX_PLY = 24

class Position {
  constructor(cells) {
    this.cells = new Int8Array(CELLS)
    this.count = [null, new Int8Array(WINDOWS.length), new Int8Array(WINDOWS.length)]
    this.score = [0, 0, 0]
    this.fours = [0, 0, 0] // số cửa sổ chỉ còn thiếu 1 quân là thắng
    this.near = new Int16Array(CELLS)
    this.stones = 0
    cells.forEach((mark, i) => mark && this.place(i, mark))
  }

  update(cell, mark, delta) {
    const mine = this.count[mark]
    const theirs = this.count[3 - mark]
    for (const w of WINDOWS_OF[cell]) {
      const before = mine[w]
      const after = before + delta
      mine[w] = after
      if (theirs[w] === 0) {
        this.score[mark] += POSITION_VALUE[after] - POSITION_VALUE[before]
        this.fours[mark] += (after === 4) - (before === 4)
      } else if ((delta > 0 ? before : after) === 0) {
        // Cửa sổ của đối thủ vừa bị chặn (hoặc vừa được gỡ chặn)
        this.score[3 - mark] -= delta * POSITION_VALUE[theirs[w]]
        this.fours[3 - mark] -= delta * (theirs[w] === 4)
      }
    }
    for (const n of NEIGHBORS[cell]) this.near[n] += delta
    this.stones += delta
  }

  place(cell, mark) {
    this.cells[cell] = mark
    this.update(cell, mark, 1)
  }

  remove(cell) {
    const mark = this.cells[cell]
    this.cells[cell] = 0
    this.update(cell, mark, -1)
  }

  /** Các ô mà `mark` đi vào là đủ 5 quân. */
  winningCells(mark) {
    const out = []
    if (!this.fours[mark]) return out
    for (let w = 0; w < WINDOWS.length; w++) {
      if (this.count[mark][w] !== 4 || this.count[3 - mark][w] !== 0) continue
      const cell = WINDOWS[w].find((c) => this.cells[c] === 0)
      if (!out.includes(cell)) out.push(cell)
    }
    return out
  }

  /** Các ô trống tạo thành 4 quân (đối thủ buộc phải chặn). */
  fourMoves(mark) {
    const out = new Set()
    for (let w = 0; w < WINDOWS.length; w++) {
      if (this.count[mark][w] !== 3 || this.count[3 - mark][w] !== 0) continue
      for (const c of WINDOWS[w]) if (this.cells[c] === 0) out.add(c)
    }
    return [...out]
  }

  moveValue(cell, mark) {
    let v = 0
    for (const w of WINDOWS_OF[cell]) {
      const mine = this.count[mark][w]
      const theirs = this.count[3 - mark][w]
      if (theirs === 0) v += ATTACK_VALUE[mine]
      else if (mine === 0) v += DEFEND_VALUE[theirs]
    }
    return v
  }

  /** Các ô trống gần quân đã đánh, nước đáng đi nhất đứng trước. */
  candidates(mark, limit = CELLS) {
    const out = []
    for (let c = 0; c < CELLS; c++) {
      if (this.cells[c] === 0 && this.near[c] > 0) out.push({ cell: c, value: this.moveValue(c, mark) })
    }
    return out.sort((a, b) => b.value - a.value).slice(0, limit)
  }
}

/** Tìm chuỗi nước 4 quân liên tiếp ép đối thủ chặn cho tới khi thắng. Trả về nước đầu tiên, hoặc -1. */
function forcedWin(pos, mark, depth, budget) {
  const wins = pos.winningCells(mark)
  if (wins.length) return wins[0]
  if (depth === 0 || budget.nodes <= 0) return -1
  const mustBlock = pos.winningCells(3 - mark)
  if (mustBlock.length > 1) return -1
  for (const cell of pos.fourMoves(mark)) {
    if (mustBlock.length && cell !== mustBlock[0]) continue
    budget.nodes--
    pos.place(cell, mark)
    const next = pos.winningCells(mark)
    let won = next.length > 1
    if (next.length === 1) {
      pos.place(next[0], 3 - mark)
      won = forcedWin(pos, mark, depth - 1, budget) !== -1
      pos.remove(next[0])
    }
    pos.remove(cell)
    if (won) return cell
  }
  return -1
}

/** Điểm của thế cờ với bên sắp đi (negamax + cắt tỉa alpha-beta). */
function search(pos, mark, depth, alpha, beta, ply, ctx) {
  if (++ctx.nodes % 256 === 0 && Date.now() > ctx.deadline) ctx.stopped = true
  if (ctx.stopped) return 0
  if (pos.fours[mark]) return WIN - ply
  if (pos.stones >= CELLS) return 0
  const opponent = 3 - mark
  if (pos.fours[opponent]) {
    const blocks = pos.winningCells(opponent)
    if (blocks.length > 1) return ply + 1 - WIN
    if (ply < MAX_PLY) {
      // Nước bắt buộc: đi tiếp mà không tính vào độ sâu
      pos.place(blocks[0], mark)
      const v = -search(pos, opponent, depth, -beta, -alpha, ply + 1, ctx)
      pos.remove(blocks[0])
      return v
    }
  }
  if (depth <= 0) return pos.score[mark] * 1.3 - pos.score[opponent]
  let best = -Infinity
  for (const { cell } of pos.candidates(mark, ctx.width)) {
    pos.place(cell, mark)
    const v = -search(pos, opponent, depth - 1, -beta, -alpha, ply + 1, ctx)
    pos.remove(cell)
    if (ctx.stopped) return 0
    if (v > best) best = v
    if (v > alpha) alpha = v
    if (alpha >= beta) break
  }
  return best === -Infinity ? 0 : best
}

/** Tính sâu dần tới `maxDepth` hoặc hết giờ; giữ kết quả của độ sâu cuối cùng tính xong. */
function deepen(pos, mark, moves, { maxDepth, width, timeMs }) {
  const ctx = { nodes: 0, stopped: false, width, deadline: Date.now() + timeMs }
  let order = moves
  for (let depth = 1; depth <= maxDepth; depth++) {
    let alpha = -Infinity
    const scored = []
    for (const move of order) {
      pos.place(move.cell, mark)
      const v = -search(pos, 3 - mark, depth - 1, -Infinity, -alpha, 1, ctx)
      pos.remove(move.cell)
      if (ctx.stopped) return order[0].cell
      scored.push({ ...move, v })
      if (v > alpha) alpha = v
    }
    order = scored.sort((a, b) => b.v - a.v)
    if (Math.abs(order[0].v) > WIN / 2) break // đã thấy thắng hoặc thua chắc
  }
  return order[0].cell
}

const pick = (list, random) => list[Math.floor(random() * list.length)]

/**
 * Chọn nước đi cho `mark` (1 = X, 2 = O) ở bậc `level` (1–5).
 * `cells`: 225 ô, 0 = trống. Trả về chỉ số ô, hoặc -1 nếu bàn đã kín.
 */
export function chooseMove(cells, mark, level, random = Math.random) {
  const pos = new Position(cells)
  if (pos.stones === 0) return (CELLS - 1) / 2 // ô giữa bàn
  const moves = pos.candidates(mark)
  if (!moves.length) return cells.findIndex((c) => c === 0)

  const wins = pos.winningCells(mark)
  if (wins.length) return wins[0]

  const blocks = pos.winningCells(3 - mark)
  if (level === 1) {
    if (blocks.length && random() < 0.5) return blocks[0]
    return pick(moves.slice(0, 30), random).cell
  }
  if (blocks.length) return blocks[0]
  if (level === 2) return pick(moves.slice(0, 5), random).cell
  if (level === 3) return pick(moves.filter((m) => m.value === moves[0].value), random).cell
  if (level === 4) return deepen(pos, mark, moves.slice(0, 10), { maxDepth: 4, width: 8, timeMs: 700 })

  const forced = forcedWin(pos, mark, 10, { nodes: 4000 })
  if (forced !== -1) return forced
  // Bỏ các nước để đối thủ có chuỗi 4 quân ép thắng
  const top = moves.slice(0, 16)
  const safe = top.filter(({ cell }) => {
    pos.place(cell, mark)
    const losing = forcedWin(pos, 3 - mark, 8, { nodes: 600 }) !== -1
    pos.remove(cell)
    return !losing
  })
  return deepen(pos, mark, safe.length ? safe : top, { maxDepth: 10, width: 12, timeMs: 1500 })
}
