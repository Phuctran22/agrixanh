# 🌿 AgriXanh - Hệ thống Thương mại Điện tử Nông sản Tích hợp AI

AgriXanh là nền tảng thương mại điện tử chuyên biệt cho nông sản sạch, tích hợp trí tuệ nhân tạo (AI Vision) hỗ trợ nhận diện chất lượng, quản lý đơn hàng, kho vận và chăm sóc khách hàng.

## 🚀 Cấu trúc dự án

```
AgriXanh/
├── backend/            # FastAPI backend (Python)
│   ├── app/            # API routers, models, core configs
│   ├── main.py         # Entry point FastAPI
│   └── requirements.txt
├── frontend/           # React + Vite frontend
│   ├── src/            # Components, pages, layouts, store
│   └── package.json
├── diagrams/           # Sơ đồ thiết kế hệ thống
└── run_backend.bat     # Script chạy nhanh backend
└── run_frontend.bat    # Script chạy nhanh frontend
```

## 🛠️ Hướng dẫn cài đặt & Chạy

### 1. Backend (FastAPI + SQL Server)

Cài Python 3.12, SQL Server Express và Microsoft ODBC Driver 18 for SQL Server.
Trong SSMS, kết nối `localhost\SQLEXPRESS` bằng **Windows Authentication**
và chạy câu lệnh sau ở database `master` để tạo database nếu chưa có.

```sql
IF DB_ID(N'agrixanh_db') IS NULL
    CREATE DATABASE [agrixanh_db];
```

Trong PowerShell, từ thư mục gốc của dự án:

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
.\.venv\Scripts\python.exe -m uvicorn main:app --reload
```

Trong `backend/.env`, đặt `SQL_SERVER=localhost\SQLEXPRESS` và
`DB_NAME=agrixanh_db`. Mẫu cấu hình bật `SQL_TRUST_SERVER_CERTIFICATE`
để dùng chứng chỉ tự ký trên máy phát triển. Quyền truy cập đến từ tài khoản
Windows chạy backend. Lần khởi động đầu, tài khoản cần quyền tạo bảng.

Backend tạo các bảng trong schema `dbo`. `SQL_SEED_DEMO_DATA=true` nạp dữ liệu
demo khi các bảng người dùng, sản phẩm, đơn hàng và danh mục đều trống.
Tắt tùy chọn này với dữ liệu thật. Để tạo tài khoản
quản trị trên database, chạy `.\.venv\Scripts\python.exe create_admin.py`
từ thư mục `backend`.

- Swagger API `http://localhost:8000/docs`
- Kiểm tra kết nối database `http://localhost:8000/health`

### 2. Frontend (React + Vite)
```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```
Giao diện người dùng: `http://localhost:5173`

### Giao hàng

- Thử trên máy local bằng cách đặt `SHIPPING_DEMO=true` trong `backend/.env`, để trống `GHN_TOKEN` rồi khởi động lại backend. Danh mục mô phỏng có một số xã/phường ở Hồ Chí Minh, Hà Nội và Đà Nẵng. Quản trị viên có thể cập nhật trạng thái vận đơn mô phỏng ở **Vận chuyển → Vận đơn**.
- Để dùng GHN, đặt `SHIPPING_DEMO=false`, cấu hình `GHN_ENV=staging`, `GHN_TOKEN`, `GHN_SHOP_ID` và `GHN_WEBHOOK_SECRET` (chuỗi ngẫu nhiên ít nhất 32 ký tự). Đăng ký HTTPS endpoint `/api/v1/webhooks/carriers/ghn` và header `X-AgriXanh-Webhook-Secret` có cùng giá trị trong trang quản lý webhook của GHN. Sau khi kiểm thử staging, dùng token, Shop ID và webhook của môi trường production. Giữ `GHN_ACCEPTS_FRESH=false` cho đến khi GHN xác nhận nhận nhóm hàng tươi tương ứng. Dịch vụ GHN tiêu chuẩn không dùng để giao hàng yêu cầu giữ lạnh.
- Nhà vườn dùng **Vận chuyển** để khai báo điểm lấy hàng và quy cách của từng sản phẩm. Khi người mua chọn tỉnh, xã/phường và dịch vụ ở giỏ hàng, checkout tạo một đơn con cho mỗi nhà vườn. Nhà vườn mở **Đơn hàng** để xác nhận vận đơn và đính kèm liên kết bằng chứng đóng gói. Người mua xem hành trình và gửi bằng chứng sự cố trong **Tài khoản → Đơn hàng**.
- Quản trị viên dùng **Vận chuyển → Hub và shipper** để cấu hình hub, vùng giao, chặng đến hub và công suất. Mỗi ca tính theo ngày Việt Nam. Gán vai trò `SHIPPER` cho tài khoản trước khi cấu hình shipper và phân công vận đơn. Shipper nhận việc tại `/courier`, quét bằng máy quét dạng bàn phím hoặc nhập mã vận đơn, cập nhật giao nhận và nộp tiền theo ca.
- Với COD, quản trị viên nhập số tiền và cước thực tế theo từng vận đơn ở **Vận chuyển → Đối soát COD**. Khoản khớp được đưa vào số dư có thể rút của nhà vườn. Khoản lệch chờ rà soát và gửi lại kỳ đối soát. Hoàn tiền được ghi nhận bằng mã giao dịch sau khi đã thực hiện chuyển tiền cho người mua.

Chạy kiểm thử luồng giao hàng trên cơ sở dữ liệu local đã có dữ liệu demo bằng `python test_purchase_flow.py` trong thư mục `backend`.

### Phân quyền

Backend tạo các bảng RBAC trên SQL Server khi khởi động và chuyển vai trò
từ các tài khoản hiện có. Tài khoản mới có quyền người mua. Người mua gửi
hồ sơ tại `/sell`, quản trị viên duyệt tại `/admin/seller-applications`.
Khi được duyệt, tài khoản có thêm quyền người bán và vẫn mua hàng được.

Đặt lại mật khẩu qua email cần cấu hình `PUBLIC_APP_URL`, `SMTP_HOST`,
`SMTP_PORT`, `SMTP_FROM` và thông tin đăng nhập SMTP nếu máy chủ yêu cầu.
AI cần `GEMINI_API_KEY` trong `backend/.env` và phiên bản mô hình đang hoạt động.
Model mặc định là `gemini-3.1-flash-lite`; admin có thể đổi trong cấu hình AI.
Thiếu key hoặc Gemini gặp lỗi sẽ trả lỗi, không tạo kết quả mô phỏng.
Ảnh không phải nông sản, không khớp tên hoặc không đủ rõ sẽ bị từ chối phân hạng.
Kết quả demo cũ cần phân tích lại bằng AI trước khi gắn vào hoặc duyệt bán sản phẩm.
Ảnh hợp lệ được tự động duyệt khi độ tươi **≥ 75/100** và đạt **Loại 1 hoặc Loại 2**.
Người bán nhấn **Đăng bán ngay** để tạo sản phẩm ở trạng thái đang bán; kết quả còn lại
có nút **Gửi hồ sơ xét duyệt** và sản phẩm ở trạng thái chờ duyệt.
Độ tin cậy AI chỉ để tham khảo. Lô có ảnh gần giống lô khác vẫn cần kiểm tra thủ công.
Chạy kiểm thử AI không cần cơ sở dữ liệu hay gọi Gemini: `python -m unittest test_ai_vision` trong `backend`.
Kiểm thử tự duyệt qua HTTP, rollback dữ liệu SQL Server và giả lập Gemini: `python test_ai_approval_flow.py` trong `backend`.

### Agent phát triển trong Codex

Agent `agrixanh_dev` được định nghĩa trong [`.codex/agents/agrixanh_dev.toml`](.codex/agents/agrixanh_dev.toml). Mở dự án AgriXanh trong Codex và gọi agent theo tên khi giao việc. Ví dụ:

> Dùng agent `agrixanh_dev` để sửa lỗi checkout nhiều nhà vườn và kiểm thử bằng chế độ giao hàng mô phỏng.
