// Quyết định indexer đọc tiếp từ block nào. Hàm thuần (không gọi mạng/DB) để test được.
const CONFIRMATIONS = 5; // mạng công cộng: bỏ qua vài block mới nhất vì chúng còn có thể bị thay
const REWIND = 100; // số block lùi lại khi phát hiện reorg

/**
 * @param lastBlock block cuối đã đọc (null nếu chưa đọc), lastHash là hash đã lưu của nó
 * @param blockHash hash hiện tại của block đó trên mạng (null/undefined nếu node không có)
 * @returns {{action: 'scan'|'wait'|'reset'|'rewind', from: number, target: number}} đọc [from, target]
 */
function nextSync({ isPublic, deployBlock = 0, lastBlock, lastHash, blockHash, latest }) {
  const start = isPublic ? deployBlock : 0;
  const target = isPublic ? latest - CONFIRMATIONS : latest;

  if (lastBlock == null) return { action: 'scan', from: start, target };
  if (blockHash === lastHash) return { action: 'scan', from: lastBlock + 1, target };

  // Ganache/Hardhat khởi động lại => chain mới, dữ liệu cũ vô nghĩa
  if (!isPublic) return { action: 'reset', from: start, target };
  // Mạng công cộng không bị reset: thiếu block nghĩa là node RPC đang chậm hơn, đợi lượt sau
  if (!blockHash) return { action: 'wait', from: lastBlock + 1, target };
  return { action: 'rewind', from: Math.max(start, lastBlock - REWIND), target };
}

module.exports = { nextSync };
