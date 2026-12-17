## 1. Tổng Quan Kiến Trúc & Tech Stack

- **Mục tiêu:** Browser Extension cho **Gemini Web (`[https://gemini.google.com/](https://gemini.google.com/)*`)** giúp gắn màu viền trái (`border-left`) và gom nhóm hội thoại vào thư mục (Folder) đóng/mở trực tiếp ngay trong sidebar gốc (khu vực `Tất cả`), không tạo sidebar giả lập.
- **Nền tảng mục tiêu:** Ưu tiên **Firefox** (`browser_specific_settings.gecko`), đồng thời đóng gói chuẩn **Chrome Manifest V3** từ 1 codebase duy nhất.

- **Tech Stack:**
  - **Framework:** TypeScript + **WXT (`npx wxt@latest init`)** để tự động hóa build đa trình duyệt (`build:firefox` và `build`).
  - **Storage:** `wxt/storage` (bọc `browser.storage.local`) để lưu cấu trúc folder, màu sắc và trạng thái đóng/mở.
  - **UI/Styling:** CSS thuần tối giản (Minimalist), kế thừa biến màu Dark Mode và font chữ gốc của Gemini Web, không hiệu ứng thừa.

## 2. Lưu Ý Kỹ Thuật Bắt Buộc (Guardrails cho Agent)

1. **Chống vỡ Angular/Wiz DOM (Chiến lược Non-Destructive Flat-List):**
  - Tuyệt đối **KHÔNG** di chuyển (re-parent) thẻ chat gốc vào bên trong thẻ `<div>` do extension tạo ra (tránh lỗi `NotFoundError: removeChild` của Angular khi Gemini cập nhật danh sách).
  - Bật `display: flex; flex-direction: column;` cho container danh sách chat gốc.
  - Chèn các thẻ **Folder Header** làm phần tử cùng cấp (sibling) với thẻ chat gốc.
  - Dùng CSS `order` để xếp các thẻ chat nằm ngay dưới Folder tương ứng, và gắn class `display: none !important` cho các chat thuộc Folder đang đóng (collapsed).

2. **Định danh bền vững & Hỗ trợ đa tài khoản:**
  - Trích xuất `chatId` từ thuộc tính `href` bằng regex `/\/app\/([a-zA-Z0-9_-]+)/` (tự động bỏ qua tiền tố đa tài khoản `/u/0/`, `/u/1/`).
  - Tuyệt đối không dùng tiêu đề chat hoặc vị trí DOM làm khóa lưu trữ.

3. **Cô lập CSS Selector:**
  - Gom toàn bộ selector của Gemini Web vào duy nhất file `src/config/selectors.ts`. Không hardcode selector rải rác trong logic để dễ sửa khi Google đổi giao diện.

4. **Chống mất trạng thái trên SPA (SPA Resilience):**
  - Dùng `MutationObserver` có **debounce (~150ms)** theo dõi container danh sách chat để tự động áp dụng lại màu/folder khi người dùng cuộn tải thêm lịch sử (infinite scroll), tạo chat mới, hoặc đổi tên chat.

5. **Tương thích tính năng gốc:**
  - Giữ nguyên toàn bộ event listener gốc của Gemini (chuyển chat, menu 3 chấm đổi tên/ghim/xóa, bộ lọc gốc).
  - Đặt các nút điều khiển của extension (`+ Folder`, `Backup/Settings`) thật gọn ngay bên trái icon phễu lọc ở dòng tiêu đề `Tất cả`.

## 3. Cấu Trúc Thư Mục Dự Án Đề Xuất

```
gemini-sidebar-organizer/
├── wxt.config.ts               # Cấu hình manifest cho Firefox (gecko) & Chrome (MV3)
├── src/
│   ├── config/
│   │   └── selectors.ts        # Toàn bộ CSS selectors của Gemini Web
│   ├── types/
│   │   └── schema.ts           # Interface: Folder, ChatMeta, AutoRule, StorageState
│   ├── storage/
│   │   └── store.ts            # CRUD storage + Export/Import JSON
│   ├── core/
│   │   ├── domScanner.ts       # Quét chatId, title, MutationObserver (debounced)
│   │   ├── layoutEngine.ts     # Tính toán CSS `order`, ẩn/hiện theo trạng thái Folder
│   │   └── autoRuleEngine.ts   # Tự động gán Folder/Màu theo tiền tố (vd: pkm-, agent-)
│   ├── ui/
│   │   ├── folderHeader.ts     # Render thẻ Folder cùng cấp trong danh sách
│   │   ├── contextMenu.ts      # Menu chuột phải / nút hover chọn màu & chuyển folder
│   │   ├── toolbarActions.ts   # Nút "+ Folder" & "Backup" cạnh icon phễu
│   │   └── styles.css          # CSS tối giản kế thừa Dark Mode
│   └── entrypoints/
│       └── content.ts          # Entry point khởi chạy trên https://gemini.google.com/*
```

## 4. Lộ Trình Triển Khai 4 Phase & Tiêu Chí Nghiệm Thu

| Phase | Phạm vi công việc của Agent | Tiêu chí nghiệm thu (Definition of Done) |
| --- | --- | --- |
| **Phase 1: Khởi tạo & Khảo sát DOM** | Khởi tạo dự án WXT; cấu hình `selectors.ts` từ JSON DOM thực tế; viết `domScanner.ts` bắt `chatId` + `title` kèm `MutationObserver`. | Extension load được trên Firefox (`about:debugging`), log đúng danh sách `{ chatId, title }` kể cả khi cuộn tải thêm chat mới; không báo lỗi console. |
| **Phase 2: Viền Màu Trái & Lưu Trữ** | Dựng `store.ts`; inject `border-left: 3px solid <color>` lên thẻ chat; tạo `contextMenu.ts` (chuột phải hoặc nút hover) để đổi/xóa màu. | Đổi màu viền trái tức thì; F5 tải lại trang hoặc chuyển qua lại giữa các chat vẫn giữ nguyên màu; không che khuất nút 3 chấm gốc của Gemini. |
| **Phase 3: Folder Trực Tiếp & Auto-Rule** | Dựng `layoutEngine.ts` (Flex + CSS `order`), `folderHeader.ts`, `toolbarActions.ts`; thêm tính năng Tạo/Sửa/Xóa/Đóng-Mở folder, gán chat vào folder và tự động gom nhóm theo tiền tố (như `pkm-`, `agent-`). | Đóng/mở folder mượt mà; chat tự động nhảy vào đúng nhóm khi áp dụng quy tắc; tạo chat mới hoặc xóa chat không gây lỗi Angular `removeChild`. |
| **Phase 4: Backup & Đóng Gói Đa Trình Duyệt** | Thêm nút Export/Import JSON trong `toolbarActions.ts`; kiểm tra tương thích Chrome MV3; chạy build production cho cả 2 trình duyệt. | File JSON xuất ra import lại khôi phục 100% cấu trúc; chạy ổn định trên cả Firefox và Chrome mà không cần chỉnh sửa code thủ công. |

## 5. Quy Trình Khởi Chạy Cho Bạn (Trước Khi Giao Phase 1)

1. Chạy đoạn script trích xuất DOM (ở tin nhắn trước) trong Console của Firefox trên trang Gemini Web để lấy chuỗi JSON cấu trúc thực tế.
2. Tạo thư mục dự án trên máy, đặt file `SPEC.md` (hoặc bản tổng hợp này) cùng file `dom_snapshot.json` vào thư mục gốc.
3. Yêu cầu Antigravity thực hiện **từng Phase một** và dừng lại để bạn test trực tiếp trên Firefox trước khi chuyển sang Phase kế tiếp.
