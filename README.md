# Hocky1lop4 — Ôn tập học kỳ I lớp 4

Web tĩnh dành cho điện thoại, 6 môn, 157 đề chuyển từ các bộ Word ôn tập. Không cần API, tài khoản học sinh hay cơ sở dữ liệu. Mở index.html bằng Chrome/Edge.

- Chọn môn và đề; tự lưu nháp, thời gian làm bài, lịch sử điểm trên trình duyệt.
- Tự chấm trắc nghiệm, đúng/sai, thứ tự câu chuyện, phép tính và một số câu viết tiếng Anh. Các câu tự luận, điền mở, phần nói cần phụ huynh chấm. Điểm tự chấm không phải tổng điểm toàn đề.
- Giọng đọc Tiếng Anh do trình duyệt tổng hợp; các sơ đồ/hình minh họa cần thiết được chuyển thể, bài nhận dạng giá thể dùng mô tả thay ảnh. Không sử dụng MP3 gốc.
- Đáp án có trong mã nguồn; đây là ứng dụng luyện tập, không phải hệ thống thi bảo mật. Không thu thập dữ liệu cá nhân, không đồng bộ kết quả giữa thiết bị.

## Ngân hàng đề

- 37 đề ban đầu từ các tài liệu ôn tập.
- 120 đề mở rộng (20 mỗi môn), tự biên soạn theo dạng bài học kỳ I; không phải bản sao đề thi chính thức. Môn Khoa học, Lịch sử và Địa lý, Công nghệ sử dụng ngân hàng câu hỏi phối hợp thành các đề khác nhau, nên có câu được lặp giữa đề.
- Mỗi đề mở rộng có thang điểm 10. Câu tự luận và nói có gợi ý chấm riêng.
- Mục "Đề thi các trường" có 41 liên kết theo môn (một số liên kết dùng chung giữa môn hoặc là thư viện nhiều năm). Các đề nguồn chưa nhập nguyên văn vào bộ chấm điểm.

## Vercel — hosting miễn phí cho mục đích cá nhân

1. Đăng nhập https://vercel.com bằng tài khoản GitHub chủ sở hữu repo.
2. Add New > Project > Import Git Repository > dnhpro/Hocky1lop4.
3. Chọn Framework Preset Other; Root Directory là thư mục gốc; không cần Build Command. Output Directory là "." (hoặc giữ mặc định phục vụ tệp tĩnh).
4. Deploy và kiểm tra domain Vercel hiển thị. Không cần đổi repo sang public; cấp quyền cho Vercel truy cập repo. Website sản xuất có thể công khai trong khi mã nguồn GitHub vẫn private; kiểm tra thiết lập Deployment Protection và giới hạn Hobby.
5. Không có khóa API hoặc biến môi trường bắt buộc.

Chưa tạo deployment do tài khoản Vercel chưa được kết nối.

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
Đã kiểm thử logic render và điểm tối đa trên 157 đề bằng DOM giả lập. Chưa kiểm thử điện thoại thật.
