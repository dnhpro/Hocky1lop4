# Hocky1lop4 — Ôn tập học kỳ I lớp 4

Web tĩnh dành cho điện thoại, 6 môn, 157 đề luyện tập hiện hành. Không cần tài khoản học sinh; đồng bộ phụ huynh tùy chọn dùng Vercel Function và kho Blob riêng tư. Mở index.html bằng Chrome/Edge.

- Chọn môn và đề; tự lưu nháp, thời gian làm bài, lịch sử điểm trên trình duyệt.
- Tự chấm trắc nghiệm, đúng/sai, thứ tự câu chuyện, phép tính và một số câu viết tiếng Anh. Các câu tự luận, điền mở, phần nói cần phụ huynh chấm. Điểm tự chấm không phải tổng điểm toàn đề.
- Tiếng Anh có 27 MP3 tổng hợp từ nội dung bài nghe, được tạo khi build. Có giọng trình duyệt dự phòng. Hình học và bài nhận dạng được chuyển thể. Không sử dụng MP3 gốc.
- Đáp án có trong mã nguồn; đây là ứng dụng luyện tập, không phải hệ thống thi bảo mật. Không yêu cầu dữ liệu định danh; mặc định lưu tại thiết bị, chỉ đồng bộ khi bật chia sẻ.

## Ngân hàng đề

- 37 đề ban đầu từ các tài liệu ôn tập.
- 120 đề luyện thêm hiện hành (20 mỗi môn). Tiếng Việt, Khoa học, Lịch sử và Địa lý, Công nghệ đều có ít nhất 150 câu trắc nghiệm bốn lựa chọn khác nhau, tính trên các đề hiện hành. Một số câu được dùng lại để ôn.
- 120 đề luyện thêm đã phát hành trước đây nằm trong mục **Đề phiên bản trước**. Bài đã nộp, bản nháp, bài được giao và điểm chấm tay vẫn dùng mã đề và đáp án cũ. Bản chỉnh sửa có chỉ số đề mới.
- Nguồn câu hỏi mới nằm trong `content/*.txt`. Chạy `npm run content:build` sau khi cập nhật nội dung để sinh đồng thời phần dữ liệu hiện hành trong `index.html` và `lib/grading-bank.js`. Mỗi câu trắc nghiệm viết theo thứ tự câu dẫn, đáp án đúng và ba phương án còn lại, ngăn cách bằng dấu `|`. Dòng bắt đầu bằng `>` là bài đọc, dòng bắt đầu bằng `!` là yêu cầu tự luận và gợi ý chấm.
- Khi đã phát hành đề, giữ nguyên chỉ số và thứ tự câu/phương án để bài làm đã lưu còn khớp. Nếu cần thay nội dung hoặc thứ tự phương án của một đề đã phát hành, thêm phiên bản với mã đề mới cùng rubric tương ứng.
- Mỗi đề mở rộng có thang điểm 10. Câu tự luận và nói có gợi ý chấm riêng.
- Mục "Đề thi các trường" có 41 liên kết theo môn (một số liên kết dùng chung giữa môn hoặc là thư viện nhiều năm). Các đề nguồn chưa nhập nguyên văn vào bộ chấm điểm.

## Vercel — hosting miễn phí cho mục đích cá nhân

1. Đăng nhập https://vercel.com bằng tài khoản GitHub chủ sở hữu repo.
2. Add New > Project > Import Git Repository > dnhpro/Hocky1lop4.
3. Chọn Framework Preset Other, Build Command `npm run build`, Output Directory `public` (theo vercel.json). Kết nối Blob private với project để có biến BLOB_READ_WRITE_TOKEN. Nếu dùng tên miền riêng cho mã QR, đặt `PUBLIC_URL` thành địa chỉ HTTPS gốc (ví dụ `https://ontap.example.com`). Với nhiều tên miền, có thể thêm danh sách địa chỉ tin cậy phân cách bằng dấu phẩy vào `PUBLIC_ALLOWED_ORIGINS`. Nếu để trống, Vercel cung cấp các tên miền production và preview.
4. Deploy và kiểm tra domain Vercel hiển thị. Không cần đổi repo sang public; cấp quyền cho Vercel truy cập repo. Website sản xuất có thể công khai trong khi mã nguồn GitHub vẫn private; kiểm tra thiết lập Deployment Protection và giới hạn Hobby.
5. Không có khóa API hoặc biến môi trường bắt buộc.

Production: https://hocky1lop4.vercel.app. Đã kết nối Vercel, triển khai từ nội dung repo qua API; GitHub Login Connection trên Vercel vẫn chưa liên kết nên chưa tự deploy khi push.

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
`npm test` kiểm tra dữ liệu trình duyệt khớp rubric máy chủ, thang điểm 10, đáp án, lựa chọn trùng, tỷ lệ câu lặp và phân bố A/B/C/D. Bộ test cũng khóa rubric của 157 mã đề cũ để bảo vệ bài đã lưu.

## V2 – Khu vực phụ huynh và bài nghe MP3

- Máy học: vào Kết nối phụ huynh, đọc thông báo, bật chia sẻ, sao chép mã ngẫu nhiên 32 ký tự. Máy phụ huynh: vào Xem bài làm, nhập mã, bấm Xem bài của con. Một mã dành cho một máy học. Mã là khóa truy cập, không chia sẻ công khai.
- Đồng bộ bài đang làm và tối đa 20 bài đã nộp; tự làm mới 45 giây, tùy mạng/giới hạn Blob Hobby. Có nút đồng bộ ngay và xóa bản sao server. Không cần tên thật, không ghi dữ liệu học sinh vào repo. Bản ghi trước V2 chỉ có điểm.
- `npm ci && npm run build` tạo 27 MP3 mono, 64 kbps trong `public/audio/`; phát bằng HTML audio, không phụ thuộc giọng TTS trên điện thoại. Muốn thử tại máy tính, dùng `npx serve public`; API đồng bộ chỉ hoạt động trên Vercel hoặc khi chạy `vercel dev` với private Blob được cấu hình.
- Câu tự luận vẫn cần phụ huynh đối chiếu; hệ thống không tự chấm điểm toàn bài nếu có câu mở.

## V3.1 – Thời gian và tiến độ theo đề

- Mặc định: Toán 40 phút, Tiếng Việt 60 phút, các môn còn lại 35 phút. Có thể chọn 15–90 phút trước khi bắt đầu. Thời hạn lưu trong bài nháp; hết giờ tự nộp khi trang đang mở hoặc khi quay lại. Không có tiến trình nền trên điện thoại khi đóng trình duyệt.
- Danh sách học sinh lọc chưa làm, đang làm, đã nộp. Chỉ mục hoàn thành lưu riêng khỏi 100 kết quả chi tiết trên máy. Đồng bộ tới phụ huynh khi liên kết; bản sao online giữ 20 bài chi tiết, 8 bài nháp và trạng thái toàn bộ đề. Dữ liệu cũ được khôi phục từ lịch sử còn trên thiết bị.
- Khu vực phụ huynh có kho đáp án và hướng dẫn theo dạng bài, xem từng câu. Hướng dẫn chưa được giáo viên kiểm duyệt; đáp án vẫn có trong mã trình duyệt.
- Hồ sơ V3 dùng mã phụ huynh và mã mời học sinh riêng biệt, lưu trên Blob riêng tư. Phụ huynh tạo hồ sơ, sao chép mã học sinh, học sinh dán ở mục Liên kết học sinh; giữ riêng mã khôi phục. Mỗi hồ sơ hỗ trợ một máy học và một nhiệm vụ hiện hành; có thể tạo lại mã để thu hồi mã học sinh cũ. Chưa tích hợp đăng nhập email/Google, QR hay OTP 6 số. Chưa có chấm tự luận từ xa.
- Mã nguồn đã kiểm tra với DOM giả lập; cần thử thêm trên điện thoại thật và luồng kết nối API V3 production.


## V3.2 – Chấm điểm thang 10

- Mọi bài nộp đều hiển thị điểm đã đạt trên thang 10. Nếu còn câu mở, ghi rõ điểm tạm tính và số điểm chờ chấm; không quy đổi điểm trắc nghiệm thành điểm toàn bài.
- Phụ huynh dùng Quản lý học sinh & giao bài để nhập điểm từng câu tự luận, phần nói hoặc đọc thành tiếng; API chỉ chấp nhận quyền phụ huynh, giới hạn điểm theo từng câu, lưu riêng với dữ liệu học sinh. Học sinh tải điểm cập nhật khi mở trang chủ đã liên kết. Mã ghép nối cũ chỉ xem từ xa; có thể chấm cục bộ trên cùng thiết bị.
- 6 đề Tiếng Việt ban đầu: đọc hiểu 7 + đọc thành tiếng 3 (phụ huynh chấm) + viết 10, lấy tổng chia 2. Đề Khoa học gốc tổng 9,5, quy đổi ×10/9,5. 150 đề còn lại giữ tổng 10. Điểm từng phần làm tròn 2 chữ số khi hiển thị.
- Đã kiểm thử tính điểm và hiển thị 157 đề bằng DOM giả lập; API phân quyền, điểm vượt giới hạn, lưu/đọc điểm được kiểm thử với kho giả lập. Bài cũ không có câu trả lời chi tiết vẫn không thể chấm từng câu.


## V3.3.1 – Khôi phục đồng bộ và bảo mật

- Học sinh: Liên kết học sinh → gửi lại bài đã làm. Trang chủ hiển thị trạng thái đồng bộ và số bài trên máy chủ. Khi mất mạng, giữ bài trên máy, thử lại với backoff, khi mở trang hoặc online. Hồ sơ mới yêu cầu xác nhận nếu nhập cả lịch sử cũ. Không xóa dữ liệu trình duyệt trước khi đồng bộ thành công.
- Phụ huynh: Quản lý học sinh & giao bài → mở đúng hồ sơ → Làm mới kết quả. Kết nối 32 ký tự cũ còn được hỗ trợ riêng để đọc dữ liệu cũ. Mỗi lô lịch sử được lưu vào journal riêng, không ghi đè `data.json` cũ, gộp và chống trùng theo lần nộp. Bản nháp theo thiết bị; dữ liệu cũ không còn trên máy hoặc server không thể tái tạo.
- Máy chủ kiểm tra dữ liệu đầu vào, tính lại điểm khách quan từ câu trả lời bằng rubric riêng, không tin tổng điểm gửi lên. Bản ghi thiếu câu trả lời có nhãn chưa xác minh. Chỉ mã phụ huynh có quyền lưu điểm tự luận trên máy chủ.
- CSP script-src self, JS và CSS tách riêng khi build, escape nội dung, sửa so sánh số và kiểm tra dữ liệu null; cải thiện ô nhập mã, trạng thái đồng bộ và chống làm mới trong lúc nhập điểm.
- Kiểm thử production V3.3.1: 25 bài cũ + 2 lần ghi đồng thời = 27 bài; gửi lại không nhân đôi; từ chối dữ liệu sai và mã con ghi điểm; hai browser context độc lập ở 320/390px nộp bài và phụ huynh thấy bài thứ 28. Dữ liệu QA giả lập, không sử dụng bài thật của con. Chưa kiểm thử iOS/Android vật lý. Kho đáp án vẫn nằm trong client cho chế độ ôn tập offline; không phải hệ thống thi chống gian lận. Thời hạn hiện vẫn tính trên thiết bị, chưa có phiên thi do máy chủ xác thực. Journal tăng số lượt đọc Blob; theo dõi quota Hobby nếu sử dụng lớn.
