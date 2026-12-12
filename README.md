# 🌿 AgriXanh — Hệ thống TMĐT Nông sản Tích hợp AI

Nền tảng thương mại điện tử nông sản sạch đa nhà vườn tích hợp **Hybrid Explainable AI Vision 4 bước** phân loại chất lượng tự động, truy xuất nguồn gốc lô **QR 4 góc**, tồn kho **FEFO**, giao vận chuỗi lạnh và **Trợ lý AI Copilot** phân quyền theo vai trò.

## ✨ Tính năng chính

- **Phân quyền RBAC 5 vai trò**: `GUEST`, `BUYER`, `SELLER`, `SHIPPER`, `ADMIN` với xác thực JWT và thu hồi phiên khi đổi mật khẩu.
- **Hybrid AI Vision 4 bước**: Kết hợp lọc màu HSV, CNN nội bộ (`EfficientNet-B0`), Google Gemini Vision và Logic mờ giải mờ CoG theo thang 4 hạng (`Loại 1`, `Loại 2`, `Hàng chế biến`, `Hàng loại bỏ` — chặn cứng HTTP 422).
- **Truy xuất lô QR 4 góc**: Chụp 4 góc ảnh kèm mã thử thách 4 số, chống trùng ảnh bằng SHA-256 & Perceptual Hash, xóa EXIF và in nhãn PDF QR.
- **Đặt hàng đa nhà vườn, FEFO & COD**: Tự tách đơn theo từng shop, trừ kho theo hạn gần nhất (FEFO), sổ cái tồn kho bất biến, định tuyến chuỗi lạnh 10 tỉnh/thành và đối soát COD theo kỳ.
- **AI Copilot Zero-Trust**: Hỗ trợ riêng 3 phân hệ Khách hàng, Nhà vườn và Quản trị viên, kèm theo dõi hạn mức Quota ngày (GMT+7).

## 🧱 Công nghệ sử dụng

- **Frontend**: React 19, Vite 8, Tailwind CSS v4
- **Backend**: Python 3.12, FastAPI, Pydantic v2, SQLAlchemy Core (`aioodbc`)
- **Cơ sở dữ liệu**: Microsoft SQL Server (schema `dbo.*`)
- **AI & Xử lý ảnh**: Google Gemini API, PyTorch (`EfficientNet-B0`), Pillow, `qrcode`

## 📁 Cấu trúc dự án

```text
AgriXanh/
├── backend/            # FastAPI API, Hybrid AI Vision, mô hình CNN & cấu hình SQL Server
│   ├── app/            # api/, core/, models/, models_ml/, utils/
│   ├── main.py         # Điểm khởi chạy FastAPI
│   ├── create_admin.py # Tạo tài khoản quản trị viên
│   └── requirements.txt
├── frontend/           # Ứng dụng web React + Vite
│   ├── public/
│   ├── src/            # components/, layouts/, pages/, services/, store/, utils/
│   └── package.json
├── run_backend.bat     # Chạy nhanh Backend (Windows)
└── run_frontend.bat    # Chạy nhanh Frontend (Windows)
```

## 🚀 Cài đặt & Khởi chạy

### 1. Tạo cơ sở dữ liệu SQL Server

Cài đặt **Python 3.12**, **SQL Server Express** và **Microsoft ODBC Driver 18 for SQL Server**, sau đó tạo database trên `localhost\SQLEXPRESS`:

```sql
IF DB_ID(N'agrixanh_db') IS NULL
    CREATE DATABASE [agrixanh_db];
```

### 2. Chạy Backend (Port `8000`)

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
.\.venv\Scripts\python.exe -m uvicorn main:app --reload
```

- Tạo tài khoản Admin: `.\.venv\Scripts\python.exe create_admin.py` (từ thư mục `backend`).
- Tài liệu API: `http://localhost:8000/docs` · Kiểm tra kết nối: `http://localhost:8000/health`

### 3. Chạy Frontend (Port `5173`)

```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```

- Giao diện web: `http://localhost:5173`
- Trên Windows sau khi đã cài gói, có thể mở nhanh bằng `run_backend.bat` và `run_frontend.bat`.

## ⚙️ Lưu ý cấu hình `backend/.env`

- **SQL Server**: Giữ `SQL_SERVER=localhost\SQLEXPRESS`, `DB_NAME=agrixanh_db`, `SQL_TRUST_SERVER_CERTIFICATE=true`. Bật `SQL_SEED_DEMO_DATA=true` để tự nạp dữ liệu mẫu khi database còn trống.
- **AI Vision & Copilot**: Điền `GEMINI_API_KEY` hợp lệ (không tự sinh kết quả giả khi thiếu key).
- **Giao vận**: Đặt `SHIPPING_DEMO=true` để chạy mô phỏng nội bộ; khi tích hợp GHN thực tế, đặt `SHIPPING_DEMO=false` và cấu hình `GHN_TOKEN`, `GHN_SHOP_ID`, `GHN_WEBHOOK_SECRET`.
- **Email đặt lại mật khẩu**: Cấu hình `PUBLIC_APP_URL`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`.
