# MiniBank

Ứng dụng ngân hàng thu nhỏ cho đồ án SOA, Hướng 1: giao dịch phân tán và xử lý đồng thời. Yêu cầu nghiệp vụ nằm trong [SRS](docs/srs.md); API và schema nằm trong [thiết kế API](docs/design/api-design.md) và [thiết kế database](docs/design/database-design.md).

## Khởi chạy

Cần Docker Desktop chạy Linux containers và Docker Compose v2. Tại thư mục này:

```powershell
docker compose up -d --build
docker compose ps
```

Migration và seed chạy tự động. Dữ liệu PostgreSQL giữ trong volume `pgdata`.

| Địa chỉ | Mục đích |
|---|---|
| http://localhost:8080 | Ứng dụng web |
| http://localhost:3000/api/health | Health của API Gateway |
| http://localhost:15672 | RabbitMQ management, `minibank` / `minibank_pass` |

| Vai trò | Email | Mật khẩu | Số tài khoản seed |
|---|---|---|---|
| Nhân viên | staff@minibank.local | Staff@123 | — |
| Khách hàng An | an@minibank.local | Customer@123 | 1000000001 |
| Khách hàng Bình | binh@minibank.local | Customer@123 | 1000000002 |

```powershell
docker compose stop
docker compose start
docker compose logs -f transaction-service
```

`stop` giữ dữ liệu. Không dùng `docker compose down -v` nếu cần giữ lịch sử và số dư.

### Tiếp tục yêu cầu sau mất kết nối

Trước khi gửi chuyển tiền, thanh toán hóa đơn hoặc nạp/rút tại quầy, frontend lưu nội dung đã xác nhận và khóa chống trùng trong bộ nhớ phiên của tab, tách theo người đăng nhập. Nếu mất mạng hoặc tải lại trang khi chưa nhận được kết quả, phần **Yêu cầu chưa rõ kết quả** cho phép tiếp tục bằng đúng nội dung và khóa cũ. Thao tác này có thể thực hiện yêu cầu nếu máy chủ chưa nhận lần đầu; nếu đã ghi nhận, máy chủ trả lại kết quả cũ. Ứng dụng không tự gửi lại khi mở trang.

Trong tab đó, yêu cầu mới bị chặn cho tới khi yêu cầu cũ có kết quả. Không tạo lại giao dịch ở tab khác khi chưa rõ kết quả. Bản lưu phục vụ tải lại trang/điều hướng trong cùng tab; không bảo đảm giữ được sau khi đóng tab hoặc xóa dữ liệu trình duyệt. Không lưu token trong bản ghi phục hồi. Giao dịch đã có mã nhưng còn xử lý được theo dõi mỗi 2 giây khi trang đang mở, không dừng sau 120 giây.

### Theo dõi giao dịch và người nhận

Lịch sử giao dịch cho phép lọc theo loại và trạng thái; bộ lọc được giữ trên URL và đổi bộ lọc sẽ quay về trang đầu. Danh sách tiếp tục làm mới khi có giao dịch chưa hoàn tất. Trang kết quả và chi tiết giao dịch cũng tự kiểm tra trạng thái mỗi 2 giây khi đang mở, có nút kiểm tra lại và tiếp tục cập nhật sau khi kết nối mạng trở lại. Không tạo lại giao dịch trong lúc trạng thái còn đang xử lý.

Sau một lần chuyển tiền thành công, có thể lưu tài khoản nhận vào danh bạ ngay từ trang kết quả. Nếu người nhận đã có trong danh bạ, giao diện báo đã lưu thay vì đề nghị tạo trùng; danh bạ được quản lý tại mục **Người nhận**.

## Kiến trúc

React chỉ gọi API Gateway. Gateway xác thực JWT, xóa header danh tính từ client, gắn lại danh tính đã kiểm tra và định tuyến REST tới năm service. Dashboard ghép dữ liệu song song và vẫn dùng được khi phần báo cáo không khả dụng.

| Service | Dữ liệu sở hữu | Nghiệp vụ |
|---|---|---|
| Identity | identity_db | Người dùng, mật khẩu bcrypt, vai trò, phiên và refresh token |
| Account | account_db | Tài khoản, số dư khả dụng, hold, sao kê, nạp/rút và người nhận |
| Transaction | transaction_db | Chuyển tiền, Saga hóa đơn, lịch sử trạng thái và job phục hồi |
| Payment | payment_db | Biller, hóa đơn, kết quả nhà cung cấp giả lập và hóa đơn đã lưu |
| Report | report_db | Read model từ RabbitMQ, tổng hợp ngày và báo cáo CSV/PDF |

Một PostgreSQL container chứa năm database với user riêng. Các service không đọc chéo database. Giao tiếp nghiệp vụ dùng REST; Account và Transaction phát sự kiện lên exchange `minibank.events`, Report nhận từ queue `report.events`, chỉ ack sau commit và bỏ qua sự kiện trùng. Không có thư viện mã dùng chung giữa các service.

Chuyển tiền nội bộ cập nhật hai tài khoản bằng một transaction PostgreSQL, khóa hàng theo thứ tự cố định. Thanh toán hóa đơn đi qua Saga: giữ tiền → Payment xác nhận → capture; Payment từ chối thì release. Trường hợp timeout chưa chắc chắn giữ trạng thái, để RecoveryJob quét mỗi 30 giây các giao dịch đứng yên hơn 60 giây và gọi resolve trước khi quyết định.

## Demo thanh toán

Mở **Thanh toán hóa đơn**, chọn đơn vị và nhập mã khách hàng:

| Biller | Mã khách hàng | Hóa đơn | Kết quả |
|---|---|---|---|
| EVN | PE0100123 | EVN2611001, 450.000đ | Thành công |
| EVN | FAIL001 | EVN2611901, 300.000đ | Từ chối, tiền giữ được trả lại |
| EVN | SLOW001 | EVN2611902, 250.000đ | Provider chờ 10 giây; UI theo dõi tới kết quả cuối |
| WATER | NC0200456 | WAT2611001, 120.000đ | Thành công |
| VNPT | VN0300789 | VNP2611001, 220.000đ | Thành công |

Hóa đơn thanh toán thành công chỉ trả một lần. Các script kiểm thử tạo hóa đơn riêng, không dùng hết hóa đơn seed.

## Kiểm chứng

Các script sau cần Python 3, chỉ dùng thư viện chuẩn. Chạy từ thư mục gốc sau khi Compose healthy:

```powershell
python scripts/verify.py
python scripts/verify.py --faults
python scripts/verify.py --performance
python scripts/verify_identity.py
python scripts/reconcile.py
```

`verify.py` tạo người dùng, tài khoản và hóa đơn kiểm thử riêng; giữ các bản ghi tài chính làm lịch sử. Nó kiểm tra 20 lệnh chuyển đồng thời, gửi lặp cùng khóa, quyền sở hữu, chống giả header, Saga thành công/thất bại/timeout, hóa đơn đã lưu, báo cáo và đối chiếu số dư. `--faults` tạm dừng service để kiểm tra hàng đợi và phục hồi; luôn khởi động lại trong `finally`. Chạy riêng, tránh dùng ứng dụng hoặc rebuild trong lúc kiểm thử chịu lỗi. `--performance` tạo thêm 1.000 chuyển khoản thật để đo p95 và thời gian PDF.

`reconcile.py` chỉ đọc: kiểm tra bảo toàn tiền, bất biến balance/available/hold và đối chiếu Report với Account, Transaction, Payment sau khi queue rỗng. Có thể phát lại sự kiện nguồn để sửa read model sau một lần broker lỗi:

```powershell
python scripts/replay_events.py
python scripts/reconcile.py
```

Phát lại không thay đổi số dư hay giao dịch nguồn. Report có khóa chống trùng theo event ID và mã nghiệp vụ nên chạy lại được.

`verify_identity.py` kiểm tra đăng ký, bcrypt, refresh token dùng một lần, đăng xuất, sửa hồ sơ, đổi mật khẩu/thu hồi phiên và nhân viên vô hiệu hóa/kích hoạt khách hàng trên một người dùng kiểm thử mới.

Kiểm thử riêng từng service:

```powershell
cd source/backend/report
npm ci
npm test
```

Payment và Account có `npm run test:integration`, yêu cầu database thử nghiệm riêng có tên bắt đầu `payment_test_` hoặc `account_test_` tương ứng; xem phần đầu file `test/integration.cjs` của service. Không trỏ các bộ kiểm thử đó vào database dùng để demo.

Kiểm tra giao diện cần Python Playwright và trình duyệt Edge/Chrome đã cài. Chạy `pip install playwright`, đặt `BANK_BROWSER` trỏ tới executable nếu không dùng Edge ở vị trí mặc định trên Windows. Bộ kiểm tra cần một khách hàng có giao dịch hoàn tất để chụp chi tiết và biên lai: chạy `verify.py` trước, lấy mã ở dòng `Fixture run`, rồi đặt biến môi trường tương ứng:

```powershell
$env:BANK_FIXTURE_EMAIL = 'verify-<Fixture run>-0@example.test'
$env:BANK_FIXTURE_PASSWORD = 'Acceptance@123'
python scripts/browser_check.py
```

Bộ kiểm tra đăng nhập, điều hướng, form, hộp xác nhận có hủy, file tải xuống và bố cục 1440/1280/390/320px; chặn mọi request ghi nghiệp vụ trong browser và giữ nguyên dữ liệu tài chính. Ảnh kiểm chứng và hash của asset/ảnh nằm tại `.impeccable/review/`. Có thể đặt `BANK_EXPECTED_ASSET` và `BANK_EXPECTED_CSS` theo tên file build để buộc kiểm tra đúng bản triển khai; nếu không đặt, script ghi nhận asset hiện tại và kiểm tra nó không đổi trong suốt lượt chạy.

## Phát triển và thiết kế

Mỗi package có `npm ci`, `npm run typecheck`, `npm run build`; backend có `npm run dev`. Node 22 trở lên. Sao chép `.env.example` của package cần chạy, điều chỉnh địa chỉ PostgreSQL/RabbitMQ khi chạy ngoài mạng Docker.

Frontend có `npm test` (Vitest): kiểm tra polling đến trạng thái cuối, bộ lọc trạng thái, lưu và phát hiện người nhận đã có trong danh bạ, phục hồi yêu cầu sau lỗi mạng/tải lại trang, cách ly người dùng và gửi lặp cùng khóa.

UI dùng quy trình Impeccable. Bối cảnh sản phẩm ở [PRODUCT.md](PRODUCT.md), hướng thiết kế ở `.impeccable/surfaces/source-frontend.md`. Plugin được khai báo trong `.claude/settings.json`; trên máy khác cài bằng:

```powershell
claude plugin marketplace add pbakaus/impeccable
claude plugin install impeccable@impeccable --scope project
```

Khi làm việc bằng Codex hoặc môi trường chưa có hook, chạy detector thủ công từ launcher của skill sau đợt sửa UI, đồng thời kiểm tra bản render desktop/mobile. Không coi detector là thay thế kiểm tra bằng trình duyệt.

## Giới hạn phạm vi

Đây là hệ thống local cho đồ án; provider thanh toán là giả lập, không kết nối ngân hàng thật. Access token cũ có thể còn hiệu lực tối đa 15 phút sau khi khóa người dùng. Service nội bộ tin danh tính Gateway trong mạng Docker. Sự kiện phát sau commit, chưa có transactional outbox: broker lỗi đúng thời điểm có thể làm thiếu báo cáo; script replay/đối chiếu hỗ trợ sửa dữ liệu đọc. Xem các quyết định và giới hạn trong [kiến trúc](docs/architecture.md).
