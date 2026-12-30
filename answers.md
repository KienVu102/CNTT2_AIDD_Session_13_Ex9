# Báo cáo Bài 09 - Tách phần lịch ra file riêng

## 1. Liệt kê đường API và các trường hợp chưa có test

| Đường API | Đã có test trước đó | Trường hợp chưa có test |
|---|---|---|
| `GET /api/health` | Kiểm tra trả về `200` khi server sống | — |
| `GET /api/rooms` | `GET /api/rooms?date=...` với 1 slot đặt | Gọi không có `?date` (không trả `bookedSlots`); lọc bỏ lịch `cancelled` và sắp xếp `bookedSlots` tăng dần theo `startTime` |
| `GET /api/bookings` | Lọc theo `?owner=Nam` và gọi không tham số | `owner` là chuỗi rỗng hoặc không tồn tại |
| `POST /api/bookings` | Đặt đơn, trùng giờ, nối tiếp, khác phòng, JSON lỗi, title rỗng/khoảng trắng, ngày không tồn tại, phòng không tồn tại, lặp `weeks < 2`, trùng một phần (`skipConflicts`) | `owner` rỗng/chỉ khoảng trắng; `weeks > 12` hoặc không phải số nguyên; tất cả các tuần đều trùng (`409`); đặt trùng giờ khi có `skipConflicts: true` nhưng 0 tuần trống |
| `PATCH / POST /api/bookings/:id/cancel` | `PATCH` hủy đơn, hủy `following` trên chuỗi lặp, lịch không tồn tại (`404`), JSON lỗi (`400`), lịch đã bắt đầu/qua (`409`) | Gọi bằng phương thức `POST` với body rỗng; hủy lại lịch đã `cancelled` (idempotent `200`, `cancelledIds: []`); `scope: 'following'` khi toàn bộ lịch còn lại đã bắt đầu/qua (`409`); `scope: 'following'` trên lịch không thuộc chuỗi lặp |
| `PATCH /api/bookings/:id/reschedule` | Đổi giờ hợp lệ (`200`), trùng giờ (`409`), không tồn tại (`404`), khung giờ sai (`400`), lịch đã hủy/quá khứ/đang diễn ra (`409`) | Body JSON hỏng (`400`) |
| Đường `/api/*` không tồn tại | Chưa có | Trả về `404 {error: 'Không tìm thấy'}` |

### Các trường hợp đã chọn viết test (trong `tests/additional.api.test.js`, commit trước refactor)
1. `GET /api/rooms` không có `?date` trả về danh sách phòng không có `bookedSlots`; có `?date` thì loại bỏ lịch đã hủy và sắp xếp `bookedSlots` tăng dần.
2. `POST /api/bookings` từ chối `owner` rỗng/chỉ chứa khoảng trắng với mã `400`.
3. `POST /api/bookings` từ chối `weeks > 12` hoặc `weeks` không nguyên (`400`), và trả về `409` khi tất cả các tuần đều trùng dù bật `skipConflicts: true`.
4. `POST /api/bookings/:id/cancel` với body rỗng hủy lịch đơn và hủy lại lịch đã hủy trả về `200` với `cancelledIds: []`.
5. `PATCH /api/bookings/:id/cancel` với `scope: 'following'` trả về `409` khi tất cả các buổi còn lại đều đã bắt đầu hoặc đã qua.
6. `PATCH /api/bookings/:id/reschedule` với JSON hỏng trả về `400` và đường `/api/*` không tồn tại trả về `404`.

## 2. Hành vi lạ ghi nhận (giữ nguyên, không sửa trong commit refactor)
- `POST /api/bookings/:id/cancel` được chấp nhận song song với `PATCH /api/bookings/:id/cancel`.
- Hủy một lịch tương lai đã ở trạng thái `cancelled` vẫn trả `200` với `cancelledIds: []` (idempotent), trong khi đổi giờ lịch đã hủy trả `409`.
- Tham số `scope` trong `/cancel` nếu truyền giá trị khác `'following'` sẽ âm thầm mặc định thành `'single'` thay vì báo lỗi `400`.
- `GET /api/bookings?owner=` (chuỗi rỗng) trả về toàn bộ danh sách lịch đặt.

## 3. So sánh số test trước và sau refactor

| Thời điểm | Số suite | Tổng số test | Pass | Fail |
|---|---|---|---|---|
| Ban đầu (`starter-booking-app`) | 3 | 27 | 27 | 0 |
| Sau khi bổ sung test (commit `ea371b8`) | 4 | 33 | 33 | 0 |
| Sau khi tách sang `server/bookings.js` (commit `9c1e568`) | 4 | 33 | 33 | 0 |

## 4. Danh sách file thay đổi trong commit refactor (`9c1e568`)
- `server/bookings.js` (tạo mới): chứa `handleBookingRoutes` xử lý `GET /api/bookings`, `POST /api/bookings`, `PATCH|POST /api/bookings/:id/cancel`, `PATCH /api/bookings/:id/reschedule`.
- `server/index.js` (chỉnh sửa, `+3 / -203` dòng): gọi `handleBookingRoutes` thay cho các khối xử lý lịch trực tiếp.
- Các file test (`tests/*.test.js`): **không chỉnh sửa** trong commit refactor.

## 5. Kiểm tra mở web
- Đã chạy `vite build` tạo bundle `dist/` và khởi động server tại `http://127.0.0.1:5191`.
- Khi gọi trình duyệt tự động (`chrome_devtools` MCP), Chrome trên máy chưa bật `chrome://inspect/#remote-debugging` nên chưa tự động thao tác UI trên trình duyệt được; toàn bộ luồng API đặt đơn, đặt chuỗi lặp, hủy đơn và hủy chuỗi lặp đã được kiểm chứng qua bộ 33 test tự động (`evidence/test-after-refactor.txt`).
