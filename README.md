# Stylo / Affiliate Video

MVP giao diện cho quy trình: một link sản phẩm Shopee/affiliate → chọn người
mẫu → tạo brief lookbook 3 hoặc 6 phối đồ.

## Chạy cục bộ

```powershell
npm install
npm run dev
```

Mở `http://localhost:3000`.

## Nhập trực tiếp từ trang Shopee (không cần API key)

1. Chạy Stylo tại cổng `3002`:

   ```powershell
   npm run dev -- --port 3002
   ```

2. Trong Chrome, mở `chrome://extensions`, bật **Developer mode**, rồi chọn
   **Load unpacked**.
3. Chọn thư mục `D:\tools\anfiliate-video\chrome-extension`.
4. Mở một trang sản phẩm Shopee, bấm icon extension **Stylo · Nhập sản phẩm
   Shopee**, rồi chọn **Nhập sản phẩm vào Stylo**.

Extension đọc dữ liệu đang hiển thị trong tab bạn đang mở và chuyển chúng vào
Stylo. Nó không đăng nhập thay bạn hoặc cố vượt qua giới hạn của Shopee.

## Tải ảnh cảnh video

Ở màn **Tạo hình**, bấm từng ô để tải ảnh JPG, PNG hoặc WebP (tối đa 12 MB).
Bạn có thể thay ảnh bất kỳ lúc nào trước khi ghép video. Luồng này không cần
API key tạo ảnh và không phát sinh phí AI.

## Ghép video

Khi đã tải đủ ảnh, bấm **Tạo video MP4**. Bản hiện tại ghép mỗi ảnh thành một
cảnh 4 giây theo thứ tự và thêm caption tương ứng. Cần có FFmpeg tại
`D:\tools\ffmpeg\ffmpeg.exe`, hoặc đặt biến môi trường `FFMPEG_PATH` tới vị
trí FFmpeg của bạn.

## Trạng thái hiện tại

- Có hai cách nhập: extension Chrome từ tab Shopee, hoặc endpoint thử đọc
  metadata công khai của link.
- Bước tiếp theo: lưu sản phẩm bền vững, tạo ảnh người mẫu mặc outfit và render
  video.
