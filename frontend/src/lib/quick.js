// Chế độ "Chơi nhanh": một ví phụ nằm ngay trong trình duyệt, tự ký giao dịch nên không hiện popup MetaMask.
// Khoá riêng lưu ở localStorage, kém an toàn hơn MetaMask: xoá dữ liệu trình duyệt là mất ví,
// nên chỉ để vào đây một ít ETH thử nghiệm và rút về MetaMask khi chơi xong.
import { Contract, Wallet, id } from 'ethers'
import deployment from '@deployment'
import { readContract, readProvider } from './caro'

const RECEIPT_READ_TRIES = 8

// Mỗi tài khoản Google một ví phụ riêng; băm email để không lưu email trong tên khoá
const keyName = (email) =>
  `caro.quick.${deployment.chainId}.${deployment.address.toLowerCase()}.${id(email.toLowerCase()).slice(2, 18)}`

function toWallet(privateKey) {
  const signer = new Wallet(privateKey, readProvider)
  return {
    signer,
    address: signer.address,
    contract: new Contract(deployment.address, deployment.abi, signer),
  }
}

/** { wallet, enabled } của tài khoản trên trình duyệt này; wallet = null nếu chưa tạo. */
export function loadQuick(email) {
  try {
    const pk = localStorage.getItem(keyName(email))
    return { wallet: pk ? toWallet(pk) : null, enabled: Boolean(pk) && localStorage.getItem(`${keyName(email)}.on`) === '1' }
  } catch {
    return { wallet: null, enabled: false }
  }
}

/** Tạo ví phụ. Báo lỗi nếu trình duyệt không lưu được khoá, vì khi đó tiền nạp vào sẽ mất. */
export function createQuickWallet(email) {
  const existing = loadQuick(email).wallet
  if (existing) return existing
  const pk = Wallet.createRandom().privateKey
  try {
    localStorage.setItem(keyName(email), pk)
    if (localStorage.getItem(keyName(email)) !== pk) throw new Error('not saved')
  } catch {
    throw new Error('Trình duyệt đang chặn lưu dữ liệu nên không dùng được Chơi nhanh')
  }
  return toWallet(pk)
}

export function saveQuickEnabled(email, enabled) {
  try {
    localStorage.setItem(`${keyName(email)}.on`, enabled ? '1' : '0')
  } catch {
    // trình duyệt chặn localStorage: chỉ mất lựa chọn bật/tắt khi tải lại trang
  }
}

/** Số dư sau một giao dịch. Node RPC công cộng có thể chậm vài giây nên đọc lại tới khi thấy block đó. */
async function balanceAfter(address, receipt) {
  for (let i = 1; ; i++) {
    try {
      return await readProvider.getBalance(address, receipt ? receipt.blockNumber : 'latest')
    } catch (err) {
      if (!receipt || i >= RECEIPT_READ_TRIES) throw err
      await new Promise((r) => setTimeout(r, 1500))
    }
  }
}

/** Rút tiền trong ví game rồi chuyển toàn bộ ETH của ví phụ về `to`. Trả về giao dịch chuyển cuối cùng. */
export async function sweepQuick({ signer, address, contract }, to) {
  let receipt = null
  const inGame = await readContract.balances(address)
  if (inGame > 0n) receipt = await (await contract.withdraw(inGame)).wait()

  const balance = await balanceAfter(address, receipt)
  const fee = await readProvider.getFeeData()
  const price = fee.maxFeePerGas ?? fee.gasPrice
  // Ví nhận có thể là ví thông minh (MetaMask Smart Account) nên tốn hơn 21000 gas
  const estimated = await readProvider.estimateGas({ from: address, to, value: 1n })
  const gasLimit = estimated > 21000n ? (estimated * 13n) / 10n : estimated
  const value = balance - gasLimit * price
  if (value <= 0n) throw new Error('Ví chơi nhanh không còn đủ ETH để trả phí chuyển về MetaMask')
  const tx = await signer.sendTransaction({
    to,
    value,
    gasLimit,
    ...(receipt && { nonce: (await receipt.getTransaction()).nonce + 1 }),
    ...(fee.maxFeePerGas
      ? { maxFeePerGas: fee.maxFeePerGas, maxPriorityFeePerGas: fee.maxPriorityFeePerGas }
      : { gasPrice: fee.gasPrice }),
  })
  await tx.wait()
  return { tx, value }
}
