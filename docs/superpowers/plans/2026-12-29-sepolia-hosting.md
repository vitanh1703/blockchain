# Sepolia + hosting Implementation Plan

**Goal:** một URL Render chạy game trên Sepolia, bản Ganache không đổi.
**Architecture:** `DEPLOY_NETWORK` chọn file deploy; Express phục vụ cả `frontend/dist`; DB là TiDB Cloud qua TLS.
**Tech Stack:** Hardhat, Express 5, mysql2, Vite, Render, TiDB Cloud. Không thêm thư viện.
**Spec:** docs/superpowers/specs/2026-12-29-sepolia-hosting-design.md

## Review Focus
- RPC trả block null do node chậm: chờ, không xoá dữ liệu.
- Reorg: chỉ lùi 100 block, giữ nước đi off-chain.
- Ganache khởi động lại: vẫn xoá trận cũ như trước.
- RPC riêng có API key không được lọt vào file deploy.
- Thiếu khoá ví deploy / hết ETH: báo lỗi dễ hiểu.

- [x] Task 1 — smart-contract: mạng `sepolia`, `npm run deploy:sepolia`, ghi `CaroBetting.sepolia.json` (kèm `deployBlock`, `explorerUrl`).
- [x] Task 2 — backend: `src/syncPlan.js` `nextSync({isPublic, deployBlock, lastBlock, lastHash, blockHash, latest})` → `{action, from, target}` (có test); indexer dùng nó; TLS cho DB; phục vụ `frontend/dist`; URL mặc định theo `RENDER_EXTERNAL_URL`.
- [x] Task 3 — frontend: alias `@deployment`; dải Sepolia, link faucet/Etherscan; giảm tần suất đọc RPC.
- [x] Task 4 — `render.yaml`, `.env.example`, README.
- [x] Task 5 — kiểm thử end-to-end trên chain giả lập chainId 11155111, và chạy lại bản Ganache.
