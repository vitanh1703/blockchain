// Gọi backend (Vite proxy /api -> http://localhost:4000)
// Phiên đăng nhập nằm trong cookie HttpOnly do backend đặt, trình duyệt tự gửi kèm; JavaScript không đọc được.
const SIGNED_IN_KEY = 'caro.signedIn'
const OLD_TOKEN_KEY = 'caro.token' // bản cũ lưu mã phiên ở localStorage

export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error(data.message || `Lỗi máy chủ (HTTP ${res.status})`)
    err.status = res.status
    throw err
  }
  return data
}

/** Trình duyệt này từng đăng nhập chưa: chỉ để phân biệt "phiên hết hạn" với "chưa đăng nhập bao giờ". */
export function wasSignedIn() {
  try {
    return Boolean(localStorage.getItem(SIGNED_IN_KEY) || localStorage.getItem(OLD_TOKEN_KEY))
  } catch {
    return false
  }
}

export function rememberSignedIn(signedIn) {
  try {
    localStorage.removeItem(OLD_TOKEN_KEY)
    if (signedIn) localStorage.setItem(SIGNED_IN_KEY, '1')
    else localStorage.removeItem(SIGNED_IN_KEY)
  } catch {
    // trình duyệt chặn localStorage: chỉ mất lời nhắc phiên hết hạn
  }
}

/** Google redirect về /#login=ok hoặc /#error=...; đọc rồi xoá khỏi thanh địa chỉ. */
export function takeAuthResultFromUrl() {
  const params = new URLSearchParams(window.location.hash.slice(1))
  const justLoggedIn = params.get('login') === 'ok'
  const error = params.get('error')
  if (justLoggedIn || error) window.history.replaceState(null, '', window.location.pathname)
  return { justLoggedIn, error }
}

/** Chuyển sang trang chọn tài khoản Google (dùng cho cả đăng nhập lẫn đổi tài khoản). */
export function goToGoogleLogin() {
  window.location.href = '/api/auth/google'
}

/** Liên kết ví MetaMask vào tài khoản: lấy message -> ký bằng ví -> backend kiểm tra chữ ký. */
export async function linkWallet(signer) {
  const address = await signer.getAddress()
  const { message } = await api(`/wallet/nonce?address=${address}`)
  const signature = await signer.signMessage(message)
  return api('/wallet/link', { method: 'POST', body: { signature } })
}
