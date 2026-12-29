const fs = require('fs');
const path = require('path');
const hre = require('hardhat');

const NETWORK_LABELS = { localhost: 'Hardhat Local', ganache: 'Ganache Local', sepolia: 'Sepolia' };
// Mạng công cộng: ghi ra file riêng để không đè cấu hình Ganache/Hardhat. rpcUrl là RPC công cộng vì file này
// nằm trong mã frontend; RPC riêng (có API key) chỉ để trong .env.
const PUBLIC_NETWORKS = {
  sepolia: {
    file: 'CaroBetting.sepolia.json',
    rpcUrl: 'https://ethereum-sepolia-rpc.publicnode.com',
    explorerUrl: 'https://sepolia.etherscan.io',
  },
};

async function main() {
  const publicNetwork = PUBLIC_NETWORKS[hre.network.name];
  if (publicNetwork) {
    const [deployer] = await hre.ethers.getSigners();
    if (!deployer) throw new Error('Chưa có DEPLOYER_PRIVATE_KEY trong smart-contract/.env (xem .env.example)');
    const balance = await hre.ethers.provider.getBalance(deployer.address);
    console.log(`Ví deploy ${deployer.address}, số dư ${hre.ethers.formatEther(balance)} ETH`);
    if (balance === 0n) throw new Error('Ví deploy chưa có ETH thử nghiệm, hãy xin từ faucet rồi chạy lại');
  }

  const contract = await hre.ethers.deployContract('CaroBetting');
  await contract.waitForDeployment();
  const receipt = await contract.deploymentTransaction().wait();
  const address = await contract.getAddress();
  const { chainId } = await hre.ethers.provider.getNetwork();
  const network = hre.network.name;
  console.log(`CaroBetting deployed tại ${address} trên ${network} (chainId ${chainId})`);

  // Ghi địa chỉ + ABI + RPC cho frontend (gọi contract) và backend (đồng bộ bảng xếp hạng)
  const artifact = await hre.artifacts.readArtifact('CaroBetting');
  const json = JSON.stringify(
    {
      address,
      chainId: Number(chainId),
      network,
      networkLabel: NETWORK_LABELS[network] || network,
      rpcUrl: publicNetwork?.rpcUrl || hre.network.config.url || 'http://127.0.0.1:8545',
      ...(publicNetwork && { explorerUrl: publicNetwork.explorerUrl, deployBlock: receipt.blockNumber }),
      abi: artifact.abi,
    },
    null,
    2,
  );
  const fileName = publicNetwork?.file || 'CaroBetting.json';
  for (const app of ['frontend', 'backend']) {
    const outDir = path.join(__dirname, '..', '..', app, 'src', 'contracts');
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, fileName), json);
    console.log(`Đã ghi ${path.relative(process.cwd(), path.join(outDir, fileName))}`);
  }
}

/** Lỗi do mình chủ động báo thì chỉ in thông báo; lỗi khác in đầy đủ để dò. */
function publicError(err) {
  return /DEPLOYER_PRIVATE_KEY|faucet/.test(err.message) ? err.message : err;
}

main().catch((err) => {
  console.error(publicError(err));
  process.exitCode = 1;
});
