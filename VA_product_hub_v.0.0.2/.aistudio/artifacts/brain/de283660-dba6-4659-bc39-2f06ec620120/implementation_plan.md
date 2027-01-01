# Kế hoạch triển khai: Tinh gọn không gian Ảnh thực tế trong Chi tiết sản phẩm

## Xác nhận quyết định thiết kế & Yêu cầu cốt lõi

Dựa trên phản hồi đã thống nhất ở bước làm rõ yêu cầu, tính năng sẽ được triển khai theo 3 nguyên tắc trọng tâm sau:

1. **Cách cập nhật ảnh thực tế**: Hỗ trợ đồng thời **chụp trực tiếp bằng camera** (xem trước khung hình trực tiếp, chụp liên tiếp nhiều góc) và **tải nhiều ảnh từ thiết bị** cùng lúc.
2. **Trạng thái xác minh tự động**: Ngay khi có tối thiểu 1 ảnh thực tế được chụp hoặc tải lên, hệ thống **tự động xác nhận đã có ảnh thực tế** (và tự động cập nhật lại mức độ hoàn thiện dữ liệu sản phẩm mà không cần bấm nút phê duyệt thủ công).
3. **Bố cục tối giản, tập trung**: Tab chỉ hiển thị duy nhất **khung Ảnh thực tế gọn gàng cùng các nút chụp/tải ảnh** — loại bỏ hoàn toàn cột so sánh ảnh tham chiếu cũng như toàn bộ biểu mẫu biên bản (*Kích thước đo thực tế*, *Màu sắc hoàn thiện thực tế*, *Xưởng / Nhà cung cấp* và hộp chọn trạng thái thủ công).

---

## 1. Tổng quan & Mục tiêu tinh gọn

Hiện tại, khi nhân viên bán hàng hoặc kiểm mẫu mở **Xem chi tiết sản phẩm**, tab kiểm tra thực tế đang yêu cầu nhập nhiều trường biên bản hành chính không cần thiết và chia đôi giao diện với ảnh tham chiếu, gây chậm thao tác tại showroom và kho xưởng.

Bản cập nhật này chuyển tab thành **Ảnh thực tế** — một không gian thao tác nhanh, mở lên là chụp hoặc chọn ảnh ngay, hỗ trợ lưu bộ ảnh nhiều góc (chính diện, cận bề mặt, chi tiết khớp nối, tem xưởng…) và tự động đồng bộ trạng thái sẵn sàng của sản phẩm trên toàn hệ thống.

---

## 2. Trải nghiệm người dùng & Thiết kế giao diện

- **Đổi tên tab rõ ràng**: Đổi nhãn tab từ *Kiểm tra thực tế* thành **Ảnh thực tế**, kèm bộ đếm số lượng ảnh thực tế đang có để nhân viên nhận biết ngay khi nhìn vào thanh tab.
- **Không gian tập trung 1 cột duy nhất**:
  - **Thanh thao tác phía trên**: Hiển thị trạng thái tự động (*Đã có X ảnh thực tế* với điểm màu xanh xác nhận, hoặc *Chưa có ảnh thực tế* ở trạng thái chờ), cùng 2 nút hành động rõ ràng: **Chụp ảnh bằng Camera** (nút chính) và **Tải ảnh từ máy** (hỗ trợ chọn nhiều tệp một lúc).
  - **Trạng thái trống (chưa có ảnh)**: Khung hướng dẫn gọn gàng, sạch sẽ với biểu tượng máy ảnh và nút khởi chạy camera / chọn ảnh ngay tại trung tâm, không gây nhiễu bằng các biểu mẫu phụ.
  - **Khung Camera trực tiếp (Live Viewfinder)**: Khi nhân viên bấm chụp, khung xem trước từ camera sau (ưu tiên camera môi trường trên điện thoại/máy tính bảng) mở mượt ngay trong không gian tab với nút **Chụp góc này** cho phép chụp liên tiếp nhiều góc mà không phải mở lại camera, nút **Hoàn tất / Đóng camera**, và tự động dự phòng sang trình chụp ảnh gốc của thiết bị nếu trình duyệt hạn chế quyền live stream.
  - **Lưới thư viện nhiều góc chụp (Multi-Angle Gallery)**:
    - Hiển thị ảnh thực tế theo lưới đáp ứng gọn gàng, ảnh đầu tiên được đánh dấu nhãn **Ảnh chính** để làm ảnh thực tế đại diện.
    - Nhấn vào bất kỳ ảnh nào để mở **khung xem phóng to (Lightbox)** sắc nét kèm điều hướng trái/phải giữa các góc chụp.
    - Thao tác trực tiếp trên từng thẻ ảnh: **Đặt làm ảnh chính** (đưa góc đẹp nhất lên đầu) và **Xóa ảnh** (không dùng hộp thoại cảnh báo trình duyệt).
- **Ngôn ngữ hình ảnh nhất quán**: Giữ nguyên hệ thống bề mặt phẳng tinh gọn, đường viền mảnh chuẩn SaaS, chữ đậm rõ phân cấp (`Red Hat Display` / `Commissioner` / `Reddit Mono` cho bộ đếm số lượng), và chuyển động phản hồi nhanh (~150ms).

---

## 3. Các quyết định sản phẩm & Đánh đổi kỹ thuật

| Hạng mục | Giải pháp lựa chọn | Lý do & Đánh đổi |
| :--- | :--- | :--- |
| **Lưu trữ nhiều góc ảnh nhưng tương thích ngược 100%** | Bổ sung mảng danh sách ảnh thực tế cho từng sản phẩm và luôn tự động đồng bộ phần tử đầu tiên với trường ảnh thực tế đại diện hiện có. | Mọi màn hình khác (Kiểm tra chất lượng dữ liệu, điểm sẵn sàng sản phẩm, dữ liệu đã lưu trước đó) tiếp tục hoạt động trơn tru mà không làm mất ảnh cũ của người dùng. |
| **Tối ưu dung lượng ảnh phía trình duyệt** | Tự động thu gọn kích thước cạnh tối đa (~1024px) và nén ảnh định dạng JPEG chất lượng cao ngay khi chụp hoặc tải lên. | Tránh tràn bộ nhớ lưu trữ cục bộ khi nhân viên chụp nhiều góc chụp độ phân giải cao bằng điện thoại, đồng thời vẫn giữ độ rõ nét của vân vật liệu và màu sắc. |
| **Tự động cập nhật trạng thái xác minh** | Có ít nhất 1 ảnh thực tế → tự động chuyển trạng thái sang **Đã xác nhận** và tính lại điểm hoàn thiện sản phẩm; nếu xóa hết toàn bộ ảnh thực tế → tự động trở về **Chờ ảnh thực tế**. | Loại bỏ bước xác nhận rườm rà đúng như quy trình thực tế tại showroom, đồng thời đảm bảo báo cáo thiếu ảnh luôn chính xác. |
| **An toàn vòng đời Camera** | Tự động ngắt luồng camera ngay khi người dùng đóng khung chụp, chuyển sang tab khác hoặc rời khỏi trang chi tiết sản phẩm. | Tránh tình trạng camera bị giữ ngầm, hao pin hoặc xung đột với công cụ quét mã QR / tìm kiếm ảnh showroom. |

---

## 4. Kiến trúc dữ liệu & Luồng tương tác

```
┌──────────────────────────────────────────────────────────────────────┐
│                   Trang Chi tiết sản phẩm — Tab Ảnh thực tế          │
└───────────────────────────────┬──────────────────────────────────────┘
                                │
             ┌──────────────────┴──────────────────┐
             ▼                                     ▼
  ┌─────────────────────┐               ┌──────────────────────┐
  │ Chụp Camera trực    │               │ Tải nhiều ảnh từ máy │
  │ tiếp (ưu tiên cam   │               │ (hỗ trợ chọn hàng    │
  │ sau + fallback gốc) │               │ loạt nhiều góc chụp) │
  └──────────┬──────────┘               └──────────┬───────────┘
             └──────────────────┬──────────────────┘
                                ▼
             ┌─────────────────────────────────────┐
             │ Chuẩn hóa & nén ảnh trên trình duyệt │
             │ (giữ sắc nét, tối ưu bộ nhớ cục bộ) │
             └──────────────────┬──────────────────┘
                                ▼
             ┌─────────────────────────────────────┐
             │ Cập nhật danh sách nhiều góc ảnh    │
             │ • Đồng bộ ảnh đầu làm ảnh đại diện  │
             │ • Tự động xác nhận trạng thái ảnh   │
             │ • Tính lại mức độ sẵn sàng sản phẩm │
             │ • Ghi nhận lịch sử cập nhật         │
             └──────────────────┬──────────────────┘
                                ▼
             ┌─────────────────────────────────────┐
             │ Lưới Ảnh thực tế & Lightbox xem lớn │
             │ • Đặt làm ảnh chính                 │
             │ • Phóng to & chuyển góc chụp        │
             │ • Xóa góc ảnh (tự cập nhật lại)     │
             └─────────────────────────────────────┘
```

### Luồng quản lý dữ liệu & kiểm thử sau triển khai
1. **Dữ liệu sản phẩm**: Mở rộng cấu trúc sản phẩm để chứa mảng nhiều góc ảnh thực tế, tự động chuyển đổi mềm mượt các sản phẩm cũ đang chỉ có 1 ảnh đơn lẻ sang danh sách ảnh.
2. **Hành động cập nhật tập trung**: Xây dựng một hàm cập nhật ảnh thực tế tập trung trong kho trạng thái ứng dụng để xử lý đồng bộ việc thêm, đổi ảnh chính, xóa ảnh, tự động chuyển trạng thái xác minh và cập nhật điểm sẵn sàng.
3. **Kiểm chứng hoàn chỉnh**: Sau khi hoàn tất mã nguồn, kiểm tra biên dịch, rà soát lỗi tĩnh toàn dự án và khởi động lại máy chủ để bảo đảm trải nghiệm chụp/tải nhiều góc ảnh hoạt động ổn định.
