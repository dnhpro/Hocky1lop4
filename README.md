# Hocky1lop4 — Ôn tập học kỳ I lớp 4

Web tĩnh dành cho điện thoại, 6 môn, 37 đề chuyển từ các bộ Word ôn tập. Không cần API, tài khoản học sinh hay cơ sở dữ liệu. Mở index.html bằng Chrome/Edge.

- Chọn môn và đề; tự lưu nháp, thời gian làm bài, lịch sử điểm trên trình duyệt.
- Tự chấm trắc nghiệm, đúng/sai, thứ tự câu chuyện, phép tính và một số câu viết tiếng Anh. Các câu tự luận, điền mở, phần nói cần phụ huynh chấm. Điểm tự chấm không phải tổng điểm toàn đề.
- Giọng đọc Tiếng Anh do trình duyệt tổng hợp; các sơ đồ/hình minh họa cần thiết được chuyển thể, bài nhận dạng giá thể dùng mô tả thay ảnh. Không sử dụng MP3 gốc.
- Đáp án có trong mã nguồn; đây là ứng dụng luyện tập, không phải hệ thống thi bảo mật. Không thu thập dữ liệu cá nhân, không đồng bộ kết quả giữa thiết bị.

## Chạy trên Windows
```powershell
git clone https://github.com/dnhpro/Hocky1lop4.git
cd Hocky1lop4
```
Mở index.html trực tiếp hoặc chạy start-local.cmd (cần Python 3).

## Tạo link Internet tạm, giữ repo private
Cài cloudflared:
```powershell
winget install --id Cloudflare.cloudflared --exact
```
Mở terminal mới rồi chạy start-public.cmd. Cửa sổ Python phục vụ riêng index.html tại cổng 8765, cloudflared in địa chỉ HTTPS trycloudflare.com ngẫu nhiên. Gửi URL đó cho điện thoại. Giữ cả hai cửa sổ mở; đóng cả hai để dừng. Link đổi khi chạy lại; Quick Tunnel chỉ dành cho thử nghiệm. Ai có link đều có thể truy cập.

## GitHub Pages
Repo đang private. GitHub Free chỉ hỗ trợ Pages với repo public; các gói hỗ trợ private Pages có thể giữ nguyên repo. Vào Settings > Pages > Deploy from a branch > main > /(root) > Save. Kiểm tra URL GitHub hiển thị sau khi triển khai thành công. Việc công khai repo cũng công khai mã và đáp án. Chưa bật Pages qua connector.

## Kiểm tra
Đã kiểm thử logic render và kết quả khi chọn đúng tất cả câu tự chấm trên 37 đề (494 mục tự chấm), bằng DOM giả lập. Chưa kiểm thử điện thoại thật.
