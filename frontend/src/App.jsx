import { useCallback, useEffect, useRef, useState } from 'react'
import { formatEther } from 'ethers'
import AccountBar from './components/AccountBar'
import BotGame from './components/BotGame'
import Lobby from './components/Lobby'
import GameBoard from './components/GameBoard'
import InstallMetaMask from './components/InstallMetaMask'
import OpenInMetaMask from './components/OpenInMetaMask'
import Leaderboard from './components/Leaderboard'
import LoginPage from './components/LoginPage'
import NicknameDialog from './components/NicknameDialog'
import QuickPlay from './components/QuickPlay'
import RulesModal from './components/RulesModal'
import TxHistory from './components/TxHistory'
import {
  CONTRACT_URL,
  FAUCET_URL,
  IS_PUBLIC_NETWORK,
  NETWORK_LABEL,
  SIZE,
  STATUS,
  connectWallet,
  errorMessage,
  isMobile,
  readContract,
  readProvider,
  sameAddress,
  shortAddress,
  toGame,
  txUrl,
} from './lib/caro'
import { api, goToGoogleLogin, linkWallet, rememberSignedIn, takeAuthResultFromUrl, wasSignedIn } from './lib/api'
import { fetchMoves, getSessionWallet, isFiveInRow, postMove, replay, signMove } from './lib/channel'
import { createQuickWallet, loadQuick, saveQuickEnabled, sweepQuick } from './lib/quick'
import { useTheme } from './lib/theme'
import './App.css'

// Mạng công cộng ra block mỗi 12 giây và RPC miễn phí giới hạn số lần gọi, nên đọc thưa hơn
const POLL_MS = IS_PUBLIC_NETWORK ? 6000 : 2000
const GAME_POLL_MS = IS_PUBLIC_NETWORK ? 2000 : 1000
// RPC công cộng thỉnh thoảng lỗi một lần rồi tự hết: chỉ báo khi lỗi liên tiếp
const READ_FAILS_BEFORE_NOTICE = IS_PUBLIC_NETWORK ? 3 : 1
const LOBBY_LIMIT = 50
const NAMES_POLL_MS = 5000
const NOTICE_MS = 3500
const NOTICE_WITH_LINK_MS = 10000 // đủ thời gian bấm vào link giao dịch

/**
 * Ghép trạng thái ván từ chain và các nước off-chain (relay) thành thứ hiển thị trên bàn cờ.
 * Các nước off-chain chỉ được dùng nếu nối tiếp đúng trạng thái trên chain (so digest).
 */
function buildView(game, chainCells, relay) {
  const moves = relay?.moves || []
  const r = replay(game.id, moves)
  const consistent = moves.length >= game.moveCount && r.hashes[game.moveCount] === game.stateHash
  const useRelay = consistent && moves.length > game.moveCount
  const playing = game.status === STATUS.Playing
  const offchain = playing && !game.disputed
  return {
    cells: useRelay ? r.cells : chainCells,
    turn: useRelay ? r.turn : game.turn,
    moveCount: useRelay ? moves.length : game.moveCount,
    hash: useRelay ? r.hash : game.stateHash,
    // Đã có 5 quân off-chain nhưng chưa gửi kết quả lên chain
    winnerMark: playing && useRelay ? r.winnerMark : 0,
    // Nước đã đánh off-chain mà chain chưa biết (gửi kèm khi chốt ván / tranh chấp)
    pending: consistent ? moves.slice(game.moveCount) : [],
    offchain,
    // Đánh off-chain: tính giờ theo relay (chỉ để báo đối thủ treo máy). Tranh chấp: giờ trên chain.
    clockTurn: offchain ? (useRelay ? r.turn : game.turn) : game.turn,
    lastAt: offchain ? (relay?.lastAt ?? game.lastMoveAt) : game.lastMoveAt,
  }
}

const submitArgs = (gameId, moves) => [gameId, moves.map((m) => m.x), moves.map((m) => m.y), moves.map((m) => m.sig)]

// Đọc kết quả Google redirect (#login / #error) một lần khi tải trang
const AUTH_FROM_URL = takeAuthResultFromUrl()

function App() {
  const theme = useTheme()
  const [checking, setChecking] = useState(!AUTH_FROM_URL.error) // đang hỏi backend xem đã đăng nhập chưa
  const [user, setUser] = useState(null) // tài khoản Google: { email, name, avatarUrl, nickname, displayName, walletAddress }
  const [authError, setAuthError] = useState(AUTH_FROM_URL.error)
  const [metaWallet, setMetaWallet] = useState(null) // { signer, address, contract } của MetaMask
  const [quick, setQuick] = useState({ wallet: null, enabled: false }) // ví phụ của chế độ Chơi nhanh
  const [botOpen, setBotOpen] = useState(false)
  const [names, setNames] = useState({}) // địa chỉ ví (chữ thường) -> tên hiển thị
  const [ethBalance, setEthBalance] = useState(null)
  const [walletBalance, setWalletBalance] = useState(null)
  const [games, setGames] = useState([])
  const [activeId, setActiveId] = useState(null)
  const [activeGame, setActiveGame] = useState(null)
  const [view, setView] = useState(null) // bàn cờ đang mở: ghép chain + nước off-chain
  const [lastMove, setLastMove] = useState(null)
  const [modal, setModal] = useState(null) // 'leaderboard' | 'rules' | 'nickname' | 'history' | 'install' | 'quick' | null
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState(null)
  const boardRef = useRef({ id: null, cells: null })
  const readFailsRef = useRef(0)
  // Ví đang dùng để chơi: ví phụ khi bật Chơi nhanh, không thì MetaMask
  const wallet = quick.enabled ? quick.wallet : metaWallet

  // Lấy thông tin tài khoản từ phiên đăng nhập trong cookie
  useEffect(() => {
    if (AUTH_FROM_URL.error) return
    api('/me')
      .then(({ user }) => {
        setUser(user)
        setQuick(loadQuick(user.email))
        rememberSignedIn(true)
        if (AUTH_FROM_URL.justLoggedIn && !user.nickname) setModal('nickname')
      })
      .catch((err) => {
        if (err.status === 401) {
          if (wasSignedIn()) setAuthError('Phiên đăng nhập đã hết hạn, hãy đăng nhập lại')
          rememberSignedIn(false)
        } else {
          setAuthError(`Không kết nối được backend: ${err.message}`)
        }
      })
      .finally(() => setChecking(false))
  }, [])

  const refresh = useCallback(async () => {
    try {
      const count = Number(await readContract.gameCount())
      const start = Math.max(1, count - LOBBY_LIMIT + 1)
      const list = count ? await readContract.getGames(start, LOBBY_LIMIT) : []
      setGames(list.map((raw, i) => toGame(start + i, raw)).reverse())

      if (wallet) {
        const [eth, bal] = await Promise.all([
          readProvider.getBalance(wallet.address),
          readContract.balances(wallet.address),
        ])
        setEthBalance(eth)
        setWalletBalance(bal)
      }
      if (activeId) {
        const [raw, chainCells, relay] = await Promise.all([
          readContract.getGame(activeId),
          readContract.getBoard(activeId),
          fetchMoves(activeId).catch(() => null), // backend tắt: vẫn xem được phần đã lên chain
        ])
        const game = toGame(activeId, raw)
        const next = buildView(game, chainCells.map(Number), relay)
        // So với lần đọc trước để tô sáng nước vừa đi
        const prev = boardRef.current
        if (prev.id === activeId && prev.cells) {
          const changed = next.cells.findIndex((c, i) => c !== prev.cells[i])
          if (changed !== -1) setLastMove(changed)
        }
        boardRef.current = { id: activeId, cells: next.cells }
        setActiveGame(game)
        setView(next)
      }
      readFailsRef.current = 0
    } catch (err) {
      readFailsRef.current += 1
      if (readFailsRef.current < READ_FAILS_BEFORE_NOTICE) return
      setNotice({ type: 'error', text: `Không đọc được dữ liệu từ blockchain: ${errorMessage(err)}` })
    }
  }, [wallet, activeId])

  const inGame = activeId != null
  useEffect(() => {
    if (!user) return
    // Đọc blockchain ngay rồi lặp lại; đang mở bàn cờ thì đọc nhanh hơn để thấy nước off-chain của đối thủ
    const first = setTimeout(refresh, 0)
    const id = setInterval(refresh, inGame ? GAME_POLL_MS : POLL_MS)
    return () => {
      clearTimeout(first)
      clearInterval(id)
    }
  }, [refresh, user, inGame])

  // Tên hiển thị của mọi ví đã liên kết, lấy từ backend
  useEffect(() => {
    if (!user) return
    const load = () => api('/users').then(setNames).catch(() => {})
    load()
    const id = setInterval(load, NAMES_POLL_MS)
    return () => clearInterval(id)
  }, [user])

  // Thông báo thành công tự ẩn; thông báo lỗi giữ đến khi bấm vào
  useEffect(() => {
    if (notice?.type !== 'ok') return
    const id = setTimeout(() => setNotice(null), notice.url ? NOTICE_WITH_LINK_MS : NOTICE_MS)
    return () => clearTimeout(id)
  }, [notice])

  const nameOf = (addr) => names[addr?.toLowerCase()] || shortAddress(addr)

  const connect = useCallback(async () => {
    try {
      const connected = await connectWallet()
      setMetaWallet(connected)
      return connected
    } catch (err) {
      if (err.code === 'METAMASK_MISSING') setModal('install')
      else setNotice({ type: 'error', text: errorMessage(err) })
      return null
    }
  }, [])

  // Đổi tài khoản trong MetaMask -> app tự theo ví mới
  useEffect(() => {
    if (!window.ethereum) return
    const onAccounts = (accounts) => (accounts.length ? connect() : setMetaWallet(null))
    const onChain = () => window.location.reload()
    window.ethereum.on('accountsChanged', onAccounts)
    window.ethereum.on('chainChanged', onChain)
    return () => {
      window.ethereum.removeListener('accountsChanged', onAccounts)
      window.ethereum.removeListener('chainChanged', onChain)
    }
  }, [connect])

  async function logout() {
    await api('/auth/logout', { method: 'POST' }).catch(() => {})
    rememberSignedIn(false)
    setUser(null)
    setActiveId(null)
    setModal(null)
    setBotOpen(false)
    setQuick({ wallet: null, enabled: false })
  }

  async function switchGoogleAccount() {
    await logout()
    goToGoogleLogin()
  }

  async function linkCurrentWallet() {
    setBusy(true)
    try {
      const { user } = await linkWallet(wallet.signer)
      setUser(user)
      if (user.nickname) setNames((n) => ({ ...n, [user.walletAddress.toLowerCase()]: user.nickname }))
      setNotice({ type: 'ok', text: `Đã liên kết ví ${shortAddress(user.walletAddress)} với tài khoản` })
    } catch (err) {
      setNotice({ type: 'error', text: errorMessage(err) })
    } finally {
      setBusy(false)
    }
  }

  async function saveNickname(nickname) {
    const { user } = await api('/me/nickname', { method: 'PUT', body: { nickname } })
    setUser(user)
    if (user.walletAddress) setNames((n) => ({ ...n, [user.walletAddress.toLowerCase()]: user.displayName }))
    setModal(null)
    setNotice({ type: 'ok', text: `Xin chào, ${user.nickname}!` })
  }

  /** Ván đang chờ hoặc đang đánh của một ví: đổi sang ví khác lúc này sẽ không đánh tiếp được. */
  const openGameOf = (address) =>
    games.find(
      (g) =>
        (g.status === STATUS.Waiting || g.status === STATUS.Playing) &&
        (sameAddress(g.playerX, address) || sameAddress(g.playerO, address)),
    )

  /** Đổi giữa ví phụ và MetaMask. Trả về ví phụ, hoặc null nếu không đổi được. */
  function switchQuick(enabled) {
    const open = quick.enabled !== enabled && wallet && openGameOf(wallet.address)
    if (open) {
      setNotice({ type: 'error', text: `Ví đang dùng còn phòng #${open.id} chưa xong, hãy đánh xong hoặc huỷ phòng trước` })
      return null
    }
    try {
      const next = quick.wallet || createQuickWallet(user.email)
      saveQuickEnabled(user.email, enabled)
      if (quick.enabled !== enabled) {
        // Không dùng số dư của ví cũ để tính tiền nạp kèm cho ví mới
        setEthBalance(null)
        setWalletBalance(null)
      }
      setQuick({ wallet: next, enabled })
      return next
    } catch (err) {
      setNotice({ type: 'error', text: errorMessage(err) })
      return null
    }
  }

  async function fundQuick(value) {
    setBusy(true)
    setNotice(null)
    try {
      const from = metaWallet || (await connect())
      if (!from) return
      const tx = await from.signer.sendTransaction({ to: quick.wallet.address, value })
      await tx.wait()
      setNotice({ type: 'ok', text: `Đã nạp ${formatEther(value)} ETH vào ví chơi nhanh`, url: txUrl(tx.hash) })
      await refresh()
    } catch (err) {
      setNotice({ type: 'error', text: errorMessage(err) })
    } finally {
      setBusy(false)
    }
  }

  async function sweepQuickToMetaMask() {
    const open = openGameOf(quick.wallet.address)
    if (open) {
      setNotice({ type: 'error', text: `Ví chơi nhanh còn phòng #${open.id} chưa xong, hãy đánh xong hoặc huỷ phòng trước khi rút hết` })
      return
    }
    setBusy(true)
    setNotice(null)
    try {
      const to = metaWallet || (await connect())
      if (!to) return
      if (!window.confirm(`Rút toàn bộ tiền trong ví chơi nhanh về ví MetaMask ${shortAddress(to.address)}?`)) return
      const { tx, value } = await sweepQuick(quick.wallet, to.address)
      setNotice({
        type: 'ok',
        text: `Đã rút ${Number(formatEther(value)).toFixed(5)} ETH về ${shortAddress(to.address)}`,
        url: txUrl(tx.hash),
      })
      await refresh()
    } catch (err) {
      setNotice({ type: 'error', text: errorMessage(err) })
    } finally {
      setBusy(false)
    }
  }

  async function send(successText, makeTx) {
    setBusy(true)
    setNotice(null)
    try {
      const tx = await makeTx(wallet.contract)
      await tx.wait()
      if (successText) setNotice({ type: 'ok', text: successText, url: txUrl(tx.hash) })
      await refresh()
      return true
    } catch (err) {
      setNotice({ type: 'error', text: errorMessage(err) })
      return false
    } finally {
      setBusy(false)
    }
  }

  /** Gửi các nước off-chain (kèm chữ ký) lên contract: chốt kết quả, đưa ván lên chain hoặc đi nước khi tranh chấp. */
  function submitMoves(successText, moves) {
    return send(successText, (c) => c.submitMoves(...submitArgs(activeId, moves)))
  }

  async function playMove(x, y) {
    const g = activeGame
    const v = view
    const index = v.moveCount
    setBusy(true)
    setNotice(null)
    try {
      const sig = await signMove({ game: g, mark: v.turn, index, x, y, prevHash: v.hash, signer: wallet.signer })
      const move = { x, y, sig }
      if (!v.offchain) {
        // Ván đã đưa lên chain: mỗi nước là một giao dịch (kèm các nước off-chain chain chưa có)
        setBusy(false)
        await submitMoves(null, [...v.pending, move])
        return
      }
      await postMove(g.id, { index, ...move })
      const cells = [...v.cells]
      cells[y * SIZE + x] = v.turn
      await refresh()
      // Thắng hoặc kín bàn: gửi cả ván lên contract trong 1 giao dịch để nhận thưởng / hoàn cược
      if (isFiveInRow(cells, x, y, v.turn) || index + 1 === SIZE * SIZE) {
        setBusy(false)
        await submitMoves('Đã gửi kết quả ván lên blockchain', [...v.pending, move])
      }
    } catch (err) {
      setNotice({ type: 'error', text: errorMessage(err) })
      await refresh()
    } finally {
      setBusy(false)
    }
  }

  function openGame(id) {
    setView(null)
    setActiveGame(null)
    setLastMove(null)
    boardRef.current = { id: null, cells: null }
    setActiveId(id)
  }

  // Chưa đăng nhập: chỉ hiện trang đăng nhập Google
  if (!user) {
    return (
      <div className="bt-root">
        {checking ? <div className="bt-pending">Đang tải tài khoản…</div> : <LoginPage error={authError} />}
      </div>
    )
  }

  // Phần còn thiếu so với tiền cược sẽ gửi kèm giao dịch để nạp luôn. Đọc lại số dư vì có thể vừa đổi ví.
  const topUpFor = async (bet) => {
    const balance = await readContract.balances(wallet.address)
    return balance < bet ? bet - balance : 0n
  }
  // Khoá phiên đăng ký vào contract khi tạo/vào phòng để ký nước đi không cần popup
  const sessionKey = () => getSessionWallet(wallet.address).address
  const walletMismatch = wallet && !sameAddress(user.walletAddress, wallet.address)
  // Nhận ra "bạn" trên bảng xếp hạng kể cả khi chưa mở MetaMask (dùng ví đã liên kết)
  const myAddress = wallet?.address || user.walletAddress

  return (
    <div className="bt-root">
      <AccountBar
        user={user}
        wallet={wallet}
        quick={quick.enabled}
        names={names}
        ethBalance={ethBalance}
        walletBalance={walletBalance}
        busy={busy}
        onConnect={connect}
        onLinkWallet={linkCurrentWallet}
        onLogout={logout}
        onSwitchAccount={switchGoogleAccount}
        onEditNickname={() => setModal('nickname')}
        onOpenHistory={() => setModal('history')}
        onOpenQuick={() => setModal('quick')}
        onDeposit={(v) => send('Nạp tiền thành công', (c) => c.deposit({ value: v }))}
        onWithdraw={(v) => send('Rút tiền thành công', (c) => c.withdraw(v))}
        onTransfer={(to, v, label) => send(`Đã chuyển ${formatEther(v)} ETH cho ${label}`, (c) => c.transfer(to, v))}
      />

      <div className="bt-side">
        <button className="bt-round-btn" onClick={() => setModal('leaderboard')} title="Bảng xếp hạng">
          🏆
        </button>
        <button className="bt-round-btn" onClick={() => setModal('history')} title="Lịch sử giao dịch">
          📜
        </button>
        <button className="bt-round-btn" onClick={() => setModal('rules')} title="Luật chơi">
          📖
        </button>
        <button
          className="bt-round-btn"
          onClick={theme.toggle}
          title={theme.mode === 'dark' ? 'Chế độ sáng' : 'Chế độ tối'}
        >
          {theme.mode === 'dark' ? '☀️' : '🌙'}
        </button>
      </div>

      {IS_PUBLIC_NETWORK && !activeId && !botOpen && (
        <div className="bt-banner">
          <span>
            🧪 Đang chạy trên mạng thử nghiệm <b>{NETWORK_LABEL}</b>: ETH ở đây không có giá trị thật. Mỗi giao dịch mất
            khoảng 12 giây hoặc hơn.
          </span>
          <a href={FAUCET_URL} target="_blank" rel="noopener noreferrer">
            Xin ETH miễn phí ↗
          </a>
          <a href={CONTRACT_URL} target="_blank" rel="noopener noreferrer">
            Xem contract ↗
          </a>
        </div>
      )}

      {walletMismatch && !botOpen && (
        <div className="bt-banner">
          <span>
            {quick.enabled
              ? `⚡ Ví chơi nhanh (${shortAddress(wallet.address)}) chưa mang tên của bạn trên sảnh và bảng xếp hạng.${user.walletAddress ? ` Liên kết sẽ thay cho ví ${shortAddress(user.walletAddress)}.` : ''}`
              : user.walletAddress
              ? `Ví đang chọn (${shortAddress(wallet.address)}) khác ví đã liên kết (${shortAddress(user.walletAddress)}). Đổi tài khoản trong MetaMask, hoặc liên kết ví này thay thế.`
              : 'Ví MetaMask này chưa liên kết với tài khoản. Liên kết để tên của bạn hiện trên sảnh và bảng xếp hạng.'}
          </span>
          <button className="bt-btn is-gold" onClick={linkCurrentWallet} disabled={busy}>
            🔗 Liên kết ví này
          </button>
        </div>
      )}

      {botOpen ? (
        <BotGame onBack={() => setBotOpen(false)} />
      ) : activeId ? (
        <GameBoard
          game={activeGame?.id === activeId ? activeGame : null}
          view={view}
          lastMove={lastMove}
          me={wallet?.address}
          nameOf={nameOf}
          busy={busy}
          onMove={playMove}
          onSettle={() => submitMoves('Đã gửi kết quả ván lên blockchain', view.pending)}
          onDispute={() => submitMoves('Đã đưa ván lên blockchain, đối thủ có 5 phút để đi', view.pending)}
          onCatchUp={() => submitMoves('Đã gửi các nước đã đi lên blockchain', view.pending)}
          onResign={() => {
            if (window.confirm('Đầu hàng sẽ mất tiền cược. Bạn chắc chứ?')) {
              send('Bạn đã đầu hàng', (c) => c.resign(activeId))
            }
          }}
          onClaimTimeout={() => send('Đã nhận thắng do đối thủ hết giờ', (c) => c.claimTimeout(activeId))}
          onBack={() => setActiveId(null)}
        />
      ) : (
        <Lobby
          games={games}
          me={wallet?.address}
          nameOf={nameOf}
          busy={busy}
          quick={quick.enabled}
          onOpenBot={() => setBotOpen(true)}
          onOpenQuick={() => setModal('quick')}
          onCreate={(bet) => send('Tạo phòng thành công, đang chờ đối thủ…', async (c) => c.createRoom(bet, sessionKey(), { value: await topUpFor(bet) }))}
          onJoin={async (g) => {
            if (await send(`Đã vào phòng #${g.id}`, async (c) => c.joinRoom(g.id, sessionKey(), { value: await topUpFor(g.betAmount) }))) {
              openGame(g.id)
            }
          }}
          onCancel={(id) => send(`Đã huỷ phòng #${id}, tiền cược được hoàn vào ví game`, (c) => c.cancelRoom(id))}
          onOpen={openGame}
          onShowLeaderboard={() => setModal('leaderboard')}
          rankingAddress={myAddress}
        />
      )}

      {notice && (
        <div className="bt-alert-layer">
          <button className={`bt-alert is-${notice.type}`} onClick={() => setNotice(null)}>
            {notice.type === 'error' ? '⚠️ ' : '✅ '}
            {notice.text}
          </button>
          {notice.url && (
            <a className="bt-alert-link" href={notice.url} target="_blank" rel="noopener noreferrer">
              Xem giao dịch trên Etherscan ↗
            </a>
          )}
        </div>
      )}
      {busy && <div className="bt-pending">Đang chờ xác nhận…</div>}

      {modal === 'leaderboard' && <Leaderboard me={myAddress} onClose={() => setModal(null)} />}
      {modal === 'rules' && <RulesModal onClose={() => setModal(null)} />}
      {modal === 'quick' && (
        <QuickPlay
          wallet={quick.wallet}
          enabled={quick.enabled}
          busy={busy}
          onEnable={() => switchQuick(true)}
          onDisable={() => switchQuick(false)}
          onFund={fundQuick}
          onSweep={sweepQuickToMetaMask}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'install' &&
        (isMobile() ? (
          <OpenInMetaMask hasQuickWallet={Boolean(quick.wallet)} onClose={() => setModal(null)} />
        ) : (
          <InstallMetaMask onClose={() => setModal(null)} />
        ))}
      {modal === 'history' && <TxHistory me={wallet?.address} nameOf={nameOf} onClose={() => setModal(null)} />}
      {modal === 'nickname' && (
        <NicknameDialog current={user.nickname} onSave={saveNickname} onClose={() => setModal(null)} />
      )}
    </div>
  )
}

export default App
