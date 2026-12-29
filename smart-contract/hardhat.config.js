require('@nomicfoundation/hardhat-toolbox');
const fs = require('fs');
const path = require('path');

// Khoá ví deploy lên Sepolia nằm trong smart-contract/.env (không đưa lên git), xem .env.example
const envFile = path.join(__dirname, '.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);
const deployerKey = (process.env.DEPLOYER_PRIVATE_KEY || '').trim();

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: {
    version: '0.8.24',
    settings: { optimizer: { enabled: true, runs: 200 } },
  },
  networks: {
    // Hardhat node: npm run node
    localhost: { url: 'http://127.0.0.1:8545', chainId: 31337 },
    // Ganache (GUI hoặc CLI: npm run ganache) — cổng 7545, chainId 1337
    ganache: { url: 'http://127.0.0.1:7545', chainId: 1337 },
    // Mạng thử nghiệm công khai Sepolia: npm run deploy:sepolia
    sepolia: {
      url: process.env.SEPOLIA_RPC_URL || 'https://ethereum-sepolia-rpc.publicnode.com',
      chainId: 11155111,
      accounts: deployerKey ? [deployerKey.startsWith('0x') ? deployerKey : `0x${deployerKey}`] : [],
    },
  },
};
