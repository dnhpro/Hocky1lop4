# Triển khai trên Vercel

1. Trong dự án Vercel hiện có, mở **Settings → Git → Connected Git Repository**. Kết nối tài khoản hoặc cài Vercel GitHub App có quyền đọc repo private `dnhpro/Hocky1lop4`, rồi chọn repo này.
2. Chọn `main` làm Production Branch. Giữ **Framework Preset → Other** và thư mục gốc repo. `vercel.json` đặt lệnh cài `npm ci`, lệnh dựng `npm run build` và đầu ra `public`.
3. Giữ kết nối kho Blob private hiện có cho production. Dùng kho và thông tin thử riêng cho preview. Cấu hình biến môi trường theo README trước khi bật luồng tự triển khai. Nếu kho cũ bị tạm khóa do hạn mức, cần khôi phục quyền truy cập kho ấy để giữ dữ liệu.
4. Đẩy một nhánh kiểm thử và mở pull request. Kiểm tra bản Preview trong tab **Deployments**, thử đăng nhập, QR, nộp bài và đọc bài cũ. Đặt `PUBLIC_URL` riêng cho từng môi trường nếu dùng tên miền cố định.
5. Merge vào `main` sau khi CI đạt. Kiểm tra commit, trạng thái **Ready** và tên miền production trên Vercel.

## Cập nhật dữ liệu đang lưu

Khi phụ huynh đăng nhập hoặc khôi phục tài khoản thành công, roster chuyển token cũ sang hàm băm. API tiếp tục nhận mã cũ đã cấp. Hãy giữ `PARENT_TOKEN_SECRET` ổn định và lưu bí mật trong trình quản lý biến môi trường.

Lần đồng bộ đầu tiên gộp dữ liệu cũ vào bản ghi tổng hợp. Dữ liệu nguồn cũ được giữ trong Blob để đối chiếu. Trước khi thay cấu hình hoặc quay lại một bản cũ, sao lưu kho hiện tại và giữ nguyên khóa; bản cũ không đọc bản ghi tổng hợp mới.
