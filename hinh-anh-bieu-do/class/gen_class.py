"""Sinh biểu đồ lớp tổng quát (TikZ) từ bảng MySQL và struct của smart contract CaroBetting,
theo mẫu 3 ngăn (tên lớp / thuộc tính / phương thức), bội số dạng 1, 0..n, 0..1.
Chạy: python gen_class.py -> bieu-do-lop-tong-quat.tex"""
import pathlib

HERE = pathlib.Path(__file__).parent
GAP = 1.6    # cm: khoảng cách dọc giữa 2 lớp cùng cột (đủ chỗ ghi bội số)
X = [0.0, 10.4, 20.8]   # tâm các cột

# mỗi lớp: (thuộc tính, phương thức); phương thức lấy theo API backend / hàm của smart contract
CLS = {
    "User": (["id: Integer", "googleId: String", "email: String", "name: String", "avatarUrl: String",
              "nickname: String", "walletAddress: String", "createdAt: DateTime", "lastLoginAt: DateTime"],
             ["loginWithGoogle(): Session", "setNickname(): User", "linkWallet(): User", "logout(): void"]),
    "Session": (["token: String", "userId: Integer", "expiresAt: Long"],
                ["create(): String", "revoke(): void"]),
    "Wallet": (["address: Address", "balance: Uint256"],
               ["deposit(): void", "withdraw(amount): void", "transfer(to, amount): void", "balanceOf(user): Uint256"]),
    "Transaction": (["txType: TxType", "counterparty: Address", "amount: Uint256", "gameId: Uint256",
                     "balanceAfter: Uint256", "timestamp: Uint64"],
                    ["getHistoryCount(user): Uint256", "getHistory(user, start, count): List<Transaction>"]),
    "Game": (["id: Uint256", "playerX: Address", "playerO: Address", "betAmount: Uint256", "winner: Address",
              "status: Status", "turn: Uint8", "moveCount: Uint16", "lastMoveAt: Uint64"],
             ["createRoom(bet): Uint256", "joinRoom(id): void", "cancelRoom(id): void", "makeMove(id, x, y): void",
              "resign(id): void", "claimTimeout(id): void"]),
    "Board": (["gameId: Uint256", "cells: Uint8[225]"],
              ["getBoard(id): Uint8[225]", "isFiveInRow(): Boolean"]),
    "Match": (["gameId: Integer", "playerX: String", "playerO: String", "betWei: Decimal", "winner: String",
               "rewardWei: Decimal", "reason: String", "blockNumber: Long", "txHash: String", "endedAt: Long"],
              ["syncFromEvents(): void", "getLeaderboard(): List<Stat>"]),
}

# cột 1: tài khoản (MySQL) | cột 2: ví (smart contract) | cột 3: ván cờ (smart contract) và kết quả trận (MySQL)
COLS = [["User", "Session"], ["Wallet", "Transaction"], ["Game", "Board", "Match"]]

PRE = r"""\documentclass[border=8pt]{standalone}
\usepackage{fontspec}
\setmainfont{TeX Gyre Heros}
\usepackage{tikz}
\usetikzlibrary{shapes.multipart,calc}
\tikzset{
  cls/.style={rectangle split,rectangle split parts=3,draw,semithick,anchor=north,text width=7.8cm,font=\normalsize,
              rectangle split part fill={white,white,white},inner sep=4pt},
  as/.style={semithick},
  m/.style={font=\small,inner sep=1pt},
}
\begin{document}
\hyphenpenalty=10000 \exhyphenpenalty=10000
\begin{tikzpicture}
"""


def esc(s):
    return s.replace("<", r"\textless{}").replace(">", r"\textgreater{}").replace("_", r"\_")


out = [PRE]
x = {}
for c, names in enumerate(COLS):
    prev = None
    for name in names:
        attrs, meths = CLS[name]
        rows = r"\\ ".join("- " + esc(a) for a in attrs)
        ops = r"\\ ".join("+ " + esc(o) for o in meths)
        at = f"({X[c]},0)" if prev is None else f"($({prev}.south)+(0,-{GAP})$)"
        out.append(rf"\node[cls] ({name}) at {at} {{\centerline{{\textbf{{{name}}}}}"
                   rf"\nodepart{{two}}\raggedright {rows}\nodepart{{three}}\raggedright {ops}}};")
        prev = name
        x[name] = c

bus = lambda a, b: (X[a] + X[b]) / 2   # trục dọc giữa 2 cột


def link(src, dst, bx, m_src="1", m_dst="0..n"):
    """src.<cạnh hướng về bx> -- trục dọc x=bx -- dst.<cạnh hướng về bx>; bội số ghi ở 2 đầu."""
    s_side = "east" if bx > X[x[src]] else "west"
    d_side = "east" if bx > X[x[dst]] else "west"
    out.append(rf"\draw[as] ({src}.{s_side}) -| ({bx:.2f},0 |- {dst}.{d_side}) -- ({dst}.{d_side});")
    if m_dst:
        out.append(rf"\node[m,anchor=south {'east' if d_side == 'west' else 'west'}] at ($({dst}.{d_side})+({-0.08 if d_side == 'west' else 0.08},0.02)$) {{{m_dst}}};")
    if m_src:
        out.append(rf"\node[m,anchor=south {'west' if s_side == 'east' else 'east'}] at ($({src}.{s_side})+({0.08 if s_side == 'east' else -0.08},0.02)$) {{{m_src}}};")


def vertical(a, b, ma, mb):
    out.append(rf"\draw[as] ({a}.south) -- node[m,pos=0.15,right]{{{ma}}} node[m,pos=0.85,right]{{{mb}}} ({b}.north);")


vertical("User", "Session", "1", "0..n")          # một tài khoản có nhiều phiên đăng nhập
link("User", "Wallet", bus(0, 1), "1", "0..1")    # tài khoản liên kết tối đa một ví
vertical("Wallet", "Transaction", "1", "0..n")    # mỗi ví có lịch sử giao dịch
link("Wallet", "Game", bus(1, 2), "2", "0..n")    # mỗi ván có 2 người chơi đặt cược
vertical("Game", "Board", "1", "1")               # mỗi ván có một bàn cờ 15x15
link("Game", "Match", X[2] + 5.0, "1", "0..1")     # ván kết thúc được đồng bộ thành một trận

out.append(r"\end{tikzpicture}" + "\n" + r"\end{document}" + "\n")
(HERE / "bieu-do-lop-tong-quat.tex").write_text("\n".join(out), encoding="utf-8")
print("done")
