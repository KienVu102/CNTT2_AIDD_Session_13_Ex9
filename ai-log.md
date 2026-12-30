# Nhật ký giao việc

## 1. Lời giao đã dùng

| Lần | Lời giao (chép nguyên văn) | Agent trả về gì | Bạn kiểm thế nào |
|---|---|---|---|
| 1 | làm xong up lên git kia | Agent liệt kê các đường API và trường hợp chưa có test, tạo `tests/additional.api.test.js` (6 test mới) và commit (`ea371b8`) trước khi refactor; tách các đường `/api/bookings*` sang `server/bookings.js` (`9c1e568`) giữ nguyên hành vi và không sửa file test; chạy `node --test` (33/33 pass), build `dist/` bằng Vite, tạo `answers.md`, `ai-log.md`, `evidence/`, và đẩy lên repo GitHub `CNTT2_AIDD_Session_13_Ex9`. | Chạy `node --test` kiểm tra 33/33 test pass, xem `git log --stat` xác nhận commit test đứng trước commit refactor và commit refactor không chạm vào file test. |

## 2. Một chỗ agent làm lệch hoặc làm thiếu

- Lệch gì: Agent trình duyệt (`browser` subagent) không kết nối được với Chrome để thực hiện thao tác đặt, hủy một lịch và hủy chuỗi lặp trực tiếp trên giao diện web.
- Phát hiện bằng cách nào: Thông báo lỗi từ `chrome_devtools` MCP (`Could not find DevToolsActivePort`, Chrome chưa bật `chrome://inspect/#remote-debugging`).
- Đã xử lý và kiểm lại ra sao: Đã ghi nhận rõ trong `answers.md`, kiểm tra build frontend (`vite build`) thành công và xác minh toàn bộ luồng đặt đơn, đặt chuỗi lặp, hủy đơn và hủy chuỗi lặp thông qua bộ 33 test API tự động (`evidence/test-after-refactor.txt`).
