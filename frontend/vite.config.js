import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import path from 'node:path'
import { defineConfig, loadEnv } from 'vite'

/** File địa chỉ + ABI contract. DEPLOY_NETWORK=sepolia: mạng công cộng; không đặt: Ganache/Hardhat trên máy. */
function deploymentFile(mode) {
  const network = (loadEnv(mode, process.cwd(), 'DEPLOY_').DEPLOY_NETWORK || '').trim()
  const file = path.resolve('src/contracts', network ? `CaroBetting.${network}.json` : 'CaroBetting.json')
  if (!fs.existsSync(file)) {
    throw new Error(`Chưa có ${file}. Chạy "npm run deploy${network ? `:${network}` : ':ganache'}" trong smart-contract/ trước.`)
  }
  return file
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  resolve: { alias: { '@deployment': deploymentFile(mode) } },
  plugins: [react()],
  server: {
    proxy: {
      '/api': 'http://localhost:4000',
    },
  },
  build: {
    rolldownOptions: {
      output: {
        // Tách thư viện lớn ra chunk riêng: bundle chính nhỏ hơn, trình duyệt cache thư viện giữa các lần build
        codeSplitting: {
          groups: [
            { name: 'ethers', test: /node_modules[\\/](ethers|@noble|@adraffy)/ },
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
          ],
        },
      },
    },
  },
}))
