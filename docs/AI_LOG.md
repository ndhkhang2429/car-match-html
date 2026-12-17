# Nhật ký dùng AI

| Việc | Công cụ | AI làm gì | Bạn phải sửa gì |
|------|---------|-----------|-----------------|
| Khung dự án | Claude Code | Tạo trang Canvas, ES modules, dev server, `npm test` / `npm run check` | Lệnh test `node --test tests/` báo "Cannot find module" trên Node 22; tôi đổi thành `node --test` để Node tự tìm file `*.test.js`. |
| Luật chơi cốt lõi | Claude Code | Đọc file màn và báo lỗi rõ ràng, BFS tìm đường ra, `Game.tap()` trả về event, unit test | Yêu cầu ghi mặc định chỉ mở cạnh trên; tôi chọn giữ field `exits` nhưng mặc định mở cả 4 cạnh. |
| Luật lối ra | Claude Code | Cho xe ra ở bất kỳ cạnh nào của bãi | Sai so với game gốc (ảnh màn 11): xe phải ra đúng ô cổng, xe đứng ở cổng chặn xe phía sau. Tôi yêu cầu đổi sang ô cổng. |
| Vẽ + hoạt cảnh xe | Claude Code | Renderer canvas; bản đầu cho xe nhảy thẳng lên holder | Không giống game gốc: tôi yêu cầu xe chạy theo đường ra cổng rồi vào ô holder như vào chỗ đỗ. |
| Màn hình UI | Claude Code | Menu, chọn màn có khoá, HUD, panel thắng/thua/lỗi; sau đó làm giao diện kiểu "candy" (nền hồng, nút kẹo) và vẽ lại màn chơi bằng Canvas (sàn, tường nổi, xe có kính và bóng đổ) | Phong cách candy không hợp game xe; tôi tự code lại menu, chọn màn và panel sang phong cách "turbo" (nền garage tối, vàng/cam), rồi cho AI vẽ màn chơi theo đúng tông đó. |
| Solver + 5 màn | Claude Code | Solver DFS có nhớ trạng thái, `npm run check`, chỉnh 5 màn theo tỉ lệ thắng mô phỏng (100→14%) | Tôi tự thiết kế lại màn 2–5. Bản đầu màn 5 dễ hơn màn 4 (greedy 77% so với 74%) vì tôi xếp xe cùng màu thành cụm; tôi dùng `npm run check` để phát hiện, rồi trộn màu, thêm màu và đường hầm, còn 11%. |
| Hiệu ứng + âm thanh | Claude Code | Xe chạy ease-out, nổ bộ ba có hạt, âm thanh WebAudio, nút tắt tiếng, rung; sau đó thanh trượt âm lượng 0–100% (master GainNode, lưu cài đặt) | Bản đầu chỉ có tắt/mở tiếng; tôi yêu cầu để người chơi tự điều chỉnh được âm lượng. |
| Review + sửa lỗi | Claude Code | Tự review, tìm 14 lỗi (dev server sập, lộ file, âm thanh iPhone, cảm ứng, HUD máy nhỏ…) và sửa từng lỗi | AI định làm thêm bố cục màn hình ngang; game chỉ chơi dọc nên tôi đổi sang lớp phủ nhắc xoay máy. |
| Tim | Claude Code | Hàm thuần có test: trừ tim khi vào màn, trả lại khi thắng, hồi 1 tim mỗi 30 phút | Không phải sửa; tôi tự chơi thử để kiểm tra. |
| Vàng | Claude Code | Thưởng vàng lần thắng đầu, mời +3 ô khi thua vì đầy holder, trả vàng để giữ tim | Không phải sửa; tôi tự chơi thử để kiểm tra. |
| Nhật ký AI | Claude Code | Ghi nhật ký khoảng 30 dòng, mỗi dòng rất dài | Đề yêu cầu 5–15 dòng theo mẫu; tôi yêu cầu gom lại và viết lại theo đúng mẫu. |
| 4 trợ giúp | Claude Code | Hoàn tác, tráo (solver kiểm tra vẫn thắng được), đẩy 2 xe ra khu chờ, nam châm; túi đồ 2 lượt free rồi mua bằng vàng; test | Hoàn tác làm xe nhảy thẳng về chỗ cũ; tôi yêu cầu xe chạy ngược lại đúng đường lúc đi ra. |
| Đường hầm | Claude Code | Luật đường hầm (ô `@`, hàng xe chờ, xe ra khi ô trước cửa trống), solver hỗ trợ hầm, vẽ hầm có số, thiết kế lại màn 2–5 | Xe trong mỗi hầm chỉ có một màu nên quá dễ đoán; tôi yêu cầu trộn nhiều màu trong cùng một hầm. |
| Lập kế hoạch 72h | Claude (chat) | Chia buổi, viết CLAUDE.md và prompt mẫu | Sửa luật cổng ra sau khi chơi game gốc. |
