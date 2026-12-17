# Role & Objective
Xây dựng Browser Extension (ưu tiên Firefox, hỗ trợ đóng gói sang Chrome chuẩn Manifest V3) cho **Gemini Web (`https://gemini.google.com/*`)** nhằm:
1. Gắn màu viền trái (`border-left`) trực tiếp lên từng thẻ cuộc trò chuyện gốc.
2. Gom nhóm các cuộc trò chuyện vào thư mục (Folder) có thể đóng/mở trực tiếp ngay trong sidebar gốc (khu vực `Tất cả`), tuyệt đối KHÔNG tạo sidebar giả lập hay popup che giao diện.

# Target Environment & Tech Stack
- **Match Patterns:** `https://gemini.google.com/*` (hỗ trợ cả đường dẫn mặc định `/app/...` và đa tài khoản `/u/0/app/...`, `/u/1/app/...`).
- **Framework:** TypeScript + **WXT (`npx wxt@latest init`)** để build từ 1 codebase duy nhất ra Firefox (có `browser_specific_settings.gecko`) và Chrome (MV3).
- **UI Philosophy:** Tối giản tối đa (Minimalist), kế thừa màu sắc/font chữ từ CSS variables của Gemini Web (tương thích Dark Mode), không thêm hiệu ứng thừa.

# Core Architecture (Chống vỡ Angular DOM của Gemini Web)
Gemini Web sử dụng Angular/Wiz với cơ chế quản lý node chặt chẽ. Việc di chuyển trực tiếp (re-parent) thẻ chat gốc vào thẻ `<div>` do extension tạo ra dễ gây lỗi `removeChild` hoặc nhân đôi thẻ khi tạo chat mới.
- **Chiến lược bắt buộc (Non-Destructive Flat-List):**
  - Giữ nguyên thẻ chat gốc nằm dưới thẻ cha ban đầu của Gemini.
  - Bật `display: flex; flex-direction: column;` cho container chứa danh sách chat.
  - Chèn các thẻ **Folder Header** làm phần tử cùng cấp (sibling) với thẻ chat.
  - Dùng thuộc tính CSS `order` để sắp xếp các thẻ chat nằm ngay bên dưới Folder tương ứng, và dùng class ẩn (`display: none !important`) khi Folder ở trạng thái đóng (collapsed).
- **Tách biệt Selector:** Mọi CSS Selector phải tập trung trong `src/config/selectors.ts` để dễ bảo trì khi Google đổi giao diện.

# Core Features
1. **Định danh bền vững (Stable Chat ID):**
   - Trích xuất `chatId` từ `href` (regex: `/\/app\/([a-zA-Z0-9_-]+)/`) hoặc thuộc tính định danh ổn định trên thẻ chat. Không dùng tiêu đề làm key.
2. **Gắn màu viền trái (Left-Border Tagging):**
   - Gắn `border-left: 3px solid <hex>` trực tiếp lên thẻ chat gốc (kèm `padding-left` nhẹ để chữ không dính viền).
   - Kích hoạt menu chọn màu/chọn folder bằng **chuột phải (Context Menu)** trên thẻ chat hoặc một nút chấm tròn siêu nhỏ hiện ra khi hover.
3. **Thư mục trực tiếp (Inline Folders) & Auto-Rule:**
   - Chèn 2 nút icon nhỏ (`+ Folder` và `Export/Import`) ngay cạnh icon phễu lọc ở dòng tiêu đề `Tất cả`.
   - Hỗ trợ: Tạo/Đổi tên/Xóa folder, chọn màu mặc định cho folder, đóng/mở folder, gán chat vào folder.
   - **Auto-Rule theo tiền tố:** Cho phép định nghĩa quy tắc tự động (ví dụ: tiêu đề bắt đầu bằng `pkm-` -> tự động vào folder `PKM` + viền xanh; `agent-` -> vào folder `Agent` + viền tím).
4. **SPA Resilience & Persistence:**
   - Dùng `MutationObserver` (có debounce ~150ms) theo dõi container danh sách chat để tự động áp dụng lại màu/folder khi cuộn trang tải thêm lịch sử (infinite scroll), tạo chat mới, hoặc đổi tên chat.
   - Lưu toàn bộ cấu hình vào `browser.storage.local` (qua `wxt/storage`).
   - Hỗ trợ Export/Import file `.json` để đồng bộ thủ công giữa Firefox và Chrome.