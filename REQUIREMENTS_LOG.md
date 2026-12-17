# Nhật Ký Nhu Cầu Người Dùng & Tiến Độ Triển Khai

> **Dự án:** `tool_idea-sorter` — Gemini Web Sidebar Organizer Extension (Firefox & Chrome MV3)  
> **Repository:** `git@github.com:mjjyv/tool_idea-sorter.git`  
> **Cập nhật lần cuối:** 2026-12-17  
> **Quy ước trạng thái:** `[ ]` Chưa thực hiện · `[x]` Đã hoàn thành · `[-]` Tạm hoãn / Thay đổi

---

## Tổng Quan Tiến Độ Theo Phase

| Phase | Mục tiêu chính | Trạng thái | Git Tag | Gói Firefox | Gói Chrome |
| --- | --- | --- | --- | --- | --- |
| **Phase 1** | Khởi tạo WXT, Khảo sát DOM thực tế (`DOM01`/`DOM02`), Scanner & Pipeline Đóng gói/GitHub | Hoàn thành | `v0.1.1-phase1` | `releases/phase-1/tool-idea-sorter-0.1.1-firefox.zip` | `releases/phase-1/tool-idea-sorter-0.1.1-chrome.zip` |
| **Phase 2** | Gắn màu viền trái (`border-left`), Lưu trữ bền vững & Menu tương tác | Hoàn thành | `v0.2.0-phase2` | `releases/phase-2/tool-idea-sorter-0.2.0-firefox.zip` | `releases/phase-2/tool-idea-sorter-0.2.0-chrome.zip` |
| **Phase 3** | Thư mục trực tiếp (Non-Destructive Flat-List) & Auto-Rule theo tiền tố | Hoàn thành | `v0.3.0-phase3` | `releases/phase-3/tool-idea-sorter-0.3.0-firefox.zip` | `releases/phase-3/tool-idea-sorter-0.3.0-chrome.zip` |
| **Phase 4** | Export/Import JSON, Kiểm thử đa trình duyệt & Hoàn thiện Production | Hoàn thành | `v1.0.0` | `releases/phase-4/tool-idea-sorter-1.0.0-firefox.zip` | `releases/phase-4/tool-idea-sorter-1.0.0-chrome.zip` |
| **v1.0.2** | Fix mất hội thoại ở Chưa phân loại (infinite scroll/nested scrollers/Gem/tail) & nền chuyển sắc dịu mắt cho Folder | Hoàn thành | `v1.0.2` | `releases/v1.0.2/tool-idea-sorter-1.0.2-firefox.zip` | `releases/v1.0.2/tool-idea-sorter-1.0.2-chrome.zip` |
| **v1.0.3** | Bổ sung `data_collection_permissions` (`required: ["none"]`) đạt chuẩn AMO Firefox | Hoàn thành | `v1.0.3` | `releases/v1.0.3/tool-idea-sorter-1.0.3-firefox.zip` | `releases/v1.0.3/tool-idea-sorter-1.0.3-chrome.zip` |

---

## Danh Sách Nhu Cầu Người Dùng & Đầu Việc Chi Tiết

### Nhu cầu 1: Nền tảng Extension đa trình duyệt (Ưu tiên Firefox + Hỗ trợ Chrome MV3)
> *Nguồn: `SPEC.md`, `IMPLEMENTATION_PLAN.md`*  
> Xây dựng extension chạy trên `https://gemini.google.com/*` (hỗ trợ đa tài khoản `/app/...`, `/u/0/app/...`, `/u/1/app/...`) từ 1 codebase duy nhất bằng TypeScript + WXT, ưu tiên Firefox và đóng gói song song sang Chrome MV3.

- [x] **[Phase 1]** Khởi tạo dự án WXT + TypeScript tại thư mục gốc, cấu hình `.gitignore` chuẩn (`node_modules/`, `.wxt/`, `.output/`).
- [x] **[Phase 1]** Cấu hình `wxt.config.ts` với `matches: ['https://gemini.google.com/*']`, quyền tối thiểu (`storage`), và `browser_specific_settings.gecko` cho Firefox.
- [x] **[Phase 1]** Khai báo schema dữ liệu lõi trong `src/types/schema.ts` (`ScannedChat`, `Folder`, `ChatMeta`, `AutoRule`, `StorageState`).
- [x] **[Phase 4]** Kiểm tra và tinh chỉnh manifest đầu ra của cả Firefox và Chrome MV3 đảm bảo không cần sửa code thủ công giữa 2 trình duyệt.
- [x] **[Phase 4]** Cập nhật hướng dẫn cài đặt & sử dụng trong `README.md` cho cả Firefox (`about:debugging` / `.zip`) và Chrome (`chrome://extensions`).

---

### Nhu cầu 2: Khảo sát DOM thực tế, Định danh bền vững & Bền bỉ trên SPA
> *Nguồn: `SPEC.md`, `IMPLEMENTATION_PLAN.md`, `references/DOM01.html`, `references/DOM02.html`*  
> Bắt chính xác danh sách cuộc trò chuyện từ DOM thực tế của Gemini Web mà không làm vỡ Angular/Wiz và không mất trạng thái khi cuộn hoặc chuyển trang SPA.

- [x] **[Phase 1]** Cô lập toàn bộ CSS Selector vào `src/config/selectors.ts` dựa trên DOM thực tế:
  - Container khu vực `Tất cả`: `expandable-section[storagekey="chats"]` / `[data-test-id="chats-expandable-section"]`
  - Khu vực nút hành động cạnh phễu lọc: `.expandable-section-header-actions .chats-header-actions`
  - Danh sách chat: `conversations-list[data-test-id="all-conversations"] mat-nav-list`
  - Thẻ chat: `gem-nav-list-item[data-test-id="conversation"]` (`data-conversation-id`, `a[href*="/app/"]`, `.title-text`)
- [x] **[Phase 1]** Triển khai hàm trích xuất `chatId` bền vững từ `href` bằng regex `/\/app\/([a-zA-Z0-9_-]+)/` (hỗ trợ `/u/0/`, `/u/1/`, fallback từ `data-conversation-id`, không dùng tiêu đề/vị trí DOM làm key).
- [x] **[Phase 1]** Xây dựng `src/core/domScanner.ts` kèm `MutationObserver` có debounce (~150ms) để tự động quét lại khi cuộn tải thêm lịch sử (infinite scroll), tạo chat mới, đổi tên hoặc xóa chat.
- [x] **[Phase 1]** Kết nối `src/entrypoints/content.ts` để khởi chạy scanner an toàn trên SPA (tự gắn lại khi sidebar render trễ hoặc chuyển route), log danh sách `{ chatId, title }` phục vụ nghiệm thu Phase 1.
- [x] **[Phase 1–4]** Bảo toàn 100% hành vi gốc của Gemini (click mở chat, menu 3 chấm đổi tên/ghim/xóa, bộ lọc gốc, không phát sinh lỗi console).

---

### Nhu cầu 3: Gắn màu viền trái cho từng cuộc trò chuyện (Left-Border Tagging)
> *Nguồn: `SPEC.md`, `IMPLEMENTATION_PLAN.md`*  
> Đánh dấu trực quan từng cuộc trò chuyện bằng viền màu bên trái (`border-left: 3px solid <hex>`) tối giản, tương thích Dark/Light Mode của Gemini Web.

- [x] **[Phase 2]** Xây dựng `src/storage/store.ts` sử dụng `wxt/storage` (`browser.storage.local`) để lưu trữ & đọc trạng thái bền vững giữa các lần F5 / chuyển chat.
- [x] **[Phase 2]** Xây dựng `src/ui/styles.css` tối giản, kế thừa CSS variables Dark/Light Mode và font chữ gốc của Gemini Web, không thêm hiệu ứng thừa.
- [x] **[Phase 2]** Áp dụng `border-left: 3px solid <hex>` cùng `padding-left` nhẹ trực tiếp lên thẻ chat gốc để chữ không dính viền và không làm lệch layout.
- [x] **[Phase 2]** Xây dựng `src/ui/contextMenu.ts` cho phép mở menu chọn/xóa màu bằng **chuột phải (Context Menu)** trên thẻ chat.
- [x] **[Phase 2]** Thêm **nút chấm tròn siêu nhỏ hiện khi hover** lên thẻ chat để mở nhanh menu màu/folder mà **không che khuất nút 3 chấm gốc** (`.hovered-trailing-content`) của Gemini.
- [x] **[Phase 2]** Hỗ trợ chọn bảng màu gợi ý tối giản, chọn màu tùy chỉnh (color picker) và nút xóa màu.

---

### Nhu cầu 4: Gom nhóm vào Thư mục trực tiếp ngay trong Sidebar gốc (Inline Folders)
> *Nguồn: `SPEC.md`, `IMPLEMENTATION_PLAN.md`, `references/DOM02.html`*  
> Gom nhóm các cuộc trò chuyện vào Folder đóng/mở trực tiếp trong khu vực `Tất cả`, tuyệt đối không tạo sidebar giả lập và không làm vỡ DOM Angular (`removeChild`).

- [x] **[Phase 3]** Mở rộng `src/storage/store.ts` với đầy đủ CRUD cho Folder (tạo, đổi tên, xóa, chọn màu mặc định, đóng/mở, thứ tự hiển thị) và gán chat vào folder.
- [x] **[Phase 3]** Xây dựng `src/core/layoutEngine.ts` theo chiến lược **Non-Destructive Flat-List**:
  - Giữ nguyên thẻ `gem-nav-list-item` và `<mat-menu>` sibling dưới thẻ cha `mat-nav-list` gốc (tuyệt đối không re-parent).
  - Đảm bảo `display: flex; flex-direction: column;` cho container danh sách chat.
  - Chèn thẻ Folder Header làm phần tử cùng cấp (sibling) trong danh sách.
  - Tính toán CSS `order` để sắp xếp thẻ chat nằm ngay bên dưới Folder tương ứng (và nhóm chưa phân loại ở dưới cùng/vị trí hợp lý).
  - Dùng class ẩn (`display: none !important`) khi Folder ở trạng thái đóng (collapsed).
- [x] **[Phase 3]** Xây dựng `src/ui/folderHeader.ts`: hiển thị tiêu đề folder tối giản (mũi tên đóng/mở, chấm màu, tên folder, số lượng chat, thao tác đổi tên/đổi màu/xóa).
- [x] **[Phase 3]** Xây dựng `src/ui/toolbarActions.ts`: chèn nút icon `+ Folder` và nút `Cài đặt / Export-Import` gọn gàng ngay bên trái icon phễu lọc (`filter_alt`) ở dòng tiêu đề `Tất cả`.
- [x] **[Phase 3]** Tích hợp thao tác gán/gỡ chat vào/khỏi Folder ngay trong `src/ui/contextMenu.ts` (và cho chat tự kế thừa màu mặc định của Folder nếu chưa có màu riêng).
- [x] **[Phase 3]** Đảm bảo khi tạo chat mới, đổi tên hoặc xóa chat gốc trên Gemini tuyệt đối không xảy ra lỗi `NotFoundError: removeChild` hay nhân đôi thẻ.

---

### Nhu cầu 5: Tự động gom nhóm & gắn màu theo tiền tố tiêu đề (Auto-Rule Engine)
> *Nguồn: `SPEC.md`, `IMPLEMENTATION_PLAN.md`, `references/DOM02.html`*  
> Tự động phân loại cuộc trò chuyện vào Folder và gắn màu viền dựa theo tiền tố tiêu đề (phù hợp với quy ước thực tế của người dùng như `pkm-`, `pkm-content-`, `agent-`, `animation-`, `animation-3d-`, `proxmox-`, `debian-xfce-`...).

- [x] **[Phase 3]** Xây dựng `src/core/autoRuleEngine.ts` hỗ trợ định nghĩa quy tắc `prefix -> folderId + color`.
- [x] **[Phase 3]** Hỗ trợ ưu tiên khớp tiền tố dài nhất trước (longest-prefix-first, ví dụ `pkm-content-` khớp trước `pkm-`) và khớp không phân biệt chữ hoa/thường.
- [x] **[Phase 3]** Tôn trọng chỉnh sửa thủ công của người dùng (`manualOverride`) để Auto-Rule không ghi đè ngược khi người dùng chủ động chuyển chat sang folder khác.
- [x] **[Phase 3]** Cung cấp giao diện gọn nhẹ (mở từ nút toolbar cạnh phễu lọc) để Thêm / Sửa / Xóa / Bật-Tắt Auto-Rule và áp dụng ngay lập tức cho các chat đang hiển thị.
- [x] **[Phase 3]** Tự động áp dụng lại Auto-Rule khi infinite scroll tải thêm chat, khi tạo chat mới hoặc khi người dùng đổi tên chat.

---

### Nhu cầu 6: Sao lưu, Khôi phục & Đồng bộ giữa Firefox và Chrome (Export / Import JSON)
> *Nguồn: `SPEC.md`, `IMPLEMENTATION_PLAN.md`*  
> Cho phép xuất và nhập file `.json` chứa toàn bộ cấu trúc Folder, màu viền chat và Auto-Rule để sao lưu và đồng bộ thủ công giữa Firefox và Chrome.

- [x] **[Phase 4]** Xây dựng logic Export JSON trong `src/storage/store.ts` (kèm `schemaVersion`, `exportedAt`, `folders`, `chats`, `autoRules`).
- [x] **[Phase 4]** Xây dựng logic Import JSON với kiểm tra cấu trúc (validation) chặt chẽ, chống dữ liệu lỗi và hỗ trợ chọn chế độ **Ghi đè (Replace)** hoặc **Gộp (Merge)**.
- [x] **[Phase 4]** Tích hợp nút Export/Import JSON trực tiếp vào `src/ui/toolbarActions.ts` cạnh icon phễu lọc ở dòng `Tất cả`.
- [x] **[Phase 4]** Kiểm chứng xuất JSON từ Firefox và nhập lại trên Chrome (và ngược lại) khôi phục 100% cấu trúc & màu sắc.

---

### Nhu cầu 7: Quản lý tiến độ, Tự động Đóng gói & Tự động đẩy GitHub sau từng Phase
> *Nguồn: Yêu cầu trực tiếp của người dùng*  
> Triển khai từng phase một (dừng sau mỗi phase để test trên Firefox), mỗi phase tự động đóng gói gói cài đặt và push lên GitHub, đồng thời cập nhật nhật ký tiến độ công việc.

- [x] **[Khởi tạo]** Nhận diện toàn bộ tài liệu hiện có (`SPEC.md`, `IMPLEMENTATION_PLAN.md`, `README.md`, `references/DOM01.html`, `references/DOM02.html`).
- [x] **[Khởi tạo]** Lập kế hoạch triển khai chi tiết 4 Phase kèm quy trình tự động đóng gói & đẩy GitHub ở cuối mỗi Phase.
- [x] **[Khởi tạo]** Tạo file nhật ký `REQUIREMENTS_LOG.md` liệt kê đầy đủ nhu cầu người dùng và đầu việc có checkbox theo dõi tiến độ.
- [x] **[Phase 1]** Tạo script đóng gói tự động (`npm run package:all`) xuất gói `.zip` cho cả Firefox và Chrome vào thư mục `releases/`, sau đó cập nhật checkbox, commit, tag `v0.1.0-phase1` và push lên GitHub.
- [x] **[Phase 2]** Tự động build + đóng gói Firefox & Chrome, cập nhật `REQUIREMENTS_LOG.md`, commit, tag `v0.2.0-phase2` và push lên GitHub.
- [x] **[Phase 3]** Tự động build + đóng gói Firefox & Chrome, cập nhật `REQUIREMENTS_LOG.md`, commit, tag `v0.3.0-phase3` và push lên GitHub.
- [x] **[Phase 4]** Tự động build production + đóng gói cuối cùng cho Firefox & Chrome, cập nhật hoàn tất `REQUIREMENTS_LOG.md`, commit, tag `v1.0.0` và push lên GitHub.

---

### Nhu cầu 8: Khắc phục mất hội thoại ở "Chưa phân loại" & Nâng cấp nền chuyển sắc dịu mắt cho Folder (`v1.0.1`)
> *Nguồn: Phản hồi thực tế của người dùng sau nghiệm thu Phase 4*  
> Đảm bảo không bị ẩn/mất các cuộc trò chuyện cũ ở khu vực Chưa phân loại khi thu gọn thư mục hoặc reload trang, đồng thời tô nền tổng quan tối hơn chuyển sắc sang sáng nhẹ cho Folder để dễ nhìn và dịu mắt.

- [x] **[v1.0.1]** Thêm `SidebarPaginationGuard` tự động kích hoạt cơ chế infinite-scroll gốc của Gemini khi các thư mục đang đóng làm thu ngắn chiều cao sidebar (tránh mất thanh cuộn khiến trang lịch sử tiếp theo không được tải).
- [x] **[v1.0.1]** Chèn các thẻ Folder Header vào đầu `mat-nav-list` (giữ nguyên phần tử cuối gốc của Angular ở cuối danh sách), thêm `flex-shrink: 0` chống co ép item, quét dọn thuộc tính `data-idea-sorter-collapsed` tồn dư nếu Angular tái sử dụng node, và mở rộng hỗ trợ URL hội thoại Gem (`/gem/<gemId>/<chatId>`).
- [x] **[v1.0.1]** Tô màu nền tổng quan chuyển sắc từ tối hơn sang sáng hơn nhẹ nhàng (`linear-gradient` dùng `color-mix()`) cho Folder Header và lớp nền phủ cực nhẹ cho các chat bên trong thư mục, tự thích ứng Dark Mode & Light Mode dịu mắt.
- [x] **[v1.0.1]** Bổ sung unit test hồi quy (`25/25` test pass), đóng gói `releases/v1.0.1/` cho Firefox & Chrome MV3 và đẩy lên GitHub tag `v1.0.1`.

---

## Nhật Ký Thay Đổi & Phát Hành (Release & Activity Log)

- **2026-12-17 — Chuẩn bị & Lập kế hoạch:**
  - Đã đọc và phân tích toàn bộ tài liệu trong workspace (`SPEC.md`, `IMPLEMENTATION_PLAN.md`, `README.md`, `references/DOM01.html`, `references/DOM02.html`).
  - Xác nhận môi trường cục bộ: Node `v22.23.4`, npm `10.9.9`, pnpm `10.15.0`, git SSH kết nối thành công tới `git@github.com:mjjyv/tool_idea-sorter.git`.
  - Khởi tạo file `REQUIREMENTS_LOG.md` để theo dõi toàn bộ nhu cầu và tiến độ công việc qua từng Phase.
- **2026-12-17 — Hoàn tất Phase 1 (`v0.1.0-phase1`):**
  - Khởi tạo dự án WXT + TypeScript (`wxt.config.ts`, `tsconfig.json`, `package.json`, `.gitignore`) hỗ trợ đồng thời Firefox (`browser_specific_settings.gecko`) và Chrome MV3.
  - Xây dựng `src/config/selectors.ts`, `src/types/schema.ts`, `src/core/domScanner.ts` (trích `chatId` từ `href` + fallback `data-conversation-id`, `MutationObserver` debounce 150ms, tự re-attach trên SPA) và `src/entrypoints/content.ts`.
  - Kiểm thử tự động bằng Vitest + `happy-dom` trên chính `references/DOM02.html` (5/5 test pass, đọc đủ 33 cuộc trò chuyện thực tế không làm thay đổi 66 node gốc của Angular).
  - Đóng gói tự động sang `releases/phase-1/tool-idea-sorter-0.1.0-firefox.zip` & `releases/phase-1/tool-idea-sorter-0.1.0-chrome.zip` và đẩy mã nguồn + tag `v0.1.0-phase1` lên GitHub.
- **2026-12-17 — Hotfix Phase 1 (`v0.1.1-phase1`):**
  - Bổ sung `host_permissions: ['https://gemini.google.com/*']` trong `wxt.config.ts` để Firefox MV2 (`permissions`) và Chrome MV3 (`host_permissions`) cấp quyền đọc rõ ràng trên toàn bộ `https://gemini.google.com/*` (`/app`, `/app/<ID>`, `/u/0/app/...`).
  - Sửa `content.ts`: log khởi động ngay bằng `console.log` (tránh bị ẩn bởi bộ lọc `Info` của Firefox DevTools), sửa `lastSignature` từ `''` sang `null` để không bỏ qua lần quét đầu tiên, thêm listener `wxt:locationchange` cho chuyển route SPA và gắn cờ `data-idea-sorter-active="phase-1"`.
  - Bổ sung fallback selector tìm container/item theo `a[href*="/app/"]` trong `domScanner.ts` (6/6 test pass), đóng gói lại bản `0.1.1` và đẩy lên GitHub.
- **2026-12-17 — Hoàn tất Phase 2 (`v0.2.0-phase2`):**
  - Xây dựng `src/storage/store.ts` bọc `wxt/storage` (`local:ideaSorterState`) với hàng đợi ghi tuần tự, chuẩn hóa dữ liệu, đồng bộ đa tab (`watch`) và `src/config/colors.ts` (10 màu preset tương thích Dark/Light Mode).
  - Xây dựng `src/core/colorRenderer.ts` và `src/ui/styles.css` gắn viền trái `border-left: 3px solid` + `padding-left` qua thuộc tính `data-idea-sorter-color` (không động tới `class` của Angular), kèm nút chấm tròn siêu nhỏ khi hover đặt lệch trái nút 3 chấm gốc của Gemini.
  - Xây dựng `src/ui/contextMenu.ts` kích hoạt bằng chuột phải (`Shift + Chuột phải` giữ menu gốc trình duyệt) hoặc nút chấm tròn hover, hỗ trợ chọn màu nhanh, chọn màu tùy chỉnh (`<input type="color">`) và xóa màu.
  - Kiểm thử tự động 13/13 test Vitest pass (`store.test.ts`, `colorTagging.test.ts`, `domScanner.test.ts`), đóng gói tự động `releases/phase-2/tool-idea-sorter-0.2.0-firefox.zip` & `releases/phase-2/tool-idea-sorter-0.2.0-chrome.zip`, đẩy mã nguồn + tag `v0.2.0-phase2` lên GitHub.
- **2026-12-17 — Hoàn tất Phase 3 (`v0.3.0-phase3`):**
  - Mở rộng `src/storage/store.ts` với đầy đủ CRUD cho `Folder`, `AutoRule`, gán chat vào folder (`manualOverride`), batch `applyAutoAssignments` và tự dọn dẹp liên kết khi xóa folder.
  - Xây dựng `src/core/layoutEngine.ts` + `src/ui/folderHeader.ts` theo chiến lược **Non-Destructive Flat-List** (`display: flex; flex-direction: column;`, CSS `order` theo dải `10000`, ẩn bằng `display: none !important`, tuyệt đối không re-parent thẻ chat hay `<mat-menu>` của Angular).
  - Xây dựng `src/core/autoRuleEngine.ts` (khớp tiền tố dài nhất trước như `pkm-content-` trước `pkm-`, `animation-3d-` trước `animation-`, tôn trọng `manualOverride`).
  - Xây dựng `src/ui/toolbarActions.ts` (2 nút `+ Folder` và `Auto-Rules` ngay bên trái icon phễu lọc `filter_alt` cùng modal tối giản Dark/Light Mode) và nâng cấp `src/ui/contextMenu.ts` hỗ trợ gán/gỡ chat vào Folder + tạo nhanh Folder mới.
  - Kiểm thử tự động 19/19 test Vitest pass trên DOM thực tế (`DOM02.html`), đóng gói tự động `releases/phase-3/tool-idea-sorter-0.3.0-firefox.zip` & `releases/phase-3/tool-idea-sorter-0.3.0-chrome.zip`, đẩy mã nguồn + tag `v0.3.0-phase3` lên GitHub.
- **2026-12-17 — Hoàn tất Phase 4 & Phát hành Production (`v1.0.0`):**
  - Hoàn thiện Export/Import JSON trong `src/storage/store.ts` (`buildExportPayload`, `parseImportPayload` với validation chặt chẽ, `mergeStorageStates` chống trùng lặp tên thư mục và tự ánh xạ lại tham chiếu, hỗ trợ 2 chế độ **Ghi đè (Replace)** và **Gộp (Merge)**).
  - Nâng cấp hộp thoại trong `src/ui/toolbarActions.ts` thành 2 tab gọn nhẹ (**Quy tắc tự động** & **Sao lưu (JSON)**) ngay tại nút toolbar bên cạnh icon phễu lọc `filter_alt`.
  - Kiểm định manifest đầu ra của cả Firefox (`manifest_version: 2` + `browser_specific_settings.gecko`) và Chrome (`manifest_version: 3` + `host_permissions`), cập nhật tài liệu hướng dẫn đầy đủ trong `README.md`.
  - Kiểm thử tự động 23/23 test Vitest pass (`backup.test.ts`, `autoRuleEngine.test.ts`, `layoutEngine.test.ts`, `store.test.ts`, `colorTagging.test.ts`, `domScanner.test.ts`), đóng gói production `releases/phase-4/tool-idea-sorter-1.0.0-firefox.zip` & `releases/phase-4/tool-idea-sorter-1.0.0-chrome.zip`, đẩy mã nguồn + tag `v1.0.0` lên GitHub.
- **2026-12-17 — Bản vá & Nâng cấp giao diện (`v1.0.1`):**
  - Khắc phục tình trạng mất một số hội thoại cũ ở "Chưa phân loại" khi thu gọn thư mục: thêm `SidebarPaginationGuard` (tự kích hoạt scroll pagination gốc khi sidebar không còn thanh cuộn, có giới hạn chống lặp), giữ nguyên phần tử cuối của Angular trong `mat-nav-list`, quét dọn thuộc tính `collapsed` tồn dư, thêm `flex-shrink: 0` và hỗ trợ URL Gem (`/gem/<gemId>/<id>`).
  - Thiết kế lại màu nền Folder Header theo dạng chuyển sắc tối → sáng nhẹ dịu mắt (`color-mix` + `linear-gradient` 90deg) kèm lớp nền phủ nhẹ cho các chat trong thư mục, tự thích ứng Dark Mode & Light Mode.
  - 25/25 test Vitest pass, đóng gói `releases/v1.0.1/tool-idea-sorter-1.0.1-firefox.zip` & `releases/v1.0.1/tool-idea-sorter-1.0.1-chrome.zip`, đẩy tag `v1.0.1` lên GitHub.
- **2026-12-17 — Củng cố Pagination cho nested scrollers (`v1.0.2`):**
  - Nâng cấp `SidebarPaginationGuard` quét và kích hoạt `scroll` trên toàn bộ tổ tiên có thể cuộn (bao gồm `<infinite-scroller>` lồng ngoài) kèm cơ chế tự thử lại giới hạn khi SPA tải chậm; đóng gói `releases/v1.0.2/` và đẩy tag `v1.0.2` lên GitHub.
- **2026-12-17 — Bổ sung `data_collection_permissions` cho Firefox AMO (`v1.0.3`):**
  - Thêm `browser_specific_settings.gecko.data_collection_permissions: { required: ['none'] }` vào `wxt.config.ts` theo yêu cầu mới của Mozilla Add-ons (AMO), kiểm thử 25/25 test pass, đóng gói `releases/v1.0.3/` và đẩy tag `v1.0.3` lên GitHub.
