# Cove

Cove là ứng dụng web nhắn tin thời gian thực dành cho trò chuyện 1-1 và nhóm. Người dùng có thể tìm bạn bằng username, gửi tin nhắn và tệp đính kèm, hoặc gọi thoại và video ngay trong trình duyệt.

## Tính năng

- **Tài khoản và bạn bè** · Đăng ký với họ, tên và username duy nhất, đăng nhập bằng email, chỉnh hồ sơ và ảnh đại diện. Gửi, chấp nhận hoặc từ chối lời mời kết bạn với cập nhật realtime.
- **Hội thoại** · Chat 1-1 và nhóm, quản lý thành viên, gửi văn bản, ảnh và tệp. Hỗ trợ trạng thái đang gõ, đã xem, số tin chưa đọc, phân trang lịch sử, thả cảm xúc, sửa và thu hồi tin nhắn.
- **Cuộc gọi** · Gọi thoại hoặc video 1-1 qua WebRTC. Cove báo khi người nhận đang ngoại tuyến và ghi cuộc gọi nhỡ nếu chuông reo 30 giây mà chưa được trả lời.
- **Giao diện** · Bố cục cho desktop và điện thoại, chế độ sáng/tối và skeleton khi khôi phục phiên hoặc tải dữ liệu chat.

## Kiến trúc

| Thành phần | Công nghệ và vai trò |
| --- | --- |
| Frontend | React, TypeScript, Vite, Tailwind CSS và Zustand |
| Backend | Node.js và Express phục vụ REST API. Socket.IO chuyển tin nhắn, sự kiện bạn bè, trạng thái online và tín hiệu cuộc gọi |
| Dữ liệu | MongoDB và Mongoose lưu tài khoản, bạn bè, hội thoại, tin nhắn và thông tin tệp |
| Trạng thái tạm thời | Redis đếm lượt thử đăng nhập và lưu trạng thái online có thời hạn |
| Tệp đính kèm | Backend nhận tệp qua Multer và lưu vào bucket Supabase Storage riêng tư. Giới hạn 25 MiB mỗi tệp |
| Xác thực | JWT access token cho API và Socket.IO. Refresh token dùng cookie `HttpOnly` để khôi phục phiên |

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

Cần Node.js 22.13 trở lên trong dòng 22 hoặc Node.js 24, npm và một MongoDB có thể truy cập từ máy. Có thể chạy riêng Redis bằng `docker compose up -d redis`. Dừng dịch vụ `app` của Compose trước nếu backend npm dùng cùng cổng 5000.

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

Build tạo thư mục `frontend/dist/`. Backend chạy bằng `npm start` từ thư mục `backend/`.

- Khi deploy từ GitHub, chọn nhánh `main`. Đặt `VITE_API_URL` và `VITE_SOCKET_URL` theo địa chỉ backend khi build frontend. Đặt `CLIENT_URL` của backend thành origin thực tế của frontend.
- Cấu hình MongoDB, Redis, Supabase và hai khóa JWT bằng biến môi trường của backend. Kiểm tra đăng nhập và khôi phục phiên sau khi tải lại trang trên URL production.
- Swagger bật mặc định ở dev. Ở production, đặt `SWAGGER_ENABLED=true` nếu muốn mở trang tài liệu cho bản demo.
- Dùng HTTPS cho bản deploy để trình duyệt có thể cấp quyền micro và camera. [MDN về quyền truy cập thiết bị](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)

### Cấu hình TURN cho cuộc gọi khác mạng

1. Trong Cloudflare Dashboard, mở **Realtime → TURN Server** và tạo TURN key. Thêm ID vào `TURN_KEY_ID` và secret của key vào `TURN_KEY_API_TOKEN` trong **Environment** của backend trên Render, rồi deploy lại backend. Khi chạy bằng npm ở local, đặt hai biến trong `backend/.env`. Khi chạy Compose, đặt chúng trong `compose.local.env`. [Tài liệu Cloudflare về TURN credentials](https://developers.cloudflare.com/realtime/turn/generate-credentials/)
2. Backend cấp thông tin TURN dùng trong một giờ cho từng người tham gia cuộc gọi qua Socket.IO. Giữ khóa Cloudflare ở backend. Mặc định WebRTC có thể dùng kết nối trực tiếp hoặc relay. Khi chưa cấu hình TURN hoặc dịch vụ tạm thời không phản hồi, Cove thử kết nối trực tiếp bằng STUN.
3. Để kiểm thử riêng đường relay, đặt `VITE_WEBRTC_RELAY_ONLY=true` cho bản build thử nghiệm và mở cùng bản đó trên cả hai thiết bị. Nếu dùng Vercel Preview, dùng URL preview ổn định được backend thử nghiệm cho phép trong `CLIENT_URL`. Thử gọi thoại hai chiều giữa máy tính dùng Wi‑Fi và điện thoại dùng 4G, sau đó thử gọi video. Bỏ biến này khỏi bản production để WebRTC tự chọn đường truyền.

### Đăng nhập với GitHub

| Môi trường | Homepage URL | Authorization callback URL |
| --- | --- | --- |
| Local với Vite | `http://localhost:5173` | `http://localhost:5000/api/auth/github/callback` |
| Production trên Vercel | `https://<domain-vercel>` | `https://<domain-vercel>/api/auth/github/callback` |

- Tạo GitHub OAuth App và đặt `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` trong `backend/.env` cho local hoặc **Environment** của backend trên Render. Ở production, đặt thêm `GITHUB_REDIRECT_URI` bằng callback production và `CLIENT_URL` bằng origin Vercel. Với local chạy cổng khác, đặt `GITHUB_REDIRECT_URI` bằng callback thực tế. [Tài liệu GitHub OAuth Apps](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app)
- Vercel dùng `frontend/vercel.json` để chuyển tiếp `/api/auth/*` tới backend Render. Để `VITE_AUTH_API_URL` trống trên Vercel, hoặc đặt `/api` nếu cần ghi đè cấu hình đang có. Người dùng giữ phiên từ lần deploy cũ có thể cần đăng nhập lại một lần.
- Người đăng ký bằng GitHub cần email chính đã xác minh và tự chọn username Cove. Nếu email đã có trong Cove, đăng nhập bằng mật khẩu rồi chọn **Hồ sơ → Liên kết GitHub**. Email chính của GitHub phải khớp với email Cove khi liên kết.

### Đăng nhập với Google

Tạo OAuth client loại **Web application** trong Google Auth Platform. Với luồng xử lý ở backend, chỉ cần đăng ký các callback bên dưới. [Hướng dẫn Google OAuth](https://developers.google.com/identity/protocols/oauth2/web-server)

| Môi trường | Allowed redirect URI |
| --- | --- |
| Local với Vite | `http://localhost:5000/api/auth/google/callback` |
| Production trên Vercel | `https://<domain-vercel>/api/auth/google/callback` |

- Đặt `GOOGLE_CLIENT_ID` và `GOOGLE_CLIENT_SECRET` trong `backend/.env` hoặc **Environment** trên Render. Ở production, đặt `GOOGLE_REDIRECT_URI` bằng callback HTTPS trên Vercel và `CLIENT_URL` bằng origin Vercel. Callback đi qua rewrite `/api/auth/*` đã có.
- Người đăng ký qua Google tự chọn username sau khi xác thực. Với tài khoản Cove đã có, đăng nhập bằng mật khẩu rồi vào **Hồ sơ → Liên kết tài khoản** để liên kết Google. Email đã xác minh trên Google phải khớp với email Cove.
