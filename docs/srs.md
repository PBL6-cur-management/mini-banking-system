# Đặc tả yêu cầu phần mềm (SRS) - MiniBank: Hệ thống ngân hàng và thanh toán phân tán

## 1. Giới thiệu

### 1.1. Mục đích

- Mô tả đầy đủ yêu cầu chức năng và phi chức năng của MiniBank, hệ thống ngân hàng số thu nhỏ xây dựng theo kiến trúc microservice.
- Là đầu vào cho tài liệu kiến trúc (`architecture.md`), thiết kế chi tiết, kiểm thử và demo.
- Đề tài thuộc Hướng 1 của đề bài: Hệ thống giao dịch phân tán và xử lý đồng thời. Tài nguyên bị tranh chấp là số dư tài khoản; tính nhất quán khi thanh toán được đảm bảo bằng Saga.

### 1.2. Phạm vi

Trong phạm vi:

- Đăng ký, đăng nhập, quản lý phiên bằng JWT, hồ sơ và đổi mật khẩu; hai vai trò khách hàng và nhân viên.
- Mở, xem, đóng tài khoản thanh toán; sao kê; người nhận đã lưu.
- Nhân viên nạp tiền, rút tiền tại quầy, khóa tài khoản, tra cứu khách hàng và giao dịch.
- Chuyển tiền giữa hai tài khoản trong MiniBank.
- Tra cứu và thanh toán hóa đơn (điện, nước, internet) qua nhà cung cấp thanh toán giả lập; hóa đơn đã lưu.
- Báo cáo: báo cáo thu chi tháng và xuất báo cáo giao dịch cho khách hàng; báo cáo hoạt động ngày và báo cáo thu hộ theo biller cho nhân viên.
- Một API Gateway duy nhất, một frontend web duy nhất, toàn bộ chạy bằng một file Docker Compose trên máy cá nhân.

Ngoài phạm vi:

- Chuyển khoản liên ngân hàng, thẻ, tiết kiệm, vay, đa tiền tệ.
- eKYC, OTP, xác thực hai lớp.
- Thông báo dưới mọi hình thức: trong ứng dụng, email, SMS, push.
- Hạn mức theo ngày, phí giao dịch, sổ cái kế toán (general ledger), đối soát với ngân hàng khác.
- Triển khai cloud, Kubernetes, nhiều bản sao của một service.

### 1.3. Thuật ngữ

| Thuật ngữ | Nghĩa trong tài liệu này |
|---|---|
| Người dùng | Danh tính đăng nhập (email, mật khẩu, vai trò). Do Identity Service quản lý |
| Tài khoản | Tài khoản thanh toán ngân hàng có số tài khoản và số dư. Do Account Service quản lý. Không dùng từ "tài khoản" để chỉ người dùng |
| Số dư (`balance`) | Tổng tiền thực có trong tài khoản |
| Số dư khả dụng (`availableBalance`) | Số dư trừ tổng các hold đang `ACTIVE`. Mọi lệnh trừ tiền kiểm tra con số này |
| Hold | Một lượng tiền bị tạm khóa cho một giao dịch đang xử lý. Kết thúc bằng capture (trừ thật) hoặc release (trả lại) |
| Giao dịch | Một yêu cầu di chuyển tiền do khách hàng tạo: chuyển tiền nội bộ hoặc thanh toán hóa đơn. Do Transaction Service quản lý |
| Phiếu quầy (`cash_operation`) | Một lần nạp hoặc rút tiền mặt do nhân viên thực hiện tại quầy. Do Account Service quản lý, không đi qua Transaction Service |
| Saga | Chuỗi giao dịch cục bộ trên nhiều service; nếu một bước thất bại thì chạy các bước compensation cho những bước đã xong |
| Compensation | Bước đảo ngược tác dụng của một bước Saga đã thành công, ví dụ release hold |
| Idempotency-Key | Khóa do client sinh cho mỗi lần bấm gửi. Gửi lại cùng khóa không tạo thao tác mới |
| Biller | Đơn vị thu tiền hóa đơn (điện lực, cấp nước, nhà mạng) |
| Mã khách hàng (`customerCode`) | Mã định danh người dùng dịch vụ tại biller, in trên hóa đơn, ví dụ `PE0100123` |
| Nhà cung cấp thanh toán | Hệ thống bên ngoài chuyển tiền cho biller. Được giả lập bên trong Payment Service |
| Read model | Bản sao dữ liệu chỉ để đọc, do Report Service tự dựng từ sự kiện. Có thể trễ vài giây so với dữ liệu gốc |
| Sao kê và báo cáo giao dịch | Sao kê lấy từ các entry của Account Service, có số dư sau từng dòng. Báo cáo giao dịch lấy từ read model của Report Service, không có cột số dư |

### 1.4. Tài liệu tham chiếu

- Đề bài môn học: `detai.pdf` (Các hướng thực hiện đề tài, Hướng 1 và cơ chế đánh giá).
- Tài liệu kiến trúc: `architecture.md` (arc42 rút gọn, sơ đồ C4 và sequence).

## 2. Mô tả tổng quan

### 2.1. Bối cảnh sản phẩm

MiniBank là hệ thống độc lập. Người dùng truy cập qua một ứng dụng web; ứng dụng web chỉ gọi API Gateway; API Gateway định tuyến tới năm microservice. Hệ thống ngoài duy nhất là nhà cung cấp thanh toán hóa đơn, được giả lập. Sơ đồ bối cảnh và sơ đồ container nằm ở `architecture.md` mục 3 và 5.

### 2.2. Tác nhân

| Tác nhân | Mô tả |
|---|---|
| Khách hàng (`CUSTOMER`) | Tự đăng ký, quản lý hồ sơ, mở và đóng tài khoản, chuyển tiền, thanh toán hóa đơn, xem báo cáo thu chi của mình |
| Nhân viên (`STAFF`) | Tài khoản tạo sẵn bằng dữ liệu seed. Nạp, rút tiền tại quầy, khóa tài khoản, vô hiệu hóa người dùng, tra cứu khách hàng và giao dịch, xem báo cáo toàn hệ thống |
| Nhà cung cấp thanh toán | Hệ thống ngoài (giả lập) xác nhận hoặc từ chối lệnh thanh toán hóa đơn |
| Scheduler | Tác vụ chạy định kỳ: `RecoveryJob` trong Transaction Service xử lý tiếp giao dịch bị treo; `SummaryJob` trong Report Service tổng hợp số liệu ngày |

### 2.3. Năm chức năng và service phụ trách

Mỗi chức năng lớn do đúng một microservice sở hữu. Service nào cũng có database riêng.

| # | Chức năng | Service | Ứng với yêu cầu tối thiểu của Hướng 1 |
|---|---|---|---|
| 1 | Người dùng, phiên đăng nhập, hồ sơ | Identity Service | Identity/Auth Service |
| 2 | Tài khoản, số dư, nghiệp vụ quầy, người nhận đã lưu | Account Service | Inventory/Catalog Service (số dư là tài nguyên giới hạn bị tranh chấp) |
| 3 | Giao dịch: chuyển tiền và điều phối thanh toán | Transaction Service | Order/Booking Service (khởi tạo giao dịch, giữ tiền tạm thời) |
| 4 | Hóa đơn và thanh toán ra ngoài | Payment Service | Payment Service |
| 5 | Báo cáo và xuất dữ liệu | Report Service | Bổ sung, dựng read model từ sự kiện qua RabbitMQ |

### 2.4. Ràng buộc

- Bắt buộc theo đề bài: một API Gateway đứng trước toàn bộ hệ thống; tối thiểu 4 core microservice (MiniBank có 5); khởi chạy toàn bộ bằng một file Docker Compose.
- Công nghệ: backend NestJS và TypeScript, frontend React và TypeScript, PostgreSQL, RabbitMQ.
- Toàn bộ chạy được trên một máy cá nhân 8 GB RAM, không cần dịch vụ cloud.
- Một loại tiền duy nhất là VND. Số tiền lưu dạng số nguyên (VND không có đơn vị lẻ).
- Ngày trong báo cáo tính theo giờ Việt Nam (UTC+7).

### 2.5. Giả định và phụ thuộc

- Nhà cung cấp thanh toán là một module giả lập trong Payment Service. Kết quả của nó được điều khiển bằng mã khách hàng của hóa đơn để demo được cả trường hợp thành công và thất bại.
- Dữ liệu biller, hóa đơn, nhân viên và hai khách hàng mẫu có sẵn số dư được nạp bằng script seed.
- Các service nội bộ không mở cổng ra ngoài mạng Docker. Chúng tin header danh tính do API Gateway gắn vào.
- Một container PostgreSQL chứa năm database riêng, mỗi service chỉ có thông tin kết nối tới database của mình.

## 3. Use case

### 3.1. Sơ đồ use case

Khách hàng:

```mermaid
flowchart LR
    kh(["Khách hàng"])
    ncc(["Nhà cung cấp thanh toán"])

    subgraph mb["MiniBank"]
        subgraph sid["Identity"]
            uc01("UC-01 Đăng ký")
            uc02("UC-02 Đăng nhập, đăng xuất, làm mới phiên")
            uc03("UC-03 Xem, cập nhật hồ sơ")
            uc04("UC-04 Đổi mật khẩu")
        end
        subgraph sac["Account"]
            uc07("UC-07 Xem tổng quan")
            uc08("UC-08 Mở tài khoản")
            uc09("UC-09 Xem chi tiết tài khoản, sao kê")
            uc10("UC-10 Đóng tài khoản")
            uc11("UC-11 Quản lý người nhận đã lưu")
        end
        subgraph stx["Transaction và Payment"]
            uc16("UC-16 Chuyển tiền nội bộ")
            uc17("UC-17 Tra cứu hóa đơn")
            uc18("UC-18 Quản lý hóa đơn đã lưu")
            uc19("UC-19 Thanh toán hóa đơn")
            uc20("UC-20 Xem lịch sử, chi tiết, biên lai giao dịch")
        end
        subgraph srp["Report"]
            uc23("UC-23 Xem báo cáo thu chi theo tháng")
            uc24("UC-24 Xuất báo cáo giao dịch CSV, PDF")
        end
    end

    kh --- uc01 & uc02 & uc03 & uc04
    kh --- uc07 & uc08 & uc09 & uc10 & uc11
    kh --- uc16 & uc17 & uc18 & uc19 & uc20
    kh --- uc23 & uc24
    uc19 --- ncc
```

Nhân viên và Scheduler:

```mermaid
flowchart LR
    nv(["Nhân viên"])
    sch(["Scheduler"])

    subgraph mb["MiniBank"]
        subgraph sid["Identity"]
            uc02("UC-02 Đăng nhập, đăng xuất, làm mới phiên")
            uc04("UC-04 Đổi mật khẩu")
            uc05("UC-05 Tìm kiếm khách hàng")
            uc06("UC-06 Vô hiệu hóa, kích hoạt lại người dùng")
        end
        subgraph sac["Account"]
            uc12("UC-12 Nạp tiền tại quầy")
            uc13("UC-13 Rút tiền tại quầy")
            uc14("UC-14 Khóa, mở khóa tài khoản")
            uc15("UC-15 Tra cứu tài khoản khách hàng")
        end
        subgraph stx["Transaction"]
            uc21("UC-21 Tra cứu giao dịch toàn hệ thống")
            uc22("UC-22 Xử lý giao dịch bị treo")
        end
        subgraph srp["Report"]
            uc25("UC-25 Xem báo cáo hoạt động ngày")
            uc26("UC-26 Xem báo cáo thu hộ theo biller")
            uc27("UC-27 Tổng hợp số liệu ngày")
        end
    end

    nv --- uc02 & uc04 & uc05 & uc06
    nv --- uc12 & uc13 & uc14 & uc15
    nv --- uc21 & uc25 & uc26
    sch --- uc22 & uc27
```

### 3.2. Danh sách use case

| Mã | Use case | Tác nhân | Service chính | Yêu cầu |
|---|---|---|---|---|
| UC-01 | Đăng ký | Khách hàng | Identity | FR-ID-01 |
| UC-02 | Đăng nhập, đăng xuất, làm mới phiên | Khách hàng, Nhân viên | Identity | FR-ID-02 đến 04 |
| UC-03 | Xem, cập nhật hồ sơ | Khách hàng | Identity | FR-ID-05, 08 |
| UC-04 | Đổi mật khẩu | Khách hàng, Nhân viên | Identity | FR-ID-09 |
| UC-05 | Tìm kiếm khách hàng | Nhân viên | Identity | FR-ID-10 |
| UC-06 | Vô hiệu hóa, kích hoạt lại người dùng | Nhân viên | Identity | FR-ID-06 |
| UC-07 | Xem tổng quan: danh sách tài khoản, 5 giao dịch gần nhất, thu chi tháng này | Khách hàng | API Gateway (ghép dữ liệu từ Account, Transaction, Report) | FR-GW-07 |
| UC-08 | Mở tài khoản | Khách hàng | Account | FR-ACC-01 |
| UC-09 | Xem chi tiết tài khoản và sao kê | Khách hàng | Account | FR-ACC-02, 03 |
| UC-10 | Đóng tài khoản | Khách hàng | Account | FR-ACC-13 |
| UC-11 | Quản lý người nhận đã lưu | Khách hàng | Account | FR-ACC-14 |
| UC-12 | Nạp tiền tại quầy | Nhân viên | Account | FR-ACC-05, 15 |
| UC-13 | Rút tiền tại quầy | Nhân viên | Account | FR-ACC-15, 16 |
| UC-14 | Khóa, mở khóa tài khoản | Nhân viên | Account | FR-ACC-06 |
| UC-15 | Tra cứu tài khoản khách hàng | Nhân viên | Account | FR-ACC-17 |
| UC-16 | Chuyển tiền nội bộ | Khách hàng | Transaction, Account | FR-TXN-01, mục 5.1 |
| UC-17 | Tra cứu hóa đơn theo mã khách hàng | Khách hàng | Payment | FR-PAY-02 |
| UC-18 | Quản lý hóa đơn đã lưu | Khách hàng | Payment | FR-PAY-08 |
| UC-19 | Thanh toán hóa đơn | Khách hàng, Nhà cung cấp thanh toán | Transaction, Account, Payment | FR-TXN-02, 06, mục 5.2 |
| UC-20 | Xem lịch sử, chi tiết và biên lai giao dịch | Khách hàng | Transaction | FR-TXN-07 |
| UC-21 | Tra cứu giao dịch toàn hệ thống | Nhân viên | Transaction | FR-TXN-12 |
| UC-22 | Xử lý giao dịch bị treo | Scheduler | Transaction | FR-TXN-09 |
| UC-23 | Xem báo cáo thu chi theo tháng | Khách hàng | Report | FR-RPT-03 |
| UC-24 | Xuất báo cáo giao dịch ra CSV hoặc PDF | Khách hàng | Report | FR-RPT-04 |
| UC-25 | Xem báo cáo hoạt động ngày | Nhân viên | Report | FR-RPT-05, 07 |
| UC-26 | Xem báo cáo thu hộ theo biller | Nhân viên | Report | FR-RPT-06, 07 |
| UC-27 | Tổng hợp số liệu ngày | Scheduler | Report | FR-RPT-08 |

### 3.3. Đặc tả một số use case

UC-16 và UC-19 được đặc tả ở mục 5.1 và 5.2. Các use case dưới đây có quy tắc nghiệp vụ không hiển nhiên.

#### UC-04 Đổi mật khẩu

- Tác nhân: Khách hàng hoặc Nhân viên đã đăng nhập.
- Luồng chính:
  1. Người dùng nhập mật khẩu hiện tại và mật khẩu mới hai lần.
  2. Identity Service kiểm tra mật khẩu hiện tại, mật khẩu mới tối thiểu 8 ký tự và khác mật khẩu hiện tại.
  3. Identity Service lưu mật khẩu mới, thu hồi mọi refresh token của người dùng, cấp cặp token mới cho phiên hiện tại.
- Ngoại lệ: mật khẩu hiện tại sai trả 422 `INVALID_PASSWORD`; sai 5 lần liên tiếp trong 15 phút thì khóa chức năng đổi mật khẩu 15 phút (429 `RATE_LIMITED`).
- Hậu điều kiện: các thiết bị khác bị đăng xuất khi access token của chúng hết hạn, tối đa 15 phút.

#### UC-10 Đóng tài khoản

- Tác nhân: Khách hàng là chủ tài khoản.
- Tiền điều kiện: tài khoản đang `ACTIVE`.
- Luồng chính:
  1. Khách hàng chọn đóng tài khoản. Frontend hiển thị số dư và yêu cầu xác nhận.
  2. Account Service đổi trạng thái sang `CLOSED` chỉ khi `balance` bằng 0 và không có hold `ACTIVE`, trong cùng một câu lệnh cập nhật có điều kiện.
- Ngoại lệ: còn tiền hoặc còn hold trả 422 `ACCOUNT_NOT_EMPTY`, frontend gợi ý chuyển hết tiền sang tài khoản khác trước; tài khoản đang `FROZEN` trả 422 `ACCOUNT_FROZEN`.
- Hậu điều kiện: tài khoản `CLOSED` không nhận và không bị trừ tiền, không mở lại được, không tính vào giới hạn 3 tài khoản; sao kê vẫn xem được. Người nhận đã lưu trỏ tới tài khoản này hiển thị là đã đóng.

#### UC-11 Quản lý người nhận đã lưu

- Tác nhân: Khách hàng.
- Luồng chính:
  1. Khách hàng nhập số tài khoản và tên gợi nhớ, hoặc chọn "lưu người nhận" sau một lệnh chuyển tiền thành công.
  2. Account Service tra cứu tài khoản, lưu số tài khoản, tên chủ tài khoản đã che và tên gợi nhớ.
  3. Màn hình chuyển tiền liệt kê người nhận đã lưu; chọn một người nhận thì điền sẵn số tài khoản.
- Ngoại lệ: số tài khoản không tồn tại trả 404 `ACCOUNT_NOT_FOUND`; đã lưu số tài khoản này trả 409 `ALREADY_EXISTS`; quá 20 người nhận trả 422 `LIMIT_EXCEEDED`.

#### UC-13 Rút tiền tại quầy

- Tác nhân: Nhân viên.
- Luồng chính:
  1. Nhân viên nhập số tài khoản; hệ thống hiển thị tên chủ tài khoản đầy đủ, trạng thái, số dư khả dụng.
  2. Nhân viên nhập số tiền và xác nhận. Frontend gửi kèm `Idempotency-Key`.
  3. Account Service trừ `balance` và `availableBalance` bằng một câu lệnh cập nhật có điều kiện, tạo phiếu quầy và entry `WITHDRAWAL`, phát sự kiện `account.withdrawn`.
- Ngoại lệ: số dư khả dụng không đủ (kể cả do hold của giao dịch đang chạy) trả 422 `INSUFFICIENT_FUNDS`; tài khoản `FROZEN` hoặc `CLOSED` trả 422 tương ứng.
- Hậu điều kiện: phiếu quầy ghi id nhân viên thực hiện. Gửi lại cùng `Idempotency-Key` trả phiếu đã có, không trừ tiền lần hai.

#### UC-23 Xem báo cáo thu chi theo tháng

- Tác nhân: Khách hàng.
- Luồng chính:
  1. Khách hàng chọn tháng, có thể lọc theo một tài khoản của mình.
  2. Report Service tính từ read model: tổng tiền vào (nhận chuyển khoản, nạp tại quầy), tổng tiền ra (chuyển đi, thanh toán hóa đơn chia theo biller, rút tại quầy), số giao dịch thất bại, biểu đồ thu chi theo ngày, chênh lệch so với tháng trước.
  3. Kết quả kèm `dataAsOf`, thời điểm của sự kiện mới nhất đã xử lý.
- Quy tắc: chỉ tính giao dịch `COMPLETED`; chuyển tiền giữa hai tài khoản của cùng khách hàng không tính vào tổng vào và tổng ra khi không lọc theo tài khoản.
- Ngoại lệ: Report Service không chạy thì trang báo cáo hiện lỗi `SERVICE_UNAVAILABLE`, các trang khác vẫn dùng được.

#### UC-25 Xem báo cáo hoạt động ngày

- Tác nhân: Nhân viên.
- Luồng chính:
  1. Nhân viên chọn ngày (mặc định hôm nay).
  2. Report Service trả số lượng và tổng tiền theo loại (`TRANSFER`, `BILL_PAYMENT`, `DEPOSIT`, `WITHDRAWAL`) và trạng thái, tỷ lệ thất bại, phân bố lý do thất bại, biểu đồ 7 ngày gần nhất.
  3. Nhân viên có thể tải báo cáo ra CSV.
- Quy tắc: ngày đã kết thúc và đã được tổng hợp thì đọc từ bảng tổng hợp; hôm nay, hoặc ngày chưa được tổng hợp, thì tính trực tiếp từ read model.

#### UC-27 Tổng hợp số liệu ngày

- Tác nhân: Scheduler (`SummaryJob` trong Report Service), chạy mỗi 15 phút.
- Luồng chính:
  1. Tìm các ngày đã kết thúc đang ở trạng thái `STALE`.
  2. Với mỗi ngày, đánh dấu `FRESH`, tính lại toàn bộ số liệu từ read model và ghi đè bản tổng hợp của ngày đó, trong cùng một transaction.
- Quy tắc: mỗi sự kiện ghi nhận được đánh dấu ngày của nó (theo `occurredAt`) là `STALE`. Ngày chưa từng tổng hợp và ngày nhận sự kiện đến muộn (ví dụ Report Service sập qua nửa đêm) vì vậy được xử lý giống nhau. Chạy lại job cho cùng một ngày cho cùng kết quả.

## 4. Yêu cầu chức năng

### 4.1. API Gateway

| Mã | Yêu cầu |
|---|---|
| FR-GW-01 | Là điểm vào duy nhất cho frontend. Định tuyến theo tiền tố đường dẫn: `/api/auth`, `/api/users` tới Identity; `/api/accounts`, `/api/beneficiaries` tới Account; `/api/transactions` tới Transaction; `/api/billers`, `/api/bills`, `/api/saved-bills` tới Payment; `/api/reports` tới Report |
| FR-GW-02 | Kiểm tra JWT access token trên mọi route trừ `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/refresh`. Token thiếu hoặc sai trả 401 `UNAUTHORIZED`; token hết hạn trả 401 `SESSION_EXPIRED` |
| FR-GW-03 | Xóa mọi header `X-User-Id`, `X-User-Role`, `X-User-Name` do client gửi lên, sau đó gắn lại từ nội dung token đã kiểm tra. `X-User-Name` là họ tên, mã hóa percent-encoding |
| FR-GW-04 | Chặn mọi đường dẫn chứa `/internal/` với 404 |
| FR-GW-05 | Nhận hoặc sinh `X-Request-Id` cho mỗi request và chuyển tiếp xuống service |
| FR-GW-06 | Giới hạn `POST /api/auth/login` ở 5 lần mỗi phút cho mỗi IP; vượt quá trả 429 `RATE_LIMITED` |
| FR-GW-07 | Cung cấp `GET /api/dashboard`: gọi song song Account, Transaction, Report và ghép kết quả. Account lỗi thì trả 503; Transaction hoặc Report lỗi thì phần đó là `null` thay vì báo lỗi cả trang |
| FR-GW-08 | Service phía sau không phản hồi hoặc từ chối kết nối thì trả 503 `SERVICE_UNAVAILABLE` theo định dạng lỗi chung |
| FR-GW-09 | Chuyển tiếp nguyên vẹn phản hồi dạng tệp (CSV, PDF) kèm header `Content-Type` và `Content-Disposition` |

### 4.2. Identity Service

| Mã | Yêu cầu |
|---|---|
| FR-ID-01 | Đăng ký khách hàng: email duy nhất (trùng trả 409 `ALREADY_EXISTS`), mật khẩu tối thiểu 8 ký tự, họ tên, số điện thoại. Mật khẩu băm bằng bcrypt. Vai trò mặc định `CUSTOMER` |
| FR-ID-02 | Đăng nhập trả access token (hạn 15 phút) và refresh token (hạn 7 ngày). Access token chứa `sub` (id người dùng), `role`, `name` |
| FR-ID-03 | Làm mới phiên: refresh token hợp lệ đổi được một cặp token mới, refresh token cũ bị thu hồi. Refresh token đã thu hồi hoặc hết hạn trả 401 `SESSION_EXPIRED` |
| FR-ID-04 | Đăng xuất thu hồi refresh token hiện tại |
| FR-ID-05 | `GET /api/auth/me` trả thông tin người dùng hiện tại |
| FR-ID-06 | Nhân viên vô hiệu hóa hoặc kích hoạt lại người dùng. Người dùng bị vô hiệu hóa không đăng nhập và không làm mới phiên được (403 `USER_DISABLED`). Access token đã cấp vẫn dùng được tới khi hết hạn, tối đa 15 phút |
| FR-ID-07 | Tài khoản nhân viên chỉ có từ dữ liệu seed, không đăng ký được qua API |
| FR-ID-08 | Khách hàng cập nhật số điện thoại. Họ tên và email không đổi được, vì Account Service lưu bản sao họ tên (mục 6) |
| FR-ID-09 | Đổi mật khẩu theo UC-04: kiểm tra mật khẩu hiện tại, thu hồi mọi refresh token của người dùng, cấp cặp token mới |
| FR-ID-10 | Nhân viên tìm khách hàng theo email, số điện thoại hoặc một phần họ tên; kết quả phân trang gồm id, họ tên, email, số điện thoại, trạng thái |

### 4.3. Account Service

| Mã | Yêu cầu |
|---|---|
| FR-ACC-01 | Khách hàng mở tài khoản: hệ thống sinh số tài khoản 10 chữ số duy nhất, số dư 0, trạng thái `ACTIVE`. Tối đa 3 tài khoản chưa đóng mỗi khách hàng; vượt quá trả 422 `ACCOUNT_LIMIT_REACHED` |
| FR-ACC-02 | Khách hàng xem danh sách tài khoản của mình và chi tiết một tài khoản: số tài khoản, trạng thái, `balance`, `availableBalance`, các hold đang `ACTIVE` kèm mã giao dịch |
| FR-ACC-03 | Khách hàng xem sao kê một tài khoản của mình: các entry mới nhất trước, phân trang, lọc theo khoảng ngày. Mỗi entry có loại (`DEBIT`, `CREDIT`, `DEPOSIT`, `WITHDRAWAL`), số tiền, số dư sau entry, mã tham chiếu (mã giao dịch hoặc mã phiếu quầy), thời điểm |
| FR-ACC-04 | Tra cứu người nhận theo số tài khoản: trả tên chủ tài khoản đã che một phần (ví dụ `NGUYEN V*** A`) để khách hàng xác nhận trước khi chuyển |
| FR-ACC-05 | Nhân viên nạp tiền vào một tài khoản theo số tài khoản, số tiền lớn hơn 0. Tạo phiếu quầy, entry `DEPOSIT` và phát sự kiện `account.deposited` |
| FR-ACC-06 | Nhân viên khóa (`FROZEN`) hoặc mở khóa tài khoản. Tài khoản bị khóa không bị trừ tiền và không nhận tiền |
| FR-ACC-07 | Nội bộ, tạo hold: nhận `transactionId`, `accountId`, `ownerId`, `amount`. Từ chối nếu tài khoản không thuộc `ownerId`, không `ACTIVE`, hoặc `availableBalance` nhỏ hơn `amount`. Thành công thì `availableBalance` giảm `amount` |
| FR-ACC-08 | Nội bộ, release hold theo `transactionId`: `availableBalance` tăng lại. Gọi khi chưa có hold nào thì ghi nhận trạng thái đã release, để một lệnh tạo hold đến muộn với cùng `transactionId` bị từ chối |
| FR-ACC-09 | Nội bộ, capture hold theo `transactionId`: `balance` giảm `amount`, tạo entry `DEBIT` |
| FR-ACC-10 | Nội bộ, chuyển tiền: trừ tài khoản nguồn và cộng tài khoản đích trong một transaction PostgreSQL. Tạo hai entry `DEBIT` và `CREDIT`. Kết quả trả về kèm id tài khoản đích và id chủ tài khoản đích, để sự kiện giao dịch có đủ thông tin cho báo cáo |
| FR-ACC-11 | Mọi thao tác nội bộ idempotent theo `transactionId`: gọi lại trả đúng kết quả lần đầu, không thay đổi số dư thêm lần nữa |
| FR-ACC-12 | Bất biến: `balance` và `availableBalance` không bao giờ âm; `availableBalance` bằng `balance` trừ tổng các hold đang `ACTIVE` |
| FR-ACC-13 | Đóng tài khoản theo UC-10. Trạng thái tài khoản gồm `ACTIVE`, `FROZEN`, `CLOSED`; `CLOSED` là trạng thái cuối |
| FR-ACC-14 | Người nhận đã lưu theo UC-11: thêm, liệt kê, đổi tên gợi nhớ, xóa. Tối đa 20 người nhận mỗi khách hàng, không trùng số tài khoản |
| FR-ACC-15 | Nạp và rút tại quầy bắt buộc header `Idempotency-Key`. Phiếu quầy lưu id nhân viên, loại, tài khoản, số tiền; gửi lại cùng khóa và cùng nội dung trả phiếu đã có, cùng khóa khác nội dung trả 409 `IDEMPOTENCY_CONFLICT` |
| FR-ACC-16 | Nhân viên rút tiền theo UC-13. Lệnh rút tranh chấp số dư khả dụng với hold theo cùng quy tắc của FR-ACC-07. Phát sự kiện `account.withdrawn` |
| FR-ACC-17 | Nhân viên tra cứu tài khoản theo số tài khoản hoặc theo id khách hàng (từ kết quả UC-05): xem trạng thái, số dư, hold, sao kê của bất kỳ tài khoản nào. Chỉ đọc |

### 4.4. Transaction Service

| Mã | Yêu cầu |
|---|---|
| FR-TXN-01 | Tạo lệnh chuyển tiền nội bộ: tài khoản nguồn (id), số tài khoản đích, số tiền, nội dung. Bắt buộc header `Idempotency-Key` |
| FR-TXN-02 | Tạo lệnh thanh toán hóa đơn: tài khoản nguồn, mã biller, mã hóa đơn, số tiền. Số tiền phải bằng số tiền của hóa đơn (`AMOUNT_MISMATCH`). Bắt buộc header `Idempotency-Key` |
| FR-TXN-03 | Số tiền mỗi giao dịch từ 1.000 đến 50.000.000 VND; ngoài khoảng này trả 422 `LIMIT_EXCEEDED`. Tài khoản nguồn và đích trùng nhau: giao dịch `FAILED` với `SAME_ACCOUNT` |
| FR-TXN-04 | Cùng người dùng gửi lại cùng `Idempotency-Key` với cùng nội dung: trả giao dịch đã có, không tạo mới. Cùng khóa nhưng khác nội dung: 409 `IDEMPOTENCY_CONFLICT` |
| FR-TXN-05 | Lưu trạng thái giao dịch xuống database sau mỗi bước, kèm lịch sử chuyển trạng thái. Vòng đời ở mục 5.3 |
| FR-TXN-06 | Điều phối Saga thanh toán hóa đơn, compensation khi Payment thất bại (mục 5.2) |
| FR-TXN-07 | Khách hàng liệt kê giao dịch của mình (phân trang, lọc theo loại, trạng thái, khoảng ngày) và xem chi tiết một giao dịch. Giao dịch `COMPLETED` có trang biên lai in được từ trình duyệt: mã giao dịch, thời điểm, tài khoản nguồn đã che, người nhận hoặc biller và mã hóa đơn, số tiền, nội dung |
| FR-TXN-08 | Phát sự kiện `transaction.completed` hoặc `transaction.failed` lên RabbitMQ sau khi giao dịch tới trạng thái cuối. Dữ liệu sự kiện ở `architecture.md` mục 8.5 |
| FR-TXN-09 | Mỗi 30 giây quét giao dịch đứng yên ở trạng thái chưa kết thúc quá 60 giây và xử lý tiếp theo quy tắc ở `architecture.md` mục 6.6 |
| FR-TXN-10 | Khi kết quả chưa chắc chắn (Payment quá thời gian chờ), trả 202 kèm trạng thái hiện tại. Frontend hỏi lại `GET /api/transactions/{id}` mỗi 2 giây tới khi có trạng thái cuối |
| FR-TXN-11 | Lỗi kiểm tra không cần service khác (thiếu trường, sai kiểu, `LIMIT_EXCEEDED`) trả 4xx và không tạo giao dịch. Lỗi do service khác quyết định tạo giao dịch `FAILED` và trả 201 kèm `status`, `failureReason`, để giao dịch hiện trong lịch sử |
| FR-TXN-12 | Nhân viên tra cứu mọi giao dịch: lọc theo mã giao dịch, id khách hàng, loại, trạng thái, khoảng thời gian; xem lịch sử chuyển trạng thái của từng giao dịch. Chỉ đọc. Dùng để theo dõi giao dịch đang treo trong Saga |

### 4.5. Payment Service

| Mã | Yêu cầu |
|---|---|
| FR-PAY-01 | Liệt kê biller: `EVN` (điện), `WATER` (nước), `VNPT` (internet). Dữ liệu seed |
| FR-PAY-02 | Tra cứu hóa đơn theo mã biller và mã khách hàng: trả tên khách hàng tại biller và danh sách hóa đơn (mã hóa đơn, kỳ, số tiền, trạng thái `UNPAID` hoặc `PAID`), hóa đơn chưa trả trước. Mã khách hàng không tồn tại trả 404 `BILL_NOT_FOUND` |
| FR-PAY-03 | Nội bộ, thanh toán: nhận `transactionId`, mã biller, mã hóa đơn, số tiền. Kiểm tra hóa đơn còn `UNPAID` và đúng số tiền, gọi nhà cung cấp giả lập, ghi bản ghi thanh toán. Thành công thì hóa đơn chuyển `PAID` |
| FR-PAY-04 | Hai lệnh thanh toán cùng một hóa đơn chạy đồng thời: đúng một lệnh thành công, lệnh còn lại nhận `BILL_ALREADY_PAID` |
| FR-PAY-05 | Nhà cung cấp giả lập quyết định theo mã khách hàng của hóa đơn: mã bắt đầu bằng `FAIL` bị từ chối (`PAYMENT_DECLINED`); mã bắt đầu bằng `SLOW` phản hồi sau 10 giây để demo quá thời gian chờ; mã khác thành công |
| FR-PAY-06 | Nội bộ, chốt kết quả (resolve) theo `transactionId`: nếu đã có kết quả thì trả kết quả đó; nếu chưa có thì ghi `CANCELLED`, để một lệnh thanh toán đến muộn với cùng `transactionId` bị từ chối |
| FR-PAY-07 | Mọi thao tác nội bộ idempotent theo `transactionId` |
| FR-PAY-08 | Hóa đơn đã lưu: khách hàng lưu cặp mã biller và mã khách hàng kèm tên gợi nhớ (ví dụ "Điện nhà"), tối đa 10, không trùng; liệt kê kèm số hóa đơn chưa trả của từng mục; xóa |

### 4.6. Report Service

| Mã | Yêu cầu |
|---|---|
| FR-RPT-01 | Nhận sự kiện `transaction.completed`, `transaction.failed`, `account.deposited`, `account.withdrawn` từ một hàng đợi RabbitMQ bền vững, ghi mỗi sự kiện thành một bản ghi hoạt động trong read model |
| FR-RPT-02 | Bỏ qua sự kiện trùng theo `eventId`, vì RabbitMQ có thể giao một message nhiều lần. Chỉ ack sau khi ghi xong |
| FR-RPT-03 | Báo cáo thu chi theo tháng cho khách hàng theo UC-23. Khách hàng chỉ xem được dữ liệu của tài khoản mình |
| FR-RPT-04 | Khách hàng xuất báo cáo giao dịch của một tài khoản trong khoảng ngày tối đa 366 ngày, định dạng CSV (UTF-8 có BOM để Excel hiển thị đúng tiếng Việt) hoặc PDF. Gồm thông tin tài khoản, khoảng ngày, từng giao dịch (thời điểm, loại, đối tác, số tiền, trạng thái), tổng vào và tổng ra |
| FR-RPT-05 | Báo cáo hoạt động ngày cho nhân viên theo UC-25 |
| FR-RPT-06 | Báo cáo thu hộ theo biller cho nhân viên: trong một khoảng ngày, với mỗi biller có số hóa đơn thanh toán thành công, tổng tiền, số lần thất bại chia theo lý do |
| FR-RPT-07 | Báo cáo của FR-RPT-05 và FR-RPT-06 tải được ra CSV |
| FR-RPT-08 | `SummaryJob` tổng hợp số liệu ngày theo UC-27 |
| FR-RPT-09 | Mọi báo cáo trả kèm `dataAsOf`. Frontend hiển thị dòng "số liệu cập nhật đến" để người xem biết báo cáo có thể trễ so với giao dịch vừa thực hiện |
| FR-RPT-10 | Report Service không gọi service khác và không đọc database của service khác. Mọi dữ liệu nó cần phải có trong sự kiện |

## 5. Luồng nghiệp vụ chính

### 5.1. Chuyển tiền nội bộ (UC-16)

Hai tài khoản đều nằm trong Account Service, nên việc trừ và cộng tiền chạy trong một transaction PostgreSQL cục bộ, không cần Saga.

1. Khách hàng chọn tài khoản nguồn, nhập số tài khoản đích hoặc chọn một người nhận đã lưu. Frontend tra cứu và hiện tên người nhận đã che (FR-ACC-04).
2. Khách hàng nhập số tiền, nội dung và xác nhận. Frontend sinh `Idempotency-Key` mới cho lần xác nhận này.
3. Transaction Service kiểm tra hạn mức, khóa idempotency, tạo giao dịch `PENDING`.
4. Transaction Service gọi Account Service chuyển tiền (FR-ACC-10).
5. Thành công: giao dịch `COMPLETED`, phát `transaction.completed`. Thất bại: giao dịch `FAILED` kèm lý do, phát `transaction.failed`.
6. Màn hình kết quả có nút xem biên lai và nút lưu người nhận nếu chưa lưu.

| Tình huống | Kết quả |
|---|---|
| Số dư khả dụng không đủ | `FAILED`, `INSUFFICIENT_FUNDS`, không entry nào được tạo |
| Tài khoản đích không tồn tại | `FAILED`, `ACCOUNT_NOT_FOUND` |
| Tài khoản nguồn hoặc đích bị khóa | `FAILED`, `ACCOUNT_FROZEN` |
| Tài khoản nguồn hoặc đích đã đóng | `FAILED`, `ACCOUNT_CLOSED` |
| Account Service không phản hồi | Giao dịch giữ `PENDING`, scheduler gọi lại cùng `transactionId` (idempotent) |
| Người dùng bấm gửi hai lần | Cùng `Idempotency-Key`, chỉ một giao dịch |

### 5.2. Thanh toán hóa đơn (UC-19) - Saga có compensation

Tiền nằm ở Account Service, hóa đơn nằm ở Payment Service, hai database khác nhau. Luồng này là Saga điều phối tập trung (orchestration) bởi Transaction Service.

1. Khách hàng chọn biller, nhập mã khách hàng hoặc chọn một hóa đơn đã lưu. Frontend tra cứu và hiện danh sách hóa đơn (FR-PAY-02).
2. Khách hàng chọn một hóa đơn `UNPAID`, chọn tài khoản nguồn và xác nhận. Frontend sinh `Idempotency-Key`.
3. Transaction Service chạy Saga theo sơ đồ dưới.

```mermaid
flowchart TD
    a["Tạo giao dịch PENDING"] --> b{"Tạo hold ở Account"}
    b -- "không đủ tiền / bị khóa / đã đóng" --> f1["FAILED, không cần compensation"]
    b -- "thành công" --> c["FUNDS_HELD"]
    c --> d{"Thanh toán ở Payment"}
    d -- "thành công" --> e["PAYMENT_CONFIRMED"]
    e --> g["Capture hold ở Account"]
    g --> h["COMPLETED"]
    d -- "bị từ chối / hóa đơn đã trả / không kết nối được" --> i["COMPENSATING"]
    i --> j["Release hold ở Account"]
    j --> f2["FAILED, kèm lý do"]
    d -- "quá thời gian chờ" --> k["Giữ FUNDS_HELD, scheduler xử lý tiếp"]
```

Quy tắc:

- Trước bước thanh toán, mọi lỗi được compensation bằng cách release hold.
- Sau khi Payment báo thành công, tiền đã ra khỏi hệ thống, nên không compensation nữa mà thử lại bước chốt tiền tới khi thành công.
- Lỗi chắc chắn (bị từ chối, hóa đơn đã trả, từ chối kết nối) thì compensation ngay. Lỗi không chắc chắn (quá thời gian chờ, lỗi 5xx) thì không compensation ngay, vì Payment có thể đã thực hiện; scheduler gọi resolve (FR-PAY-06) để biết kết quả rồi mới quyết định.

Sequence diagram chi tiết cho trường hợp thành công và trường hợp compensation nằm ở `architecture.md` mục 6.3 và 6.4.

### 5.3. Vòng đời giao dịch

```mermaid
stateDiagram-v2
    [*] --> PENDING
    PENDING --> COMPLETED: chuyển tiền nội bộ thành công
    PENDING --> FAILED: kiểm tra thất bại hoặc tạo hold thất bại
    PENDING --> FUNDS_HELD: tạo hold thành công (hóa đơn)
    FUNDS_HELD --> PAYMENT_CONFIRMED: Payment thành công
    FUNDS_HELD --> COMPENSATING: Payment thất bại hoặc resolve trả CANCELLED
    PAYMENT_CONFIRMED --> COMPLETED: capture hold thành công
    COMPENSATING --> FAILED: release hold thành công
    COMPLETED --> [*]
    FAILED --> [*]
```

- `COMPLETED` và `FAILED` là hai trạng thái cuối, không chuyển đi đâu nữa.
- `PAYMENT_CONFIRMED` và `COMPENSATING` là hai trạng thái chỉ đi tiếp được một hướng; scheduler thử lại bước tương ứng tới khi xong.
- Lý do thất bại là một giá trị enum: `INSUFFICIENT_FUNDS`, `ACCOUNT_NOT_FOUND`, `ACCOUNT_FROZEN`, `ACCOUNT_CLOSED`, `SAME_ACCOUNT`, `AMOUNT_MISMATCH`, `BILL_NOT_FOUND`, `BILL_ALREADY_PAID`, `PAYMENT_DECLINED`, `PAYMENT_UNAVAILABLE`, `TIMEOUT_CANCELLED`.

### 5.4. Vòng đời tài khoản

```mermaid
stateDiagram-v2
    [*] --> ACTIVE: khách hàng mở tài khoản
    ACTIVE --> FROZEN: nhân viên khóa
    FROZEN --> ACTIVE: nhân viên mở khóa
    ACTIVE --> CLOSED: khách hàng đóng, số dư 0, không còn hold
    CLOSED --> [*]
```

| Trạng thái | Bị trừ tiền | Nhận tiền | Khách hàng xem sao kê |
|---|---|---|---|
| `ACTIVE` | có | có | có |
| `FROZEN` | không | không | có |
| `CLOSED` | không | không | có |

## 6. Yêu cầu dữ liệu

Mỗi service sở hữu database của mình. Service khác chỉ lưu id tham chiếu, không có khóa ngoại xuyên database, và không đọc trực tiếp database của service khác.

| Service | Database | Thực thể | Tham chiếu sang service khác (chỉ lưu id) |
|---|---|---|---|
| Identity | `identity_db` | `users`, `refresh_tokens` | không có |
| Account | `account_db` | `accounts`, `holds`, `entries`, `cash_operations`, `beneficiaries` | `accounts.owner_id`, `beneficiaries.user_id`, `cash_operations.staff_id` là id người dùng; `holds.transaction_id`, `entries.reference_id` là id giao dịch hoặc id phiếu quầy |
| Transaction | `transaction_db` | `transactions`, `transaction_status_history` | `user_id`, `from_account_id`, `to_account_id` |
| Payment | `payment_db` | `billers`, `bills`, `payments`, `saved_bills` | `payments.transaction_id`, `saved_bills.user_id` |
| Report | `report_db` | `activity_records`, `summary_days`, `daily_summaries` | `event_id`, `transaction_id`, `user_id`, `account_id`, `counterparty_user_id`, `counterparty_account_id` |

Quy tắc dữ liệu:

- Số tiền kiểu `bigint`, đơn vị VND. Không dùng kiểu số thực cho tiền.
- Thời gian lưu UTC, hiển thị giờ Việt Nam ở frontend.
- `accounts.owner_name` là bản sao họ tên lấy từ token lúc mở tài khoản, để tra cứu người nhận mà không phải gọi Identity Service. Họ tên không đổi được (FR-ID-08) nên bản sao không bị lệch.
- Ràng buộc duy nhất phục vụ idempotency: `transactions(user_id, idempotency_key)`, `holds(transaction_id)`, `payments(transaction_id)`, `cash_operations(staff_id, idempotency_key)`, `activity_records(event_id)`.
- Ràng buộc duy nhất nghiệp vụ: `beneficiaries(user_id, account_number)`, `saved_bills(user_id, biller_code, customer_code)`, `daily_summaries(local_date, kind, status, failure_reason, biller_code)`.
- `activity_records`, `summary_days`, `daily_summaries` là read model. Xóa hết và phát lại sự kiện thì dựng lại được; chúng không phải nguồn dữ liệu gốc của tiền.
- Thiết kế cột chi tiết (ERD, index, truy vấn chính, dữ liệu seed) ở `design/database-design.md`.

## 7. Yêu cầu phi chức năng

| Mã | Nhóm | Yêu cầu | Cách kiểm chứng |
|---|---|---|---|
| NFR-01 | Nhất quán | Sau khi mọi giao dịch tới trạng thái cuối, không còn hold nào ở trạng thái `ACTIVE`, và tổng số dư mọi tài khoản bằng tổng tiền nạp trừ tổng tiền rút trừ tổng tiền thanh toán hóa đơn thành công | Script đối chiếu chạy sau bộ kiểm thử |
| NFR-02 | Đồng thời | 20 lệnh chuyển 100.000 VND gửi cùng lúc từ một tài khoản có 1.000.000 VND: đúng 10 lệnh `COMPLETED`, 10 lệnh `FAILED` với `INSUFFICIENT_FUNDS`, số dư cuối bằng 0 | Script gửi song song qua API Gateway |
| NFR-03 | Idempotency | Gửi một lệnh chuyển tiền, hoặc một lệnh nạp tại quầy, 5 lần với cùng `Idempotency-Key` tạo đúng 1 giao dịch hoặc 1 phiếu quầy, và 1 entry | Script gửi lặp |
| NFR-04 | Chịu lỗi | Dừng Report Service: chuyển tiền, thanh toán, nghiệp vụ quầy vẫn thành công; dashboard vẫn hiện, thiếu phần thu chi tháng. Chạy lại: báo cáo có đủ giao dịch của khoảng thời gian dừng trong vòng 30 giây | Demo `docker compose stop report-service` |
| NFR-05 | Chịu lỗi | Dừng Payment Service: thanh toán hóa đơn thất bại với `PAYMENT_UNAVAILABLE`, hold được release; chuyển tiền nội bộ không bị ảnh hưởng | Demo dừng container |
| NFR-06 | Phục hồi | Dừng Transaction Service giữa Saga rồi chạy lại: trong vòng 2 phút không còn giao dịch nào ở trạng thái chưa kết thúc | Demo mã khách hàng `SLOW...` rồi dừng container |
| NFR-07 | Bảo mật | Mật khẩu băm bcrypt. Chỉ API Gateway, frontend và trang quản trị RabbitMQ mở cổng ra máy host. Đường dẫn `/internal/` không gọi được từ ngoài | Kiểm tra `docker compose ps` và gọi thử qua Gateway |
| NFR-08 | Bảo mật | Khách hàng chỉ thao tác và xem báo cáo trên tài khoản, giao dịch của mình; gọi tài nguyên của người khác trả 403 hoặc 404 | Kiểm thử API với hai khách hàng |
| NFR-09 | Hiệu năng | Trên máy phát triển, 95% lệnh chuyển tiền đơn lẻ hoàn tất dưới 1 giây; xuất báo cáo PDF 1.000 dòng dưới 5 giây | Đo bằng script; không kiểm thử tải ngoài NFR-02 |
| NFR-10 | Triển khai | `docker compose up --build` từ mã nguồn sạch dựng và chạy toàn bộ hệ thống, có dữ liệu seed, không cần bước thủ công | Chạy thử trên máy khác của nhóm |
| NFR-11 | Quan sát | Mọi service ghi log JSON có `requestId`, và `transactionId` khi có. Mỗi service có `GET /health` | Lọc log theo `requestId` qua các container |
| NFR-12 | Bảo trì | DTO, tên sự kiện, mã lỗi, enum định nghĩa một lần trong tài liệu hợp đồng `design/api-design.md`; mỗi service tự khai báo bản của nó khớp với tài liệu, không dùng thư viện mã chung | Review mã nguồn đối chiếu tài liệu |
| NFR-13 | Đồng thời | Đóng tài khoản và tạo hold trên cùng tài khoản gửi cùng lúc: hoặc đóng thành công và hold thất bại `ACCOUNT_CLOSED`, hoặc hold thành công và đóng thất bại `ACCOUNT_NOT_EMPTY`. Không bao giờ có tài khoản `CLOSED` còn hold `ACTIVE`. Tương tự cho rút tại quầy và tạo hold: tổng tiền bị giữ và bị rút không vượt số dư khả dụng | Script gửi song song |
| NFR-14 | Nhất quán báo cáo | Khi hàng đợi `report.events` rỗng: số giao dịch theo trạng thái trong Report khớp Transaction; tổng tiền `BILL_PAYMENT` `COMPLETED` khớp tổng `payments` `SUCCEEDED` ở Payment; tổng nạp, rút khớp phiếu quầy ở Account | Script đối chiếu đọc từng database |

## 8. Giao diện ngoài

### 8.1. Màn hình frontend

| Màn hình | Vai trò | Use case |
|---|---|---|
| Đăng ký, đăng nhập | Tất cả | UC-01, UC-02 |
| Hồ sơ, đổi mật khẩu | Tất cả | UC-03, UC-04 |
| Tổng quan: tài khoản, giao dịch gần nhất, thu chi tháng này | Khách hàng | UC-07, UC-08 |
| Chi tiết tài khoản: số dư, hold, sao kê, đóng tài khoản | Khách hàng | UC-09, UC-10 |
| Chuyển tiền, người nhận đã lưu | Khách hàng | UC-11, UC-16 |
| Thanh toán hóa đơn, hóa đơn đã lưu | Khách hàng | UC-17, UC-18, UC-19 |
| Lịch sử giao dịch, chi tiết, biên lai | Khách hàng | UC-20 |
| Báo cáo thu chi, xuất báo cáo giao dịch | Khách hàng | UC-23, UC-24 |
| Quầy giao dịch: tìm khách hàng, tra cứu tài khoản, nạp, rút, khóa tài khoản, vô hiệu hóa người dùng | Nhân viên | UC-05, UC-06, UC-12 đến UC-15 |
| Giám sát giao dịch: danh sách, lọc, lịch sử trạng thái | Nhân viên | UC-21 |
| Báo cáo ngày, báo cáo thu hộ theo biller | Nhân viên | UC-25, UC-26 |

### 8.2. API công khai qua Gateway

Mọi đường dẫn có tiền tố `/api`. Một số route trả dữ liệu khác nhau theo vai trò: khách hàng chỉ thấy dữ liệu của mình, nhân viên thấy toàn bộ và lọc được theo khách hàng.

| Phương thức | Đường dẫn | Service | Vai trò |
|---|---|---|---|
| POST | `/auth/register` | Identity | công khai |
| POST | `/auth/login` | Identity | công khai |
| POST | `/auth/refresh` | Identity | công khai |
| POST | `/auth/logout` | Identity | đã đăng nhập |
| GET | `/auth/me` | Identity | đã đăng nhập |
| POST | `/auth/change-password` | Identity | đã đăng nhập |
| PATCH | `/users/me` | Identity | `CUSTOMER` |
| GET | `/users?q=` | Identity | `STAFF` |
| PATCH | `/users/{id}/status` | Identity | `STAFF` |
| POST | `/accounts` | Account | `CUSTOMER` |
| GET | `/accounts` | Account | `CUSTOMER` (của mình), `STAFF` (lọc theo `ownerId` hoặc `number`) |
| GET | `/accounts/{id}` | Account | `CUSTOMER` (của mình), `STAFF` |
| GET | `/accounts/{id}/entries` | Account | `CUSTOMER` (của mình), `STAFF` |
| POST | `/accounts/{id}/close` | Account | `CUSTOMER` |
| GET | `/accounts/lookup?number=` | Account | đã đăng nhập |
| POST | `/accounts/deposits` | Account | `STAFF` |
| POST | `/accounts/withdrawals` | Account | `STAFF` |
| PATCH | `/accounts/{id}/status` | Account | `STAFF` |
| GET | `/beneficiaries` | Account | `CUSTOMER` |
| POST | `/beneficiaries` | Account | `CUSTOMER` |
| PATCH | `/beneficiaries/{id}` | Account | `CUSTOMER` |
| DELETE | `/beneficiaries/{id}` | Account | `CUSTOMER` |
| POST | `/transactions/transfers` | Transaction | `CUSTOMER` |
| POST | `/transactions/bill-payments` | Transaction | `CUSTOMER` |
| GET | `/transactions` | Transaction | `CUSTOMER` (của mình), `STAFF` (toàn bộ) |
| GET | `/transactions/{id}` | Transaction | `CUSTOMER` (của mình), `STAFF` |
| GET | `/billers` | Payment | đã đăng nhập |
| GET | `/bills?billerCode=&customerCode=` | Payment | `CUSTOMER` |
| GET | `/saved-bills` | Payment | `CUSTOMER` |
| POST | `/saved-bills` | Payment | `CUSTOMER` |
| DELETE | `/saved-bills/{id}` | Payment | `CUSTOMER` |
| GET | `/reports/monthly?month=&accountId=` | Report | `CUSTOMER` |
| GET | `/reports/transactions/export?accountId=&from=&to=&format=` | Report | `CUSTOMER` |
| GET | `/reports/daily?date=&format=` | Report | `STAFF` |
| GET | `/reports/billers?from=&to=&format=` | Report | `STAFF` |
| GET | `/dashboard` | API Gateway (ghép dữ liệu) | `CUSTOMER` |

- `format` nhận `json` (mặc định), `csv`, và `pdf` (chỉ cho xuất báo cáo giao dịch).
- Request, response, mã lỗi của từng route, API nội bộ và hợp đồng sự kiện ở `design/api-design.md`.

### 8.3. Định dạng lỗi chung

Mọi service và API Gateway trả lỗi cùng một dạng:

```json
{ "code": "INSUFFICIENT_FUNDS", "message": "So du kha dung khong du", "requestId": "3f1c..." }
```

- `code` là hằng số máy đọc được, frontend dựa vào nó để hiển thị; `message` chỉ để đọc.
- Danh sách mã: `VALIDATION_ERROR`, `UNAUTHORIZED`, `SESSION_EXPIRED`, `USER_DISABLED`, `INVALID_PASSWORD`, `FORBIDDEN`, `NOT_FOUND`, `ALREADY_EXISTS`, `RATE_LIMITED`, `LIMIT_EXCEEDED`, `ACCOUNT_LIMIT_REACHED`, `ACCOUNT_NOT_EMPTY`, `IDEMPOTENCY_CONFLICT`, `SERVICE_UNAVAILABLE`, cùng các lý do thất bại giao dịch ở mục 5.3.
- Frontend chỉ đăng xuất người dùng khi nhận `SESSION_EXPIRED` sau khi làm mới phiên thất bại, hoặc `USER_DISABLED`. Lỗi mạng không làm mất phiên.

## 9. Đối chiếu tiêu chí đánh giá và kịch bản demo

| Tiêu chí của đề bài | Cách MiniBank đáp ứng | Kịch bản demo |
|---|---|---|
| Một API Gateway đứng trước toàn bộ hệ thống | NestJS API Gateway, cổng duy nhất của backend mở ra host | Gọi `/api/...` qua Gateway; gọi thẳng service hoặc `/internal/` thất bại |
| Tối thiểu 4 core microservice | 5 service, mỗi service một database riêng | `docker compose ps` |
| Một Docker Compose khởi chạy toàn bộ | `docker-compose.yml` ở thư mục gốc dự án | `docker compose up --build` từ mã nguồn sạch |
| Hướng 1: Sequence diagram rollback khi Payment lỗi sau khi đã trừ tài nguyên | Saga thanh toán hóa đơn, compensation bằng release hold | Thanh toán hóa đơn của mã khách hàng `FAIL...`, xem số dư khả dụng giảm rồi trở lại, giao dịch `FAILED` |
| Hướng 1: Xử lý tranh chấp tài nguyên | Tạo hold, rút tại quầy, đóng tài khoản bằng câu lệnh cập nhật có điều kiện; khóa hàng khi chuyển tiền | NFR-02: 20 lệnh song song từ một tài khoản; NFR-13: đóng tài khoản cùng lúc với thanh toán |
| Bổ sung: hệ thống chạy tiếp khi một service sập | Report nhận sự kiện qua hàng đợi bền vững; Gateway trả dashboard thiếu phần báo cáo | NFR-04: dừng Report giữa lúc giao dịch, chạy lại, báo cáo đủ số liệu |
| Bổ sung: tách đọc và ghi | Report dựng read model từ sự kiện, không truy vấn service khác | NFR-14: script đối chiếu Report với dữ liệu gốc |
