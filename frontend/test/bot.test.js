import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BOT_LEVELS, chooseMove } from '../src/lib/bot.js'

const at = (x, y) => y * 15 + x
function board(xs, os) {
  const cells = new Array(225).fill(0)
  xs.forEach(([x, y]) => (cells[at(x, y)] = 1))
  os.forEach(([x, y]) => (cells[at(x, y)] = 2))
  return cells
}

test('có đúng 5 bậc', () => assert.deepEqual(BOT_LEVELS.map((l) => l.id), [1, 2, 3, 4, 5]))

for (const { id } of BOT_LEVELS) {
  test(`bậc ${id}: có 4 quân thì đi nước thắng, luôn đi vào ô trống`, () => {
    const cells = board([[3, 7], [4, 7], [5, 7], [6, 7]], [[3, 8], [4, 8], [5, 8], [2, 7]])
    assert.equal(chooseMove(cells, 1, id), at(7, 7))
    assert.equal(chooseMove(new Array(225).fill(0), 1, id), at(7, 7))
    const other = board([[7, 7]], [])
    assert.equal(other[chooseMove(other, 2, id)], 0)
  })
}

for (const id of [2, 3, 4, 5]) {
  test(`bậc ${id}: chặn 4 quân của đối thủ`, () => {
    const cells = board([[3, 7], [4, 7], [5, 7], [6, 7]], [[2, 7], [9, 9], [10, 4]])
    assert.equal(chooseMove(cells, 2, id), at(7, 7))
  })
}

for (const id of [3, 4, 5]) {
  test(`bậc ${id}: chặn 3 quân thoáng hai đầu`, () => {
    const cells = board([[5, 7], [6, 7], [7, 7]], [[5, 9], [10, 3]])
    assert.ok([at(4, 7), at(8, 7), at(3, 7), at(9, 7)].includes(chooseMove(cells, 2, id)))
  })
}

test('bàn chỉ còn 1 ô thì đi ô đó, kín bàn thì trả về -1', () => {
  // Hoa văn không có 5 quân liên tiếp
  const cells = Array.from({ length: 225 }, (_, i) => (((i % 15) + 2 * Math.floor(i / 15)) % 4 < 2 ? 1 : 2))
  assert.equal(chooseMove(cells, 1, 5), -1)
  cells[at(14, 14)] = 0
  assert.equal(chooseMove(cells, 1, 5), at(14, 14))
})
