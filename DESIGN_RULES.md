# DESIGN_RULES.md — Quy tắc Giao diện (Từ điển số Tiếng Hà Tĩnh)

Tài liệu này khóa các quy tắc UI/UX cho dự án web văn hóa địa phương (thi VISEF). Mọi chỉnh sửa giao diện của AI Agent phải tuân thủ nghiêm ngặt các nguyên tắc dưới đây.

## 1. Bản sắc & Màu sắc (Không SaaS hóa)
- **Giữ nguyên bản sắc sách xưa / văn hóa xứ Nghệ:** Tông chủ đạo đất nung (`terracotta`), kem ấm (`vintage-50`, `vintage-100`), nâu đậm, xanh rêu (`sage`), tiêu đề dùng font **serif**.
- **Cấm:** Không tự ý đổi sang phong cách SaaS công nghiệp (không dùng nền trắng tinh chói mắt, không dùng màu xám lạnh, không bo góc quá lớn hoặc đổ bóng dày).
- **Giữ nguyên thanh điều hướng:** Giữ tab **Đề tài VISEF** hiển thị trực tiếp trên thanh điều hướng chính để phục vụ thuyết trình trước ban giám khảo.

## 2. Khả năng đọc & Tương phản (Ưu tiên người lớn tuổi & Mobile)
- **Cỡ chữ tối thiểu:**
  - Mô tả thẻ bài, nội dung chính: tối thiểu `14px` (`0.875rem`).
  - Tên tab điều hướng: `14px–15px`.
- **Độ tương phản (WCAG AA >= 4.5:1):** Thay toàn bộ chữ màu xám nhạt trên nền kem sang màu **nâu đậm** có độ tương phản cao, đọc rõ ngoài trời trên điện thoại.
- **Vùng bấm trên Mobile:** Các nút bấm, tab và thẻ tương tác đảm bảo vùng chạm tối thiểu `44x44px`.

## 3. Quy tắc tinh chỉnh từng khu vực
- **Header:**
  - **Huy hiệu "Đã đồng bộ Supabase":** Ẩn hoàn toàn với khách và thành viên thường. Chỉ hiển thị khi `state.isAdmin === true` (hoặc chuyển vào tab Quản trị) và chỉ hiện cảnh báo khi mất kết nối DB.
  - **Nhãn nút rõ nghĩa:** Đổi `"Đóng góp"` → `"Đóng góp từ ngữ"`; rút gọn `"Đăng nhập / Đăng ký"` → `"Đăng nhập"`.
  - **Không thêm biểu tượng ổ khóa (🔒):** Khách vãng lai vẫn được đóng góp từ/bài viết (`pending`), không gắn icon khóa gây hiểu nhầm.
- **Tab "Cộng đồng & Di sản":**
  - **Hero Banner đầu trang:** Thêm phần đầu trang gọn cao khoảng `150px–200px`, cùng tông nâu tối với tab Từ điển, gồm câu giới thiệu ngắn và ô tìm kiếm bài viết.
  - **Nút đăng bài:** Đổi `"Đăng bài viết văn hóa"` → `"Viết bài di sản"` (không gắn ổ khóa).
  - **Bố cục thẻ bài:** Bỏ khung trắng lồng khung gây hẹp thẻ (giảm đệm thừa hoặc bỏ khung bao ngoài).
  - **Tương tác thẻ (Chống bấm nhầm):** Cho phép bấm vào **toàn bộ thẻ** để mở modal xem chi tiết; bỏ nút `"Xem chi tiết"` thừa. Chuyển liên kết `"Đọc bài gốc"` vào bên trong modal chi tiết dưới dạng `"Nguồn: [Tên nguồn] ↗"`.
  - **Dấu ấn cộng đồng:** Gắn nhãn phân loại `"Bài từ cộng đồng"` tách biệt với `"Tin từ báo"` và hiển thị tên người đóng góp (nếu có). **Không** thêm nút Like/Comment và **không** tách tab con.
- **Nút Chat nổi (`#chatFab`):**
  - Chừa khoảng cách mép màn hình tối thiểu `20px` (cả phải và dưới) để không bị thanh cuộn che và không đè lên nội dung chân trang.
  - Hiển thị bong bóng gợi ý `"Hỏi cộng đồng về từ này?"` trong 5 giây đầu khi người dùng mới vào web rồi tự ẩn.
  - **Không** làm huy hiệu đếm số tin chưa đọc.

## 4. Ràng buộc an toàn kỹ thuật (Bắt buộc)
- **Phạm vi sửa đổi:** Chỉ chỉnh sửa HTML, CSS (và JS thuần giao diện như sự kiện click thẻ, ẩn/hiện tooltip 5 giây).
- **Không đụng logic Backend:** Tuyệt đối không sửa cấu trúc Database, truy vấn Supabase, RLS, luồng Google OAuth, phân quyền `profiles`, hay Realtime Chat/Presence trong `js/app.js`.
- **Bảo toàn DOM IDs:** Không đổi tên hoặc xóa các ID đang gắn với JS (`#loginBtn`, `#userMenuWrapper`, `#userAvatarEl`, `#userDropdown`, `#chatFab`, `#chatPanel`, `#chatMessages`, `#toast`, `#panel-admin`, v.v.).