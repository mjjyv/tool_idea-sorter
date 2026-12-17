# Gemini Idea Sorter (`tool_idea-sorter`)

Extension tối giản cho **Gemini Web (`https://gemini.google.com/*`)** — hỗ trợ đồng thời **Firefox** và **Chrome (Manifest V3)** từ một codebase TypeScript + WXT duy nhất.

## Tính năng chính

- **Gắn màu viền trái (`border-left: 3px`):** Đánh dấu trực tiếp trên từng cuộc trò chuyện gốc, tương thích Dark Mode & Light Mode của Gemini Web. Mở menu bằng **chuột phải** lên thẻ chat (giữ `Shift + Chuột phải` nếu muốn mở menu gốc trình duyệt) hoặc bấm vào **nút chấm tròn nhỏ khi hover** (không che khuất nút 3 chấm gốc của Gemini).
- **Thư mục trực tiếp (Inline Folders — Non-Destructive Flat-List):** Tạo, đổi tên, đổi màu, đóng/mở và xóa thư mục ngay trong khu vực **`Tất cả`** của sidebar gốc bằng Flex + CSS `order`, tuyệt đối không re-parent node DOM của Angular (tránh lỗi `NotFoundError: removeChild`).
- **Auto-Rule theo tiền tố tiêu đề:** Tự động gom cuộc trò chuyện vào thư mục và gắn màu theo tiền tố (ví dụ `pkm-`, `pkm-content-`, `agent-`, `animation-`, `animation-3d-`), ưu tiên khớp tiền tố dài nhất trước và tôn trọng thao tác di chuyển thủ công (`manualOverride`).
- **Bền bỉ trên SPA & Đa tài khoản:** Tự trích xuất `chatId` bền vững từ `href` (`/app/<ID>`, `/u/0/app/<ID>`, `/u/1/app/<ID>`), tự cập nhật khi cuộn tải thêm lịch sử (infinite scroll), tạo/đổi tên/xóa chat.
- **Export / Import JSON:** Sao lưu và đồng bộ toàn bộ thư mục, màu viền và quy tắc tự động giữa Firefox và Chrome (hỗ trợ **Ghi đè** hoặc **Gộp thêm**).

---

## Cài đặt nhanh từ gói đóng gói

Các gói cài đặt sẵn được lưu trong thư mục `releases/`:

### Firefox
1. Tải tệp `releases/phase-4/tool-idea-sorter-1.0.0-firefox.zip`.
2. Mở `about:debugging#/runtime/this-firefox` -> chọn **Load Temporary Add-on...** -> chọn tệp `.zip` (hoặc giải nén và chọn `manifest.json`).
3. Mở hoặc tải lại (`F5`) trang `https://gemini.google.com/app`.

### Chrome / Edge / Brave (Manifest V3)
1. Tải và giải nén `releases/phase-4/tool-idea-sorter-1.0.0-chrome.zip`.
2. Mở `chrome://extensions` -> bật **Developer mode (Chế độ dành cho nhà phát triển)** -> bấm **Load unpacked (Tải tiện ích đã giải nén)** -> chọn thư mục vừa giải nén.
3. Mở hoặc tải lại (`F5`) trang `https://gemini.google.com/app`.

---

## Cách sử dụng

- **Tạo thư mục mới:** Bấm nút **`+ Folder`** nằm ngay bên trái icon phễu lọc ở dòng tiêu đề `Tất cả`.
- **Gắn màu / chuyển thư mục cho hội thoại:** Nhấp **chuột phải** lên cuộc trò chuyện bất kỳ (hoặc bấm **chấm tròn nhỏ** hiện khi hover) -> chọn màu viền và/hoặc thư mục đích.
- **Thiết lập Auto-Rule & Sao lưu JSON:** Bấm nút **thanh trượt (Quy tắc & Sao lưu)** ngay bên cạnh nút `+ Folder` -> chuyển qua lại giữa 2 tab **Quy tắc tự động** và **Sao lưu (JSON)**.

---

## Phát triển & Đóng gói từ mã nguồn

Yêu cầu: Node.js `>= 20`.

```bash
npm install
npm run typecheck
npm test

# Build & đóng gói tự động cho cả Firefox và Chrome MV3
npm run package:all -- phase-4
```

Xem chi tiết nhật ký nhu cầu và tiến độ triển khai tại [REQUIREMENTS_LOG.md](./REQUIREMENTS_LOG.md).
