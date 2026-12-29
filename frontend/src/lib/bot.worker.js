// Tính nước đi ở luồng riêng để giao diện không bị khựng khi máy suy nghĩ
import { chooseMove } from './bot'

self.onmessage = ({ data: { id, cells, mark, level } }) => {
  self.postMessage({ id, move: chooseMove(cells, mark, level) })
}
