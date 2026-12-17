# Nhật ký dùng AI

| Việc | Công cụ | AI làm gì | Bạn phải sửa gì |
|------|---------|-----------|-----------------|
| Khung dự án | Claude Code | Tạo trang Canvas, ES modules, dev server, `npm test` / `npm run check` | — |
| Luật chơi cốt lõi | Claude Code | Đọc file màn và báo lỗi rõ ràng, BFS tìm đường ra, `Game.tap()` trả về event, unit test | — |
| Luật lối ra | Claude Code | Cho xe ra ở bất kỳ cạnh nào của bãi | Sai so với game gốc (ảnh màn 11): xe phải ra đúng ô cổng, xe đứng ở cổng chặn xe phía sau. Tôi yêu cầu đổi sang ô cổng. |
| Vẽ + hoạt cảnh xe | Claude Code | Renderer canvas; bản đầu cho xe nhảy thẳng lên holder | Không giống game gốc: tôi yêu cầu xe chạy theo đường ra cổng rồi vào ô holder như vào chỗ đỗ. |
| Màn hình UI | Claude Code | Menu, chọn màn có khoá, HUD, panel thắng/thua/lỗi; sau đó làm giao diện kiểu "candy" (nền hồng, nút kẹo) và vẽ lại màn chơi bằng Canvas (sàn, tường nổi, xe có kính và bóng đổ) | Phong cách candy không hợp game xe; tôi tự code lại menu, chọn màn và panel sang phong cách "turbo" (nền garage tối, vàng/cam), rồi cho AI vẽ màn chơi theo đúng tông đó. |
| Solver + 5 màn | Claude Code | Solver DFS có nhớ trạng thái, `npm run check`, chỉnh 5 màn theo tỉ lệ thắng mô phỏng (100→14%) | — |
| Hiệu ứng + âm thanh | Claude Code | Xe chạy ease-out, nổ bộ ba có hạt, âm thanh WebAudio, nút tắt tiếng, rung | tôi chỉnh lại để người chơi tự điều chỉnh được âm lượng |
| Review + sửa lỗi | Claude Code | Tự review, tìm 14 lỗi (dev server sập, lộ file, âm thanh iPhone, cảm ứng, HUD máy nhỏ…) và sửa từng lỗi | AI định làm thêm bố cục màn hình ngang; game chỉ chơi dọc nên tôi đổi sang lớp phủ nhắc xoay máy. |
| Tim | Claude Code | Hàm thuần có test: trừ tim khi vào màn, trả lại khi thắng, hồi 1 tim mỗi 30 phút | Không phải sửa; tôi tự chơi thử để kiểm tra. |
| Vàng | Claude Code | Thưởng vàng lần thắng đầu, mời +3 ô khi thua vì đầy holder, trả vàng để giữ tim | Không phải sửa; tôi tự chơi thử để kiểm tra. |
| Nhật ký AI | Claude Code | Ghi nhật ký khoảng 30 dòng, mỗi dòng rất dài | Đề yêu cầu 5–15 dòng theo mẫu; tôi yêu cầu gom lại và viết lại theo đúng mẫu. |
| Âm lượng | Claude Code | Thanh trượt âm lượng 0–100% (menu + panel Sound từ HUD), master GainNode, lưu cài đặt, nghe thử khi thả tay | — |
| 4 trợ giúp | Claude Code | Hoàn tác, tráo (solver kiểm tra vẫn thắng được), đẩy 2 xe ra khu chờ, nam châm; túi đồ 2 lượt free rồi mua bằng vàng; test | Hoàn tác làm xe nhảy thẳng về chỗ cũ; tôi yêu cầu xe chạy ngược lại đúng đường lúc đi ra. |
| Đường hầm | Claude Code | Luật đường hầm (ô `@`, hàng xe chờ, xe ra khi ô trước cửa trống), solver hỗ trợ hầm, vẽ hầm có số, thiết kế lại màn 2–5 | — |
| Lập kế hoạch 72h | Claude (chat) | Chia buổi, viết CLAUDE.md và prompt mẫu | Sửa luật cổng ra sau khi chơi game gốc |
