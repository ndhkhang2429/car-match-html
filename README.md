# Car Match — bản làm lại bằng HTML5

Một bãi đỗ xe kẹt cứng: chạm đúng xe, đúng thứ tự để dọn sạch bãi trước khi hàng chờ phía trên bị lấp đầy.
Viết bằng JavaScript thuần trên Canvas 2D, mở bằng trình duyệt là chơi được, trên máy tính hay điện thoại (cầm dọc).

| Bản chơi | Video | Nhật ký AI |
|----------|-------|------------|
| https://ndhkhang2429.github.io/car-match-html/ | https://youtu.be/JP76hHZKBkQ | [docs/AI_LOG.md](docs/AI_LOG.md) |

> Gửi người chấm: hết tim thì bấm *Refill hearts (for testing)* trên bảng "Out of hearts" để chơi tiếp ngay.

---

## Bốn câu hỏi của đề

### 1. Bạn chọn game nào, và vì sao?

Tôi chọn **Car Match – Traffic Puzzle**. Người chơi chỉ có đúng một thao tác là chạm, nhưng mỗi lần chạm
đều phải cân nhắc vì hàng chờ chỉ có 7 chỗ. Câu hỏi "xe này có ra được không" thực chất là bài toán tìm
đường trên lưới, nên tôi tách được toàn bộ luật ra khỏi phần hình ảnh, viết test cho nó và để máy tự giải
thử từng màn. Màn chơi chỉ là vài dòng ký tự trong file JSON, nên thiết kế và chỉnh màn rất nhanh.
Với tôi (quen Unity) đây cũng là dịp làm một game hoàn chỉnh mà không có engine đỡ.

### 2. Bạn làm được gì, chưa làm được gì?

**Đã làm được**

| Phần | Nội dung |
|------|----------|
| Vòng chơi | Chạm xe, xe tìm đường ra cổng rồi chạy vào hàng chờ, xếp cạnh xe cùng màu; đủ ba xe thì nổ. Có thắng, thua, Restart, chơi lại, sang màn, về menu. |
| Màn chơi | 5 màn, mỗi màn một file JSON, mở khoá lần lượt. Thêm màn mới không đụng tới code. |
| Cơ chế phụ | Xe bị che "?" và đường hầm nhả xe ra từng chiếc. |
| Meta | Tim (tối đa 5, hồi sau 30 phút), vàng để cứu ván thua hoặc mua trợ giúp, 4 trợ giúp. |
| Cảm giác | Xe chạy theo đúng đường đi, hiệu ứng nổ, âm thanh tạo bằng WebAudio, chỉnh âm lượng, rung. |
| Thiết bị | Đã chơi thử trên điện thoại thật: chạm mượt, khung hình vừa màn hình. |
| Công cụ | Solver: `npm run check` xác nhận cả 5 màn giải được và đo độ khó; 73 unit test cho phần luật. |

**Chưa làm được**

1. Các màn có độ khó chênh lệch không đều nhau: bot thắng 82%, 78%, 74% ở màn 2, 3, 4 (gần như bằng nhau),
   rồi rơi xuống 11% ở màn 5.
2. Chưa làm chế độ giới hạn thời gian (đề để tuỳ chọn).
3. Độ khó được đo khi không dùng trợ giúp, nên tôi chưa biết trợ giúp làm màn dễ đi bao nhiêu.
4. Tim và vàng lưu trong localStorage của trình duyệt, nên chỉnh giờ máy hay xoá dữ liệu là gian lận được
   (nếu là app có server thì chặn được).

### 3. Màn 5 khó hơn màn 1 ở chỗ nào? Bạn tăng độ khó bằng cách nào?

Mỗi màn mang theo một thứ mới, và con số cuối dòng là tỉ lệ thắng của một bot chơi "tham" (xem phần số liệu):

| Màn | Thứ mới người chơi gặp | Xe | Màu | Bot thắng |
|-----|------------------------|----|-----|-----------|
| 1 | Luật cơ bản: ba làn thẳng, ba màu | 9 | 3 | 100% |
| 2 | Đường hầm: số trên hầm là số xe còn bên trong | 12 | 4 | 82% |
| 3 | Xe bị che "?", chỉ lộ màu khi có đường ra | 18 | 6 | 78% |
| 4 | Hầm và xe che cùng lúc | 24 | 6 | 74% |
| 5 | Hai hầm, 12 xe che, chỉ 2 cổng ra | 30 | 8 | 11% |

Ở màn 1, chạm bừa vẫn thắng, nên người chơi tự hiểu luật mà không cần chữ hướng dẫn. Ở màn 5, số màu (8)
đã nhiều hơn số chỗ trong hàng chờ (7): chỉ cần kéo ra vài xe lẻ màu là hàng chờ kín. Ba xe cùng màu lại bị
tôi đặt ở ba làn, ba độ sâu khác nhau, một phần nằm sau dấu "?" hoặc còn trong hầm, nên người chơi buộc
phải nhớ và tính trước.

Những "núm vặn" tôi dùng để chỉnh: số màu so với số chỗ trong hàng chờ, khoảng cách giữa các xe cùng màu,
số cổng ra và cách tường chia bãi thành làn, số xe bị che hoặc nằm trong hầm. Sau mỗi lần chỉnh tôi chạy
`npm run check`: màn phải giải được, và tỉ lệ thắng của bot phải thấp hơn màn trước. Lần đầu tôi xếp các xe
cùng màu thành cụm và màn 5 còn dễ hơn màn 4; nhờ con số này tôi mới phát hiện ra.

### 4. Nếu có thêm 1 tuần, bạn làm gì trước tiên?

Việc đầu tiên là **cân lại màn 2–4** cho tỉ lệ thắng giảm dần đều, kiểu 100 → 80 → 60 → 40 → 15%,
vì đây là điểm yếu rõ nhất và tôi đã có sẵn công cụ đo. Tiếp theo:

1. Nhờ vài người chơi thử trên điện thoại, ghi lại họ bỏ cuộc ở màn nào.
2. Tích hợp SDK quảng cáo để dùng khi hồi sinh, nhân đôi phần thưởng,...
3. Thêm màn, chế độ giới hạn thời gian và một đoạn hướng dẫn ngắn.

---

## Luật chơi

1. Chạm một xe. Nếu từ chỗ nó có một lối đi qua các ô trống (lên, xuống, trái, phải) tới một ô cổng,
   xe chạy ra và vào hàng chờ. Không có lối thì xe chỉ lắc nhẹ.
2. Cổng là các ô riêng trên viền bãi; phần viền còn lại là hàng rào. Xe đang đứng ở ô cổng thì ra được
   ngay, và nó chắn lối của các xe phía sau.
3. Xe mới vào hàng chờ đứng ngay sau những xe cùng màu; gom đủ ba xe cùng màu thì chúng biến mất.
4. Dọn sạch bãi, hầm và hàng chờ là thắng. Hàng chờ đầy mà không có bộ ba, hoặc không còn xe nào đi được, là thua.
5. Xe "?" giấu màu cho tới lúc có lối ra. Đường hầm chắn như tường; khi ô trước cửa hầm trống, xe kế tiếp
   trong hầm chạy ra ô đó.

## Tim, vàng và trợ giúp

| Hệ thống | Hoạt động thế nào |
|----------|-------------------|
| Tim | Tối đa 5. Vào màn giữ 1 tim, thắng thì được trả lại, nên chỉ mất khi thua hoặc bỏ dở. Cứ 30 phút hồi 1 tim, kể cả lúc tắt game. |
| Vàng | Có sẵn 50. Thắng một màn lần đầu được thêm 20, chơi lại không có. |
| Cứu ván | Thua vì hàng chờ đầy: trả 30 vàng để có thêm 3 chỗ (mỗi lượt chơi một lần). Sau đó có thể trả 20 vàng để khỏi mất tim. |
| Hoàn tác (20) | Xe vừa đi chạy ngược đường cũ về chỗ. |
| Tráo (30) | Đổi màu các xe trong bãi; chỉ giữ cách đổi mà máy giải thử vẫn thắng được. |
| Đẩy 2 xe (40) | Hai xe đầu hàng chờ lên một hàng phụ phía trên; chạm vào để trả chúng về. |
| Nam châm (50) | Kéo về đủ bộ ba cho màu đang có nhiều nhất trong hàng chờ. |

Mỗi trợ giúp có 2 lượt miễn phí; hết lượt thì trả bằng vàng theo giá trong ngoặc.
Mỗi màu xe có thêm một ký hiệu (●■▲◆★▼♥✚) cho người khó phân biệt màu.

## Số liệu 5 màn

Lấy từ `npm run check`, mỗi kiểu bot chơi 1000 ván với seed cố định:

| # | Tên | Bãi | Xe | Màu | Xe "?" | Xe trong hầm | Hàng chờ tối thiểu | Bot ngẫu nhiên | Bot tham |
|---|-----|-----|----|-----|--------|--------------|--------------------|----------------|----------|
| 1 | First Drive    | 5×3 | 9  | 3 | 0  | 0 | 6 | 100% | 100% |
| 2 | The Tunnel     | 5×5 | 12 | 4 | 0  | 4 | 3 | 46%  | 82%  |
| 3 | Hidden Grid    | 7×7 | 18 | 6 | 8  | 0 | 3 | 3%   | 78%  |
| 4 | Tunnel & Fog   | 7×8 | 24 | 6 | 10 | 3 | 3 | 2%   | 74%  |
| 5 | Overdrive Maze | 7×9 | 30 | 8 | 12 | 6 | 4 | 0%   | 11%  |

*Bot tham* gom bộ ba ngay khi có thể, còn lại chạm ngẫu nhiên. *Hàng chờ tối thiểu* là số chỗ ít nhất mà
người chơi giỏi nhất vẫn thắng được.

Ở game này mỗi lần chạm luôn đưa đúng một xe ra, nên số lần chạm để thắng luôn bằng số xe. Vì vậy tôi
không đo "số bước", mà đo hàng chờ phải chật tới mức nào thì màn mới hết đường thắng.

## Tự thêm màn 6

Không cần sửa dòng code nào:

1. Tạo file `levels/level-06.json`, ví dụ:
   ```json
   {
     "name": "My Level",
     "holderSize": 7,
     "exits": [{ "side": "top", "index": 2 }],
     "grid": [
       "A.B",
       "B#A",
       "ABB"
     ],
     "tunnels": []
   }
   ```
2. Ghi thêm `"level-06.json"` vào mảng `levels` trong `levels/index.json`.
3. Chạy `npm run check`. Nếu file viết sai, tool chỉ ra chỗ sai; nếu đúng, nó cho biết màn có giải được không.

Ký hiệu trong `grid`: `.` ô trống · `#` tường · `A`–`H` xe theo màu · `a`–`h` xe bị che · `@` đường hầm.
`exits` gồm `side` (`top`, `bottom`, `left`, `right`) và `index` (cột hoặc hàng, đếm từ 0).
`tunnels` là tuỳ chọn: `{ "col", "row", "dir", "cars" }`, với `cars` là các xe theo thứ tự ra.
Số xe của mỗi màu, cộng cả xe trong hầm, phải chia hết cho 3.

## Công cụ giải màn

```
npm run check                 # kiểm tra mọi màn và in bảng số liệu
npm run check -- --solution   # in kèm một thứ tự chạm để thắng
```

Công cụ thử từng xe đang đi được, đi sâu dần cho tới khi thắng hoặc bế tắc rồi quay lại thử nhánh khác.
Điểm giúp nó chạy nhanh: hàng chờ chỉ phụ thuộc vào việc *những xe nào* đã ra khỏi bãi, không phụ thuộc
thứ tự, nên một tập xe còn lại đã từng dẫn tới thua thì lần sau bỏ qua luôn. Công cụ gọi đúng class `Game`
mà bản chơi dùng, nên luật của nó không thể khác luật trong game. Trợ giúp "Tráo" cũng nhờ nó để loại
những cách đổi màu làm màn hết đường thắng.

## Code được tổ chức thế nào

```
index.html, styles.css
src/
  config.js        mọi con số chỉnh được: kích thước, tốc độ, màu, giá
  main.js          khởi động, đọc levels/index.json và nối các phần lại
  core/            phần luật, không đụng tới trang web, chạy được trong Node
    level.js       đọc và kiểm tra file màn
    board.js       lưới ô và BFS tìm lối ra
    game.js        luật, hàng chờ, thắng/thua, trợ giúp, đường hầm; tap() trả về một event
    solver.js      giải màn, hàng chờ tối thiểu, tỉ lệ thắng của bot
    hearts.js      trừ, trả và hồi tim theo thời gian
  render/
    renderer.js    vẽ Canvas và chạy hoạt cảnh từ các event
  ui/
    ui.js          menu, chọn màn, thanh trên cùng, các bảng thông báo
    progress.js    lưu tiến độ, vàng, trợ giúp, âm lượng (localStorage)
  audio/
    sfx.js         tạo âm thanh bằng WebAudio
levels/            index.json (bảng màu, thứ tự màn) và level-01..05.json
tools/             serve.mjs (server tĩnh), check-levels.mjs (công cụ giải màn)
tests/             unit test cho src/core (node:test)
docs/AI_LOG.md     nhật ký dùng AI
```

Quyết định quan trọng nhất là để luật và hình ảnh không phụ thuộc nhau: `Game.tap()` cập nhật trạng thái
ngay lập tức và trả về một event mô tả chuyện vừa xảy ra; `renderer.js` nhận event đó và diễn lại từ từ.
Vì vậy luật test được trong Node mà không cần trình duyệt, và người chơi chạm liên tục cũng không phải chờ
xe chạy xong.

## Chạy trên máy

Chỉ cần Node.js để chạy server, test và công cụ; bản thân game là file tĩnh.

```
npm start        # http://localhost:8080/
npm test         # unit test phần luật
npm run check    # giải và đo các màn
```

Mọi đường dẫn đều tương đối, nên đẩy lên GitHub Pages là chạy, không có bước build.

## Về việc dùng AI

Tôi làm project này cùng Claude Code, theo bộ quy tắc trong `CLAUDE.md`. [docs/AI_LOG.md](docs/AI_LOG.md)
ghi lại từng giai đoạn: AI đã làm gì và tôi phải sửa gì.

Ngày 16/12/2026 tôi mới nhớ ra là chưa commit lần nào, nên phần việc từ đầu tới 5 màn đầu tiên được đưa lên
cùng lúc, tách thành 6 commit theo tính năng. Sau đó mỗi việc là một commit riêng. Bản nhật ký chi tiết
trước khi rút gọn vẫn còn trong lịch sử git của `docs/AI_LOG.md`.

## Bản quyền

Xe, bãi và đường đều được vẽ bằng code, không có file ảnh. Âm thanh được tạo trực tiếp bằng WebAudio
(`src/audio/sfx.js`), không có file âm thanh. Chữ dùng font sẵn có của hệ điều hành. Tôi chỉ học cách chơi
của game gốc; mọi dòng code, hình vẽ và màn chơi ở đây đều làm riêng cho project này.
