# Đưa Cờ Caro đặt cược lên Sepolia + hosting công khai

**Mục đích:** có một link công khai chạy bằng ETH thử nghiệm để tác giả tự demo; bản Ganache để nộp bài vẫn chạy y như cũ.

**Không làm:** mainnet, chế độ khách, đổi logic smart contract, đổi sang PostgreSQL.

## Các hướng đã xét
| Hướng | Đánh đổi |
|---|---|
| **Một service Render: Express phục vụ API + frontend, TiDB Cloud (đã chọn)** | Một URL, không cần proxy/CORS; ngủ sau 15 phút không dùng |
| Vercel (frontend) + Render (backend) | Hai nơi cấu hình, phải proxy `/api` và callback Google |
| Neon/Supabase (PostgreSQL) | Miễn phí nhưng phải viết lại SQL và sửa báo cáo |

## Thiết kế
- `DEPLOY_NETWORK=sepolia` chọn `CaroBetting.sepolia.json` ở cả backend lẫn lúc build frontend; không đặt thì dùng `CaroBetting.json` (Ganache/Hardhat).
- File deploy có thêm `deployBlock`, `explorerUrl`. `rpcUrl` ghi ra luôn là RPC công cộng; RPC riêng (có API key) chỉ nằm trong `.env`.
- Indexer trên mạng công cộng: bắt đầu từ `deployBlock`, chờ 5 block xác nhận, khi reorg chỉ lùi 100 block và không xoá nước đi off-chain. Trên Ganache/Hardhat giữ hành vi cũ (chain reset thì xoá).
- MySQL: `DB_SSL=true` bật TLS cho TiDB Cloud.
- Giao diện (chỉ khi là mạng công cộng): dải thông báo mạng thử nghiệm, link faucet, link contract và giao dịch trên Etherscan.
- `render.yaml` khai báo service; secret nhập trên Render, không lên git.
- README có hướng dẫn deploy từng bước.

**Rủi ro đã biết:** Sepolia sẽ bị thay thế (đề xuất 2027, chưa chốt); lần mở đầu sau khi ngủ mất khoảng 1 phút.
