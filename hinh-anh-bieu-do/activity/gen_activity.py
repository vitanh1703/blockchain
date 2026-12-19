"""Sinh cac bieu do hoat dong (TikZ) cho bao cao.
Moi bieu do: cac lan (swimlane) kem do rong, cac nut (id, kieu, lan, dx, hang, chu, rong) va cac canh.
Chay: python gen_activity.py  -> ghi cac tep hd-XX-*.tex trong thu muc nay.
Quy uoc: lan nguoi dung chi chua thao tac cua nguoi dung (nhap, chon, bam, mo trang);
moi dau ra (hien thi, thong bao, cap nhat giao dien) va nut ket thuc dat o lan He thong."""
import pathlib

HERE = pathlib.Path(__file__).parent
RS = 1.85  # khoang cach giua 2 hang (cm)
WF = 1.4  # he so noi rong o chu (bu cho co chu 11pt)

PREAMBLE = r"""\documentclass[12pt,border=6pt]{standalone}
\usepackage{fontspec}
\setmainfont{TeX Gyre Termes}
\usepackage{tikz}
\usetikzlibrary{arrows.meta,shapes.geometric,calc}
\tikzset{
  act/.style={rectangle,rounded corners=6pt,draw,thick,fill=white,align=center,font=\normalsize,minimum height=0.9cm,inner sep=5pt},
  dec/.style={diamond,aspect=2,draw,thick,fill=white,align=center,font=\small,inner sep=0.5pt},
  mrg/.style={diamond,draw,thick,fill=white,minimum size=0.6cm,inner sep=0pt},
  st/.style={circle,fill=black,minimum size=0.42cm,inner sep=0pt},
  en/.style={circle,draw,thick,minimum size=0.5cm,inner sep=0pt,path picture={\fill[black] (path picture bounding box.center) circle (0.14);}},
  arr/.style={thick,-{Stealth[length=2.4mm]}},
  lbl/.style={font=\small,inner sep=1.5pt,fill=white},
}
\begin{document}
\hyphenpenalty=10000 \exhyphenpenalty=10000
\begin{tikzpicture}
"""


def build(name, lanes, nodes, edges, rows=None):
    """lanes: [(ten, rong_cm)]
    nodes: (id, kieu, lan, dx, hang, chu, rong_chu_cm)  kieu: st/en/act/dec/mrg
    edges: (tu, den, nhan, duong); duong: "--", "-|", "|-", duong TikZ tuy y (co mui ten),
           hoac "RAW:<lenh tikz>" (ghi nguyen van)."""
    out = [PREAMBLE]
    xs, acc = [], 0.0
    for _, w in lanes:
        xs.append(acc + w / 2)
        acc += w
    total = acc
    nrows = rows if rows is not None else max(n[4] for n in nodes) + 1
    top, bottom = 0.9, -(nrows - 0.4) * RS
    out.append(rf"\draw[thick] (0,{top + 0.8}) rectangle ({total},{bottom:.2f});")
    out.append(rf"\draw[thick] (0,{top}) -- ({total},{top});")
    acc = 0.0
    for i, (lane, w) in enumerate(lanes):
        out.append(rf"\node[font=\bfseries\large,align=center] at ({acc + w / 2},{top + 0.4}) {{{lane}}};")
        if i:
            out.append(rf"\draw[thick] ({acc},{top + 0.8}) -- ({acc},{bottom:.2f});")
        acc += w
    pos, kinds = {}, {}
    for nid, kind, lane, dx, row, text, width in nodes:
        x, y = xs[lane] + dx, -row * RS
        pos[nid], kinds[nid] = (x, y), kind
        opt = kind
        if kind == "act":
            opt += f",text width={(width or 4.6) * WF:.2f}cm"
        if kind == "dec":
            opt += f",text width={(width or 1.7) * WF:.2f}cm"
        text = text.replace("%", r"\%")
        out.append(rf"\node[{opt}] ({nid}) at ({x:.2f},{y:.2f}) {{{text}}};")
    for e in edges:
        a, b, label, route = (list(e) + [None] * 4)[:4]
        route = route or "--"
        if route.startswith("RAW:"):
            out.append(route[4:])
            continue
        if route not in ("--", "-|", "|-"):
            out.append(rf"\draw[arr] {route};")
            continue
        (xa, ya), (xb, yb) = pos[a], pos[b]
        src = a
        if kinds[a] == "dec" and route == "-|":
            src = f"{a}.{'west' if xb < xa else 'east'}"
        lab = ""
        if label:
            if route == "-|":
                where = "pos=0,above left" if xb < xa else "pos=0,above right"
            elif route == "--" and abs(xa - xb) < 0.05:
                where = "pos=0.45,right"
            else:
                where = "pos=0.5,above"
            lab = f"node[lbl,{where}] {{[{label}]}} "
        out.append(rf"\draw[arr] ({src}) {route} {lab}({b});")
    out.append(r"\end{tikzpicture}" + "\n" + r"\end{document}" + "\n")
    (HERE / f"{name}.tex").write_text("\n".join(out), encoding="utf-8")


def bypass(a, b, label, d=1.0, side="east"):
    """Nhanh vong ngoai tu canh cua nut quyet dinh a toi canh cung phia cua nut b."""
    sgn = 1 if side == "east" else -1
    return (a, b, None, rf"({a}.{side}) -- node[lbl,pos=0,{'above right' if sgn > 0 else 'above left'}]{{[{label}]}} ++({sgn * d},0) |- ({b}.{side})")


# ---------------- Biểu đồ hoạt động: Ví điện tử & Cờ caro đặt cược ----------------
# Hai làn: Người chơi (chỉ thao tác của người chơi) | Hệ thống (web, backend, smart contract; mọi nút kết thúc).
USR, SYS = ("Người chơi", 7.6), ("Hệ thống", 12.6)
M, R = -2.4, 3.7   # cột chính / cột phụ trong làn Hệ thống
WM, WR = 4.4, 2.9   # độ rộng chữ của ô ở cột chính / cột phụ

# 1. Đăng nhập bằng Google
build("hd-01-dang-nhap", [USR, SYS], [
    ("s", "st", 0, 0, 0, "", None),
    ("a1", "act", 0, 0, 1, "Bấm “Đăng nhập bằng Google”", 4.0),
    ("b1", "act", 1, M, 2, "Tạo state ngẫu nhiên (hạn 10 phút),\\\\chuyển sang trang chọn tài khoản Google", WM),
    ("a2", "act", 0, 0, 3.2, "Chọn tài khoản Google,\\\\đồng ý cấp quyền", 4.0),
    ("b2", "act", 1, M, 4.4, "Nhận code và state Google gửi về", WM),
    ("d1", "dec", 1, M, 5.6, "state\\\\hợp lệ?", 1.2),
    ("b3", "act", 1, M, 7.0, "Đổi code lấy ID token, lưu tài khoản,\\\\tạo phiên đăng nhập", WM),
    ("ax", "act", 1, R, 7.0, "Hiển thị\\\\thông báo lỗi", WR),
    ("d2", "dec", 1, M, 8.4, "Đã có\\\\nickname?", 1.3),
    ("a3", "act", 0, 0, 9.7, "Nhập nickname", 4.0),
    ("b4", "act", 1, M, 10.7, "Lưu nickname, chuyển vào sảnh chờ", WM),
    ("mf", "mrg", 1, 0, 11.8, "", None),
    ("e", "en", 1, 0, 12.7, "", None),
], [
    ("s", "a1"), ("a1", "b1", None, "-|"), ("b1", "a2", None, "-|"), ("a2", "b2", None, "-|"), ("b2", "d1"),
    ("d1", "b3", "Có"), ("d1", "ax", "Không", "-|"), ("b3", "d2"),
    ("d2", "a3", "Chưa", "-|"), ("d2", "b4", "Có"), ("a3", "b4", None, "|-"),
    ("b4", "mf", None, "|-"), ("ax", "mf", None, "|-"), ("mf", "e"),
])

# 2. Liên kết ví MetaMask
build("hd-02-lien-ket-vi", [USR, SYS], [
    ("s", "st", 0, 0, 0, "", None),
    ("a1", "act", 0, 0, 1, "Bấm “Kết nối ví”", 4.0),
    ("b1", "act", 1, M, 1, "Yêu cầu MetaMask cấp địa chỉ ví đang chọn", WM),
    ("b2", "act", 1, M, 2.2, "Tạo message liên kết gồm email, địa chỉ ví,\\\\nonce và thời gian", WM),
    ("a2", "act", 0, 0, 3.4, "Ký message trên MetaMask\\\\(không tốn phí)", 4.0),
    ("b3", "act", 1, M, 4.6, "Khôi phục địa chỉ ví từ chữ ký", WM),
    ("d1", "dec", 1, M, 6.0, "Chữ ký khớp, ví chưa\\\\thuộc tài khoản khác?", 2.1),
    ("b4", "act", 1, M, 7.5, "Lưu địa chỉ ví vào tài khoản", WM),
    ("ax", "act", 1, R, 7.5, "Hiển thị\\\\thông báo lỗi", WR),
    ("b5", "act", 1, M, 8.7, "Hiển thị ví đã liên kết; tên người chơi\\\\hiện trên sảnh và bảng xếp hạng", WM),
    ("mf", "mrg", 1, 0, 9.9, "", None),
    ("e", "en", 1, 0, 10.8, "", None),
], [
    ("s", "a1"), ("a1", "b1"), ("b1", "b2"), ("b2", "a2", None, "-|"), ("a2", "b3", None, "-|"), ("b3", "d1"),
    ("d1", "b4", "Có"), ("d1", "ax", "Không", "-|"), ("b4", "b5"),
    ("b5", "mf", None, "|-"), ("ax", "mf", None, "|-"), ("mf", "e"),
])


def wallet(name, first, txt_tx, check, cond, oks, err):
    nodes = [
        ("s", "st", 0, 0, 0, "", None),
        ("a1", "act", 0, 0, 1, first, 4.0),
        ("b1", "act", 1, M, 2, txt_tx, WM),
        ("a2", "act", 0, 0, 3.2, "Xác nhận giao dịch\\\\trên MetaMask", 4.0),
        ("b2", "act", 1, M, 4.4, check, WM),
        ("d1", "dec", 1, M, 5.7, cond, 1.3),
        ("ax", "act", 1, R, 7.0, err, WR),
    ]
    edges = [("s", "a1"), ("a1", "b1", None, "-|"), ("b1", "a2", None, "-|"), ("a2", "b2", None, "-|"),
             ("b2", "d1"), ("d1", "ax", "Không", "-|")]
    prev, lab, row = "d1", "Có", 7.0
    for i, t in enumerate(oks):
        nid = f"c{i}"
        nodes.append((nid, "act", 1, M, row, t, WM))
        edges.append((prev, nid, lab))
        prev, lab, row = nid, None, row + 1.2
    nodes += [("mf", "mrg", 1, 0, row, "", None), ("e", "en", 1, 0, row + 0.9, "", None)]
    edges += [(prev, "mf", None, "|-"), ("ax", "mf", None, "|-"), ("mf", "e")]
    build(name, [USR, SYS], nodes, edges)


# 3. Nạp tiền vào ví
wallet("hd-03-nap-tien",
       "Mở ví game, nhập số ETH\\\\cần nạp", "Tạo giao dịch deposit() kèm số ETH,\\\\gửi tới MetaMask",
       "Smart contract kiểm tra số tiền nạp\\\\lớn hơn 0", "Hợp lệ?",
       ["Cộng số dư ví game, ghi lịch sử “Nạp tiền”,\\\\phát sự kiện Deposited",
        "Cập nhật số dư ví game và ví MetaMask"],
       "Hiển thị lý do\\\\giao dịch bị từ chối")

# 4. Rút tiền về MetaMask
wallet("hd-04-rut-tien",
       "Mở ví game, nhập số ETH\\\\cần rút", "Tạo giao dịch withdraw(amount),\\\\gửi tới MetaMask",
       "Smart contract kiểm tra số tiền lớn hơn 0\\\\và số dư ví game", "Số dư\\\\đủ?",
       ["Trừ số dư trước, ghi lịch sử “Rút tiền”",
        "Chuyển ETH về ví MetaMask,\\\\phát sự kiện Withdrawn",
        "Cập nhật số dư ví game và ví MetaMask"],
       "Hiển thị lỗi\\\\“So du khong du”")

# 5. Chuyển tiền
wallet("hd-05-chuyen-tien",
       "Nhập nickname hoặc địa chỉ ví\\\\người nhận và số tiền",
       "Tra địa chỉ ví theo nickname, tạo\\\\giao dịch transfer(to, amount)",
       "Smart contract kiểm tra người nhận khác 0x0,\\\\khác người gửi; số tiền > 0, số dư đủ", "Hợp lệ?",
       ["Trừ ví người gửi, cộng ví người nhận",
        "Ghi lịch sử cho cả hai bên,\\\\phát sự kiện Transferred",
        "Thông báo đã chuyển, cập nhật số dư"],
       "Hiển thị lý do\\\\giao dịch bị từ chối")

# 6. Xem số dư và lịch sử giao dịch
build("hd-06-lich-su-giao-dich", [USR, SYS], [
    ("s", "st", 0, 0, 0, "", None),
    ("a1", "act", 0, 0, 1, "Bấm nút lịch sử giao dịch", 4.0),
    ("b1", "act", 1, M, 1, "Đọc balanceOf(ví) và getHistoryCount(ví)\\\\từ smart contract", WM),
    ("d1", "dec", 1, M, 2.4, "Có giao\\\\dịch?", 1.2),
    ("b2", "act", 1, M, 3.8, "Đọc getHistory(ví, start, count) theo trang", WM),
    ("ax", "act", 1, R, 3.8, "Hiển thị “Chưa\\\\có giao dịch”", WR),
    ("b3", "act", 1, M, 5.1, "Sắp xếp mới nhất trước; hiển thị loại,\\\\số tiền, đối ứng, số dư sau, thời gian", WM),
    ("mf", "mrg", 1, 0, 6.3, "", None),
    ("e", "en", 1, 0, 7.2, "", None),
], [
    ("s", "a1"), ("a1", "b1"), ("b1", "d1"), ("d1", "b2", "Có"), ("d1", "ax", "Không", "-|"),
    ("b2", "b3"), ("b3", "mf", None, "|-"), ("ax", "mf", None, "|-"), ("mf", "e"),
])

# 7. Tạo phòng và vào phòng
build("hd-07-tao-vao-phong", [USR, SYS], [
    ("s", "st", 0, 0, 0, "", None),
    ("a1", "act", 0, 0, 1, "Nhập mức cược, bấm “Tạo phòng”,\\\\xác nhận trên MetaMask", 4.4),
    ("b1", "act", 1, M, 1, "Kiểm tra số dư ví game của người tạo", WM),
    ("d1", "dec", 1, M, 2.4, "Đủ tiền\\\\cược?", 1.2),
    ("ax", "act", 1, 3.3, 2.4, "Hiển thị lỗi số\\\\dư không đủ", WR),
    ("b2", "act", 1, M, 3.8, "Trừ tiền cược, tạo ván ở trạng thái\\\\Waiting, hiện trên sảnh chờ", WM),
    ("d2", "dec", 1, M, 5.2, "Có đối thủ\\\\vào phòng?", 1.4),
    ("a2", "act", 0, 0, 6.6, "Bấm “Huỷ phòng”", 4.0),
    ("b3", "act", 1, 3.3, 6.6, "Đối thủ xác nhận\\\\joinRoom(id): trừ\\\\cược của đối thủ", WR),
    ("b5", "act", 1, M, 7.9, "Hoàn tiền cược cho người tạo,\\\\ván chuyển Cancelled", WM),
    ("b4", "act", 1, 3.3, 8.1, "Chuyển Playing, mở\\\\bàn cờ, người tạo\\\\đi trước", WR),
    ("mf", "mrg", 1, 3.3, 9.4, "", None),
    ("e", "en", 1, 3.3, 10.3, "", None),
], [
    ("s", "a1"), ("a1", "b1"), ("b1", "d1"), ("d1", "ax", "Không"), ("d1", "b2", "Có"),
    ("b2", "d2"), ("d2", "b3", "Có", "-|"), ("d2", "a2", "Chưa", "-|"), ("a2", "b5", None, "|-"), ("b3", "b4"),
    ("b4", "mf"), ("b5", "mf", None, "|-"),
    ("ax", "mf", None, "(ax.east) -- ++(0.5,0) |- (mf.east)"), ("mf", "e"),
])

# 8. Đánh cờ và trả thưởng
build("hd-08-danh-co", [USR, SYS], [
    ("s", "st", 0, 0, 0, "", None),
    ("a1", "act", 0, 0, 1, "Chọn ô trên bàn cờ, xác nhận\\\\makeMove trên MetaMask", 4.4),
    ("b1", "act", 1, M, 1, "Smart contract kiểm tra đúng lượt,\\\\còn thời gian, ô còn trống", WM),
    ("d1", "dec", 1, M, 2.5, "Hợp lệ?", 1.1),
    ("ax", "act", 1, 3.3, 2.5, "Hiển thị lỗi, giữ\\\\nguyên bàn cờ", WR),
    ("b2", "act", 1, M, 3.9, "Ghi quân lên bàn cờ, tăng số nước đi", WM),
    ("d2", "dec", 1, M, 5.2, "Đủ 5 quân\\\\liên tiếp?", 1.4),
    ("b5", "act", 1, 3.3, 5.2, "Đổi lượt cho đối thủ\\\\(đầy bàn thì hoà,\\\\hoàn cược)", WR),
    ("b3", "act", 1, M, 6.6, "Kết thúc ván, cộng 98% hũ cược cho\\\\người thắng, 2% phí sàn", WM),
    ("b4", "act", 1, M, 7.9, "Phát sự kiện GameEnded, hiển thị kết quả,\\\\tô sáng 5 quân thắng", WM),
    ("mf", "mrg", 1, 3.3, 9.1, "", None),
    ("e", "en", 1, 3.3, 10.0, "", None),
], [
    ("s", "a1"), ("a1", "b1"), ("b1", "d1"), ("d1", "ax", "Không"), ("d1", "b2", "Có"),
    ("b2", "d2"), ("d2", "b5", "Không"), ("d2", "b3", "Có"), ("b3", "b4"),
    ("b4", "mf", None, "|-"), ("b5", "mf"),
    ("ax", "mf", None, "(ax.east) -- ++(0.5,0) |- (mf.east)"), ("mf", "e"),
])

# 9. Đầu hàng / nhận thắng khi đối thủ hết giờ
build("hd-09-dau-hang-het-gio", [USR, SYS], [
    ("s", "st", 0, 0, 0, "", None),
    ("a1", "act", 0, 0, 1, "Bấm “Đầu hàng” hoặc “Nhận thắng”\\\\khi đối thủ hết giờ, xác nhận\\\\trên MetaMask", 4.6),
    ("d0", "dec", 1, M, 2.4, "Loại\\\\thao tác?", 1.3),
    ("b2", "act", 1, M, 3.9, "Kiểm tra đã quá 5 phút và người gọi\\\\là đối thủ của người hết giờ", WM),
    ("b1", "act", 1, R, 3.9, "Xác định đối thủ\\\\của người đầu hàng\\\\là người thắng", WR),
    ("d1", "dec", 1, M, 5.3, "Hợp lệ?", 1.1),
    ("m1", "mrg", 1, R, 5.3, "", None),
    ("ax", "act", 1, M, 6.6, "Hiển thị lỗi “Đối thủ vẫn còn thời gian”", WM),
    ("b3", "act", 1, R, 6.6, "Kết thúc ván, cộng\\\\thưởng cho người\\\\thắng, thu 2% phí", WR),
    ("b4", "act", 1, R, 8.0, "Phát sự kiện\\\\GameEnded, hiển\\\\thị kết quả trận", WR),
    ("mf", "mrg", 1, 0, 9.3, "", None),
    ("e", "en", 1, 0, 10.2, "", None),
], [
    ("s", "a1"), ("a1", "d0", None, "-|"), ("d0", "b2", "Nhận thắng"), ("d0", "b1", "Đầu hàng", "-|"),
    ("b2", "d1"), ("d1", "ax", "Không"), ("d1", "m1", "Có"), ("b1", "m1"), ("m1", "b3"), ("b3", "b4"),
    ("b4", "mf", None, "|-"), ("ax", "mf", None, "|-"), ("mf", "e"),
])

# 10. Đồng bộ và xem bảng xếp hạng
build("hd-10-bang-xep-hang", [USR, SYS], [
    ("s", "st", 0, 0, 0, "", None),
    ("a1", "act", 0, 0, 1, "Mở bảng xếp hạng\\\\hoặc sảnh chờ", 4.0),
    ("b1", "act", 1, M, 1, "Đọc sự kiện GameEnded mới\\\\từ block cuối đã đồng bộ", WM),
    ("d1", "dec", 1, M, 2.4, "Có trận\\\\mới?", 1.2),
    ("b2", "act", 1, M, 3.8, "Gọi getGame(id), lưu trận vào bảng\\\\matches, cập nhật block cuối", WM),
    ("m0", "mrg", 1, M, 4.9, "", None),
    ("b3", "act", 1, M, 5.8, "Tổng hợp số trận, thắng, thua, hoà,\\\\lãi lỗ theo ví", WM),
    ("b4", "act", 1, M, 7.0, "Ghép nickname theo ví đã liên kết,\\\\sắp xếp thứ hạng", WM),
    ("b5", "act", 1, M, 8.2, "Hiển thị bảng xếp hạng và top 5 cao thủ", WM),
    ("e", "en", 1, M, 9.1, "", None),
], [
    ("s", "a1"), ("a1", "b1"), ("b1", "d1"), ("d1", "b2", "Có"), bypass("d1", "m0", "Không", 2.9),
    ("b2", "m0"), ("m0", "b3"), ("b3", "b4"), ("b4", "b5"), ("b5", "e"),
])
