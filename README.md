# Cove

Cove là ứng dụng web nhắn tin thời gian thực dành cho trò chuyện 1-1 và nhóm. Người dùng có thể tìm bạn bằng username, gửi tin nhắn và tệp đính kèm, hoặc gọi thoại và video ngay trong trình duyệt.

[Mở bản demo Cove](https://cove-realtime-chatapp-frontend.vercel.app) · [Tài liệu Swagger](https://cove-realtime-chatapp-backend.onrender.com/api-docs/)

## Tính năng

- **Tài khoản và bạn bè** · Đăng nhập bằng email và mật khẩu, Google hoặc GitHub. Người dùng mới tự chọn username duy nhất để bạn bè tìm thấy. Chỉnh hồ sơ, đổi ảnh đại diện và nhận lời mời kết bạn theo thời gian thực.
- **Hội thoại** · Chat 1-1 và nhóm, quản lý thành viên, gửi văn bản, ảnh và tệp. Hỗ trợ trạng thái đang gõ, đã xem, số tin chưa đọc, phân trang lịch sử, thả cảm xúc, sửa và thu hồi tin nhắn.
- **Cuộc gọi** · Gọi thoại hoặc video 1-1 qua WebRTC. Cloudflare TURN cung cấp đường chuyển tiếp khi kết nối trực tiếp gặp trở ngại. Cove báo khi người nhận ngoại tuyến và ghi cuộc gọi nhỡ nếu sau 30 giây chưa có người trả lời.
- **Giao diện** · Bố cục cho desktop và điện thoại, chế độ sáng/tối và skeleton khi khôi phục phiên hoặc tải dữ liệu chat.

## Kiến trúc

| Thành phần | Công nghệ và vai trò |
| --- | --- |
| Frontend | React, TypeScript, Vite, Tailwind CSS và Zustand |
| Backend | Node.js và Express phục vụ REST API. Socket.IO chuyển tin nhắn, sự kiện bạn bè, trạng thái online và tín hiệu cuộc gọi |
| Dữ liệu | MongoDB và Mongoose lưu tài khoản, bạn bè, hội thoại, tin nhắn và thông tin tệp |
| Trạng thái tạm thời | Redis đếm lượt thử đăng nhập và lưu trạng thái online có thời hạn |
| Tệp đính kèm | Backend nhận tệp qua Multer và lưu vào bucket Supabase Storage riêng tư. Giới hạn 25 MiB mỗi tệp |
| Xác thực | OAuth với Google và GitHub, JWT access token cho API và Socket.IO, cookie refresh `HttpOnly` để khôi phục phiên |
| Triển khai | Frontend trên Vercel, backend trên Render, dữ liệu trên MongoDB Atlas, Redis trên Upstash và tệp trên Supabase Storage |

Mã giao diện nằm trong [`frontend/`](frontend/). REST API, dịch vụ và socket handlers nằm trong [`backend/`](backend/). File [`compose.yaml`](compose.yaml) chạy Cove cùng MongoDB và Redis trên máy local.

## Chạy cục bộ

### Chạy toàn bộ bằng Docker

Cần Docker với Compose v2.24 trở lên. [Tài liệu Docker Compose](https://docs.docker.com/compose/how-tos/environment-variables/set-environment-variables/#additional-information-1)

Chạy các lệnh sau để clone và khởi động Cove.

~~~bash
git clone https://github.com/Phuist/cove-realtime-chatapp.git
cd cove-realtime-chatapp
docker compose up --build
~~~

Mở [http://localhost:5000](http://localhost:5000) để đăng ký, đăng nhập và chat. React, REST API và Socket.IO dùng chung địa chỉ này. Compose tự khởi động MongoDB và Redis, còn Cove tự tạo khóa JWT riêng cho máy local. Bạn có thể bắt đầu ngay mà không cần tạo file `.env` hoặc tài khoản dịch vụ đám mây.

- Dùng `docker compose down` để dừng. Dữ liệu MongoDB, Redis và khóa JWT vẫn nằm trong các volume. Chỉ thêm `--volumes` khi muốn xóa chúng và bắt đầu lại.
- Kết nối Redis Insight đến `127.0.0.1:6379`. MongoDB nằm trong mạng nội bộ của Compose. Nếu cổng trên máy đã được dùng, đặt `COVE_PORT` hoặc `REDIS_PORT` trước khi chạy Compose.

Để thử tải ảnh đại diện hoặc tệp, tạo bucket riêng tư `cove-media` trong Supabase với giới hạn ít nhất 25 MiB. Tạo `compose.local.env` ở thư mục gốc và điền thông tin dự án. Sau đó chạy lại `docker compose up -d`.

~~~dotenv
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SECRET_KEY=<secret-key-cua-supabase>
SUPABASE_STORAGE_BUCKET=cove-media
~~~

### Phát triển bằng npm

Cần Node.js 24, npm và một MongoDB có thể truy cập từ máy. Có thể chạy riêng Redis bằng `docker compose up -d redis`. Dừng dịch vụ `app` của Compose trước nếu backend npm dùng cùng cổng 5000.

Tạo file `backend/.env` theo mẫu sau rồi thay các giá trị minh họa trước khi chạy:

~~~dotenv
PORT=5000
CLIENT_URL=http://localhost:5173
MONGODB_URI=mongodb://127.0.0.1:27017/cove
REDIS_URL=redis://127.0.0.1:6379
ACCESS_TOKEN_SECRET=<khoa-access-token>
REFRESH_TOKEN_SECRET=<khoa-refresh-token>
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SECRET_KEY=<secret-key-cua-supabase>
SUPABASE_STORAGE_BUCKET=cove-media
~~~

- **MongoDB** · Khởi chạy MongoDB local hoặc dùng URI của Atlas.
- **JWT** · Tạo hai khóa riêng biệt bằng cách chạy lệnh dưới đây hai lần. Đặt mỗi khóa vào đúng biến của backend.
- **Supabase** · Tạo bucket riêng tư `cove-media` với giới hạn ít nhất 25 MiB. Nếu chỉ thử chat văn bản, có thể bỏ các biến Supabase. Lưu secret của Supabase và khóa JWT trong cấu hình backend.

~~~bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
~~~

Từ thư mục gốc của repo, chạy:

~~~bash
cd backend
npm ci
npm run dev
~~~

#### Cấu hình và chạy frontend

Tạo file `frontend/.env`:

~~~dotenv
VITE_API_URL=http://localhost:5000/api
VITE_SOCKET_URL=http://localhost:5000
~~~

Trong terminal khác, từ thư mục gốc của repo, chạy:

~~~bash
cd frontend
npm ci
npm run dev
~~~

| Địa chỉ local | Dùng để |
| --- | --- |
| [http://localhost:5000](http://localhost:5000) | Mở Cove khi chạy toàn bộ bằng Compose |
| [http://localhost:5173](http://localhost:5173) | Mở Cove khi chạy frontend bằng Vite |
| [http://localhost:5000/api/health](http://localhost:5000/api/health) | Kiểm tra HTTP server |
| [http://localhost:5000/api-docs/](http://localhost:5000/api-docs/) | Xem tài liệu Swagger cho 29 REST API |
| [OpenAPI JSON](http://localhost:5000/api-docs/openapi.json) | Import tài liệu vào Postman |

### Thử nhanh

Đăng ký hai tài khoản trong hai hồ sơ trình duyệt riêng, hoặc dùng một cửa sổ thường và một cửa sổ ẩn danh. Tìm nhau theo username, chấp nhận lời mời và thử gửi tin nhắn, thả cảm xúc hoặc gọi thoại.

Trong Redis Insight, lọc `cove:presence:user:*` để quan sát trạng thái online. Lọc `cove:login:attempts:*` để xem bộ đếm đăng nhập. Khi Redis được cấu hình, sau 5 lượt thử sai trong 5 phút, lượt tiếp theo với cùng email trả `429`.

## Build và triển khai

Kiểm tra frontend từ thư mục `frontend/`:

~~~bash
npm run lint
npm run build
~~~

| Dịch vụ | Nhánh | Root Directory | Lệnh | Kiểm tra |
| --- | --- | --- | --- | --- |
| Render | `main` | `backend` | `npm ci`, sau đó `npm start` | `/api/health` |
| Vercel | `main` | `frontend` | `npm ci`, sau đó `npm run build` | Output `dist` |

- Trên **Render**, đặt `NODE_ENV=production` và `CLIENT_URL` bằng origin của frontend, hiện là `https://cove-realtime-chatapp-frontend.vercel.app`. Cấu hình `MONGODB_URI`, `REDIS_URL`, hai khóa JWT và các biến Supabase trong **Environment**. Bật `SWAGGER_ENABLED=true` để công khai tài liệu Swagger ở `/api-docs/`. Giao diện Swagger chỉ dùng để xem tài liệu.
- Trên **Vercel**, đặt `VITE_API_URL` là `https://cove-realtime-chatapp-backend.onrender.com/api` và `VITE_SOCKET_URL` là `https://cove-realtime-chatapp-backend.onrender.com`. Các request `/api/auth/*` đi qua rewrite trong [`frontend/vercel.json`](frontend/vercel.json) để đăng nhập và khôi phục phiên dùng chung origin với giao diện. Production mặc định dùng `VITE_AUTH_API_URL=/api`.
- Dùng HTTPS để trình duyệt có thể cấp quyền micro và camera. Sau khi cả hai dịch vụ deploy, thử đăng nhập rồi tải lại `/chat` để xác nhận phiên vẫn được khôi phục. [MDN về quyền truy cập thiết bị](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)

### Cấu hình TURN cho cuộc gọi khác mạng

1. Trong Cloudflare Dashboard, mở **Realtime → TURN Server** và tạo TURN key. Thêm ID vào `TURN_KEY_ID` và secret của key vào `TURN_KEY_API_TOKEN` trong **Environment** của backend trên Render, rồi deploy lại backend. Khi chạy bằng npm ở local, đặt hai biến trong `backend/.env`. Khi chạy Compose, đặt chúng trong `compose.local.env`. [Tài liệu Cloudflare về TURN credentials](https://developers.cloudflare.com/realtime/turn/generate-credentials/)
2. Backend cấp thông tin TURN dùng trong một giờ cho từng người tham gia cuộc gọi qua Socket.IO. Giữ khóa Cloudflare ở backend. Mặc định WebRTC có thể dùng kết nối trực tiếp hoặc relay. Khi chưa cấu hình TURN hoặc dịch vụ tạm thời không phản hồi, Cove thử kết nối trực tiếp bằng STUN.
3. Để kiểm thử riêng đường relay, đặt `VITE_WEBRTC_RELAY_ONLY=true` cho bản build thử nghiệm và mở cùng bản đó trên cả hai thiết bị. Nếu dùng Vercel Preview, dùng URL preview ổn định được backend thử nghiệm cho phép trong `CLIENT_URL`. Thử gọi thoại hai chiều giữa máy tính dùng Wi‑Fi và điện thoại dùng 4G, sau đó thử gọi video. Bỏ biến này khỏi bản production để WebRTC tự chọn đường truyền.

### Đăng nhập với Google và GitHub

Tạo OAuth client loại **Web application** trên Google Cloud hoặc **OAuth App** trên GitHub. Với GitHub, **Homepage URL** là URL mở giao diện Cove. Với Google, luồng qua backend chỉ cần khai báo **Allowed redirect URIs**. [Tài liệu Google OAuth](https://developers.google.com/identity/protocols/oauth2/web-server) · [Tài liệu GitHub OAuth Apps](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app)

| Nhà cung cấp | Biến môi trường backend | Callback local | Callback production |
| --- | --- | --- | --- |
| Google | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | `http://localhost:5000/api/auth/google/callback` | `https://cove-realtime-chatapp-frontend.vercel.app/api/auth/google/callback` |
| GitHub | `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_REDIRECT_URI` | `http://localhost:5000/api/auth/github/callback` | `https://cove-realtime-chatapp-frontend.vercel.app/api/auth/github/callback` |

- Với npm local, đặt ID và secret trong `backend/.env`. Với Docker Compose, đặt chúng trong `compose.local.env`. Cove tự dùng callback local nếu backend chạy ở cổng mặc định 5000. Khi đổi cổng truy cập, đặt biến `*_REDIRECT_URI` theo callback thực tế và đăng ký đúng URL đó với nhà cung cấp.
- Trên Render, đặt cả ba biến của mỗi nhà cung cấp dùng cho production. Giữ client secret trong cấu hình backend.
- Người dùng mới hoàn tất họ tên và chọn username Cove sau khi xác thực. Nếu email đã có tài khoản Cove, người dùng đăng nhập bằng mật khẩu rồi vào **Hồ sơ → Liên kết tài khoản**. Việc liên kết yêu cầu xác nhận mật khẩu và email đã xác minh khớp với tài khoản Cove.
