# Quản Lý Tài Chính & Chia Quỹ Cá Nhân (5 Quỹ Thông Minh)

Ứng dụng quản lý tài chính cá nhân, tự động phân bổ thu nhập theo 5 quỹ tài chính, tính toán chính xác tuyệt đối từng đồng (0 đồng sai lệch), chia tài khoản lưu trữ thực tế (SHB, MoMo, ZaloPay, BIDV), hỗ trợ chuyển khoản nhanh và xuất báo cáo Excel (.xlsx).

---

## Tính Năng Nổi Bật

- **Phân bổ thu nhập chính xác tuyệt đối (Hare-Niemeyer Algorithm)**:
  - Khắc phục hoàn toàn lỗi lệch 1 vài đồng khi chia phần trăm.
  - Tổng các quỹ + Tiền nhà luôn khớp 100% với Tổng thu nhập.
- **Tách bạch quỹ Hỗ Trợ Bố Mẹ (15%) & Tích Lũy Dài Hạn (15%)**:
  - Hỗ trợ bố mẹ (MoMo Bố mẹ) & Tích lũy dài hạn (MoMo Tích lũy) có thẻ sao chép và quản lý độc lập.
- **Tổng hợp theo nơi lưu trữ thực tế**:
  - **SHB**: Tiền nhà cố định + Vui chơi phát sinh.
  - **MoMo (Bố mẹ)**: Quỹ phụng dưỡng gia đình.
  - **MoMo (Tích lũy)**: Quỹ tiết kiệm & an toàn tài chính.
  - **BIDV**: Chi tiêu thiết yếu.
  - **ZaloPay**: Tiết kiệm mua Laptop.
- **Xuất báo cáo Excel chuyên nghiệp (.xlsx)**:
  - Báo cáo phân bổ từng lần hoặc toàn bộ lịch sử với đầy đủ các cột số tiền và nơi lưu trữ.
- **File HTML độc lập (Standalone)**:
  - File `index-standalone.html` có thể mở trực tiếp trên mọi trình duyệt mà không cần cài đặt Node.js hay server.

---

## Hướng Dẫn Đẩy Lên GitHub

Mở Terminal / Command Prompt tại thư mục dự án và chạy các lệnh sau:

```bash
# 1. Khởi tạo Git repository (nếu chưa có)
git init

# 2. Thêm tất cả file vào git
git add .

# 3. Commit mã nguồn
git commit -m "feat: cap nhat chia quy khong lech va ho tro deploy vercel"

# 4. Đổi tên nhánh chính thành main
git branch -M main

# 5. Liên kết với kho lưu trữ GitHub của bạn (thay URL bằng repo của bạn)
git remote add origin https://github.com/<TEN_TAI_KHOAN_GITHUB>/<TEN_REPO>.git

# 6. Đẩy mã nguồn lên GitHub
git push -u origin main
```

---

## Hướng Dẫn Deploy Lên Vercel

Dự án đã tích hợp sẵn file cấu hình `vercel.json`. Các bước deploy:

1. Truy cập [https://vercel.com](https://vercel.com) và đăng nhập bằng tài khoản GitHub của bạn.
2. Bấm nút **"Add New..."** ở góc phải -> Chọn **"Project"**.
3. Tìm và bấm **"Import"** vào repository GitHub bạn vừa đẩy lên ở bước trên.
4. Tại màn hình **Configure Project**:
   - **Framework Preset**: Vercel sẽ tự động nhận diện là `Vite`.
   - **Root Directory**: `./` (để mặc định).
   - **Build Command**: `npm run build` (để mặc định).
   - **Output Directory**: `dist` (để mặc định).
5. Bấm nút **"Deploy"**.
6. Sau khoảng 30 - 45 giây, Vercel sẽ cung cấp đường link truy cập công khai (ví dụ: `https://ten-du-an.vercel.app`) hoàn toàn miễn phí và tự động cập nhật mỗi khi bạn push code mới lên GitHub!

---

## Chạy Local (Môi Trường Phát Triển)

```bash
# Cài đặt dependencies
npm install

# Khởi chạy dev server
npm run dev

# Build sản phẩm
npm run build
```
