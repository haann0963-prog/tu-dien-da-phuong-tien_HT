# DESIGN_RULES.md — Quy tắc Giao diện Editorial (Từ điển số Tiếng Hà Tĩnh)

Tài liệu khóa phong cách UI/UX theo hướng **Tạp chí văn hóa / Ấn phẩm xuất bản** (Editorial) cho dự án VISEF. Mọi chỉnh sửa giao diện của AI Agent phải tuân thủ nghiêm ngặt các nguyên tắc sau.

## 1. Bản sắc Editorial (Khử cảm giác "nhựa AI")
- **Bảng màu đất trầm (Muted Earth Tones):**
  - Nền giấy ấm: `#F6F1E7` (phủ lớp vân giấy SVG grain cực nhẹ `opacity: 0.03` lên `body` để tạo chất liệu giấy in).
  - Chữ chính (mực nâu đậm): `#2B2118` | Chữ phụ: `#5C4D40` (tuyệt đối không dùng đen thuần `#000` hay xám lạnh `#6B7280`).
  - Màu nhấn trầm: Đất nung `#9E4733`, Xanh rêu sẫm `#4A5D4E`.
- **Đường kẻ mảnh thay vì thẻ nổi:**
  - Bỏ `rounded-2xl`, bỏ `shadow-md`, bỏ khung trắng lồng khung.
  - Dùng bo góc nhẹ (`2px–4px`, ảnh có thể vuông `0px–4px`) và phân tách nội dung bằng đường kẻ mảnh `1px solid rgba(43, 33, 24, 0.15)` trực tiếp trên nền kem.
- **Dọn sạch Emoji & Badge "viên thuốc":**
  - Không dùng emoji (`📚`, `✨`, `🔥`, `💬`) trong tiêu đề hay nút bấm; thay bằng icon SVG nét mảnh (`stroke-width: 1.5`) cùng màu chữ.
  - Nhãn phân loại (như *Bài từ cộng đồng*, *Tin từ báo*) hiển thị dạng chữ in hoa nhỏ, giãn chữ rộng (`font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase;`), không bọc khung viên thuốc màu đậm.
- **Ảnh sắc nét, đồng bộ tỷ lệ:** Cố định `aspect-ratio: 16/10` (hoặc `4/3`) với `object-fit: cover`, không phủ chữ/nút đè lên mặt ảnh.

## 2. Khả năng đọc & Tương phản (Người lớn tuổi & Mobile)
- **Kiểu chữ (Typography):** Tiêu đề dùng font Serif hỗ trợ tiếng Việt tốt (`Lora` hoặc `Merriweather`, `line-height: 1.2`). Nội dung chính dùng Sans-serif rõ nét (`Be Vietnam Pro` hoặc `Inter`).
- **Cỡ chữ tối thiểu:** Mô tả thẻ bài và nội dung tối thiểu `14px` (`0.875rem`); tên tab điều hướng `14px–15px`.
- **Độ tương phản:** Đạt chuẩn WCAG AA (`>= 4.5:1`). Vùng chạm nút/tab trên mobile tối thiểu `44x44px`.
- **Giữ nguyên thanh điều hướng:** Giữ tab **Đề tài VISEF** hiển thị trực tiếp trên thanh điều hướng chính.

## 3. Tinh chỉnh cụ thể từng khu vực
- **Header:**
  - **Huy hiệu "Đã đồng bộ Supabase":** Ẩn với khách và thành viên. Chỉ hiện khi `state.isAdmin === true` (hoặc chuyển vào trong tab Quản trị), chỉ hiện cảnh báo khi mất kết nối DB.
  - **Nhãn nút:** Đổi `"Đóng góp"` → `"Đóng góp từ ngữ"`; rút gọn `"Đăng nhập / Đăng ký"` → `"Đăng nhập"`. **Không** gắn biểu tượng ổ khóa (🔒) vì khách vẫn được đóng góp `pending`.
- **Tab "Cộng đồng & Di sản":**
  - **Hero Banner đầu trang:** Thêm phần đầu trang gọn cao `150px–200px`, cùng tông nâu tối với tab Từ điển, gồm câu giới thiệu ngắn và ô tìm kiếm bài viết.
  - **Nút đăng bài:** Đổi `"Đăng bài viết văn hóa"` → `"Viết bài di sản"` (không gắn ổ khóa).
  - **Tương tác thẻ bài:** Cho phép bấm vào **toàn bộ thẻ** để mở modal xem chi tiết; bỏ nút `"Xem chi tiết"` thừa. Chuyển `"Đọc bài gốc"` vào trong modal chi tiết dưới dạng `"Nguồn: [Tên nguồn] ↗"`.
  - **Dấu ấn cộng đồng:** Gắn nhãn phân loại `"BÀI TỪ CỘNG ĐỒNG"` tách biệt với `"TIN TỪ BÁO"` và hiển thị tên người đăng (nếu có). **Không** thêm Like/Comment và **không** tách tab con.
- **Nút Chat nổi (`#chatFab`):**
  - Cách mép phải và mép dưới tối thiểu `20px` để tránh thanh cuộn và không che chân trang.
  - Hiện bong bóng gợi ý `"Hỏi cộng đồng về từ này?"` trong 5 giây đầu khi mới vào web rồi tự ẩn. **Không** làm huy hiệu đếm số tin chưa đọc.

## 4. Ràng buộc an toàn kỹ thuật
- Chỉ chỉnh sửa HTML, CSS và JS thuần giao diện (click thẻ, ẩn/hiện tooltip 5 giây).
- **Không** sửa cấu trúc DB, truy vấn Supabase, RLS, Google OAuth, phân quyền `profiles`, hay Realtime Chat/Presence trong `js/app.js`.
- **Bảo toàn 100% DOM IDs** đang gắn với JS (`#loginBtn`, `#userMenuWrapper`, `#userAvatarEl`, `#userDropdown`, `#chatFab`, `#chatPanel`, `#chatMessages`, `#toast`, `#panel-admin`, v.v.).