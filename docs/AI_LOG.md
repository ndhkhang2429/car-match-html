# AI usage log

| Task | Tool | What the AI did | What I fixed |
|------|------|-----------------|--------------|
| Setup | Claude Code | Project skeleton: Canvas page, ES modules, dev server, `npm test` / `npm run check` | Viết CLAUDE.md (bối cảnh, luật chơi, kiến trúc, quy tắc làm việc) để định hướng AI từ đầu. |
| Core rules | Claude Code | Level parsing with clear errors, BFS exit path, `Game.tap()` returning events, unit tests | Chọn luật ra cổng cho bản đầu; khi yêu cầu mới đổi mặc định, giữ field `exits` mặc định mở 4 cạnh. |
| Exit gates | Claude Code | Changed exits from whole sides to gate cells; level 1 redesigned | So với game gốc (ảnh màn 11): xe phải ra đúng ô cổng, xe đứng ở cổng chặn xe phía sau. Luật "ra mọi cạnh" sai nên tôi yêu cầu đổi. |
| Rendering + drive | Claude Code | Canvas renderer, ring road, cars drive along the path into their holder slot, matches pop after all 3 park | Yêu cầu xe chạy thật ra cổng rồi vào ô holder như vào chỗ đỗ, thay vì nhảy thẳng lên holder. |
| UI screens | Claude Code | Menu, level select with locks, HUD, win/lose/error panels, restart builds a new Game | — |
| Solver + levels | Claude Code | DFS solver with memo, check tool, 5 levels tuned by simulated win rate (100→14%) | Đặt mục tiêu độ khó 5 level (100/85/60/35/15%), level 1 phải tự dạy luật. |
| Juice + audio | Claude Code | Ease-out drive, pop + particles, WebAudio sounds, mute, vibration | — |
| Code review | Claude Code | Strict review (14 findings); fixed dev-server crash and file exposure, iPhone audio, mobile touch, small-screen HUD, load race, memory leak | Yêu cầu review khắt khe và duyệt từng lỗi trước khi sửa; chỉ ra game chỉ chơi màn dọc nên dùng lớp phủ nhắc xoay máy. |
| Hearts | Claude Code | Hearts as pure tested functions: spend at start, refund on win, refill every 30 min | Chọn "chỉ mất tim khi thua" giống game gốc; tối đa 5 tim, hồi 30 phút. |
| Gold | Claude Code | Gold wallet, first-win reward, +3 slots offer, pay to keep a heart, tests | Thiết kế luồng vàng: thưởng 20 chỉ lần thắng đầu; thua thì mời +3 ô (1 lần/ván), rồi mời giữ tim; chốt giá 50/30/20. |
| Git + deploy | Claude Code | 6 feature commits, README, live-site checks | Tự commit/push, bật GitHub Pages, gắn tag bản nộp và làm tính năng mới trên nhánh riêng; ghi rõ trong README việc commit gom lúc đầu. |
