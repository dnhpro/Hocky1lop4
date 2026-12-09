# Hocky1lop4

Trang ôn tập học kỳ I lớp 4, có 157 đề hiện hành cho 6 môn, bài nghe MP3, lưu nháp và chấm điểm. Phụ huynh có thể liên kết thiết bị, giao bài và chấm tự luận. Đáp án có trong trình duyệt để phục vụ ôn tập.

## Chạy cục bộ

Cần Node.js 22 trở lên. Bản tĩnh lưu bài vào trình duyệt; dùng `vercel dev` và biến môi trường bên dưới để thử API.

```sh
npm ci
npm run build
python3 -m http.server 8765 --directory public
```

Mở `http://localhost:8765`. Trên Windows có thể chạy `start-local.cmd`; `start-public.cmd` dùng thêm `cloudflared` để chia sẻ bản tĩnh tạm thời.

## Cấu trúc

- `src/` chứa HTML, CSS, mã trình duyệt và dữ liệu đề theo môn.
- `content/` chứa nguồn câu hỏi và gợi ý chấm mới. `assets/` chứa biểu tượng, font và 27 tệp bài nghe đã tạo sẵn.
- `api/` chứa Vercel Functions. `lib/` chứa chấm điểm, phân quyền và đồng bộ.
- `npm run content:build` cập nhật dữ liệu theo môn và rubric. Câu trắc nghiệm có câu dẫn, đáp án đúng rồi ba lựa chọn khác, phân tách bằng `|`. Dòng `>` là bài đọc và `!` là câu tự luận kèm gợi ý chấm.
- Đề có bài làm đã lưu giữ nguyên mã, câu hỏi và thứ tự đáp án. Các bản cũ nằm trong mục **Đề phiên bản trước**.

## Biến môi trường

| Tên | Công dụng |
|---|---|
| `BLOB_READ_WRITE_TOKEN` | Token của kho Blob private hiện có. |
| `PARENT_TOKEN_SECRET` | Bí mật riêng, ít nhất 32 ký tự, để suy ra mã phụ huynh. Giữ ổn định qua các lần triển khai. |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Redis cho giới hạn tần suất và xác minh đăng ký. Bắt buộc ở production. |
| `ABUSE_CHALLENGE_SECRET` | Bí mật riêng để ký thử thách chống bot khi đăng ký. Bắt buộc ở production. |
| `PUBLIC_URL`, `PUBLIC_ALLOWED_ORIGINS` | Tùy chọn cho địa chỉ QR và tên miền tin cậy. |

## Kiểm tra và triển khai

Chạy `npm run lint`, `npm test` và `npm run build`. Xem [hướng dẫn nối Git và Vercel](DEPLOY.md) và [lịch sử phiên bản](CHANGELOG.md).

Khi đồng bộ, phụ huynh xem tối đa 20 bài gần nhất, 8 bài nháp và tiến độ các đề. Dữ liệu trên thiết bị và các Blob lịch sử trước khi chuyển đổi được giữ.
