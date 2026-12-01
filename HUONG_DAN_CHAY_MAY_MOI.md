# Chạy Stylo trên máy tính khác

Hướng dẫn này thiết lập bản chạy cục bộ của Stylo, Chrome extension và các mô hình AI chạy trên CPU. Không cần Gemini hoặc API trả phí.

## 1. Cài phần mềm cần thiết

Cài các phần mềm sau trên máy mới:

- Git for Windows
- Node.js LTS (20 trở lên)
- Python 3.12 64-bit
- Google Chrome
- FFmpeg

Kiểm tra trong PowerShell:

```powershell
git --version
node --version
npm --version
py -3.12 --version
```

Nếu `py -3.12` không hoạt động, cài Python 3.12 từ python.org và đánh dấu lựa chọn **Add Python to PATH** trong trình cài đặt.

## 2. Tải mã nguồn

Mở PowerShell tại thư mục muốn lưu dự án rồi chạy:

```powershell
git clone https://github.com/hoangdev8653/anfiliate-video.git
cd anfiliate-video
npm install
```

Khi đã clone từ trước, cập nhật bản mới nhất bằng:

```powershell
git pull origin main
npm install
```

## 3. Cài môi trường AI local

Tạo môi trường Python riêng cho thay mặt, nhận diện khuôn mặt và xoá nền:

```powershell
py -3.12 -m venv .venv-face
.\.venv-face\Scripts\python.exe -m pip install --upgrade pip
.\.venv-face\Scripts\python.exe -m pip install insightface==0.7.3 onnxruntime==1.20.1 opencv-python-headless==4.10.0.84 rembg==2.0.67
```

Cài các thư viện tách quần áo và phân loại gallery vào Python 3.12:

```powershell
py -3.12 -m pip install -r requirements-garment.txt
```

> Quan trọng: các script tách quần áo và phân loại gallery gọi lệnh `python`. Hãy kiểm tra `python --version` trả về Python 3.12. Nếu máy có nhiều bản Python, dùng App Execution Aliases của Windows để ưu tiên Python 3.12, hoặc cấu hình lệnh `python` trỏ về bản này.

Nếu cài `insightface` báo thiếu trình biên dịch C++, hãy cài **Build Tools for Visual Studio 2022** với workload **Desktop development with C++**, sau đó chạy lại lệnh cài ở trên.

## 4. Cài FFmpeg

Ứng dụng cần FFmpeg để xuất video MP4. Có hai cách:

1. Đặt file ở `D:\tools\ffmpeg\ffmpeg.exe`; hoặc
2. Đặt biến môi trường `FFMPEG_PATH` trỏ đến file `ffmpeg.exe`.

Ví dụ cho phiên PowerShell hiện tại:

```powershell
$env:FFMPEG_PATH = "C:\ffmpeg\bin\ffmpeg.exe"
```

Kiểm tra:

```powershell
& $env:FFMPEG_PATH -version
```

## 5. Chạy ứng dụng

Tại thư mục dự án, chạy:

```powershell
npm run dev -- --port 3002
```

Mở trình duyệt tại:

```text
http://localhost:3002
```

Không đóng cửa sổ PowerShell này trong lúc sử dụng ứng dụng.

## 6. Cài Chrome extension nhập ảnh Shopee

1. Mở Chrome tại `chrome://extensions`.
2. Bật **Chế độ dành cho nhà phát triển**.
3. Chọn **Tải tiện ích đã giải nén**.
4. Chọn thư mục `chrome-extension` bên trong dự án, ví dụ:

   ```text
   D:\du-an\anfiliate-video\chrome-extension
   ```

5. Mở trang chi tiết sản phẩm Shopee.
6. Bấm icon extension Stylo rồi chọn nhập sản phẩm.

Extension gửi ảnh gallery sang Stylo cục bộ tại `localhost:3002`. Khi thay đổi mã extension, quay lại `chrome://extensions` và bấm nút làm mới ↻ của Stylo, sau đó tải lại trang Shopee.

## 7. Lần chạy AI đầu tiên

Lần đầu dùng thay mặt hoặc tách người/xoá nền, mô hình AI sẽ được tải về máy:

- InsightFace: nhận diện và thay khuôn mặt.
- U2Net Human Segmentation: tách người mẫu và xoá nền.
- SegFormer Clothes: tách quần áo.

Các model này không nằm trong Git và không cần tải lại ở những lần dùng sau trên cùng máy. Máy chỉ có CPU sẽ mất vài giây đến vài chục giây cho mỗi ảnh.

## 8. Các file không đưa lên Git

Các nhóm sau đã có trong `.gitignore`:

- `.venv-face/`
- `node_modules/`, `.next/`
- `.env.local`
- ảnh Shopee đã nhập, ảnh tách nền, ảnh thay mặt và video render
- cache Python

Không commit API key, model AI, ảnh khách hàng hoặc video kết quả. Nếu cần cấu hình riêng ở máy mới, tạo `.env.local` thủ công và giữ file này chỉ trên máy đó.

## 9. Xử lý lỗi thường gặp

### Extension báo không kết nối được

- Kiểm tra app đang chạy tại `http://localhost:3002`.
- Trong Chrome, mở `chrome://extensions`, bấm ↻ extension Stylo.
- Tải lại trang Shopee bằng `Ctrl + R` rồi thử lại.

### Ảnh gallery bị mờ

- Bấm ↻ extension Stylo rồi nhập lại sản phẩm.
- Extension hiện tại tự bỏ phần resize URL của Shopee để tải ảnh gốc.

### Tách nền hoặc thay mặt lỗi

- Kiểm tra `.venv-face\Scripts\python.exe` tồn tại.
- Chạy lại các lệnh ở phần 3.
- Ưu tiên ảnh rõ mặt, chỉ có một người mẫu hoặc các người mẫu đứng tách nhau.

### Không xuất được MP4

- Kiểm tra đường dẫn `FFMPEG_PATH` hoặc `D:\tools\ffmpeg\ffmpeg.exe`.
- Kiểm tra ảnh đã chọn vẫn hiển thị trong Stylo trước khi bấm tạo video.
