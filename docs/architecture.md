# Kiến trúc tổng thể - MiniBank

Tài liệu theo khung arc42 rút gọn, sơ đồ theo mô hình C4 (Level 1 đến Level 3). Yêu cầu nghiệp vụ, mã yêu cầu (`FR-...`, `NFR-...`, `UC-...`) và thuật ngữ nằm ở `srs.md`.

Các sơ đồ C4 vẽ bằng Mermaid `flowchart` thay vì cú pháp `C4Context` của Mermaid, vì cú pháp C4 của Mermaid vẫn đang ở trạng thái thử nghiệm và hiển thị không ổn định giữa các trình xem Markdown.

## 1. Mục tiêu và yêu cầu chất lượng

### 1.1. Mục tiêu

- Xây dựng hệ thống ngân hàng số thu nhỏ gồm 5 microservice sau một API Gateway, chạy bằng một lệnh `docker compose up`.
- Thể hiện cách giữ nhất quán dữ liệu tiền khi một giao dịch đi qua nhiều service có database riêng (Saga, compensation).
- Thể hiện cách xử lý tranh chấp số dư khi nhiều lệnh trừ tiền chạy đồng thời.
- Thể hiện cách một service dựng dữ liệu báo cáo từ sự kiện mà không truy vấn service khác.

### 1.2. Ba mục tiêu chất lượng ưu tiên

| Ưu tiên | Thuộc tính | Ý nghĩa với MiniBank | Kiểm chứng |
|---|---|---|---|
| 1 | Nhất quán (consistency) | Tiền không tự sinh ra hay mất đi, kể cả khi một service lỗi giữa giao dịch | NFR-01, NFR-02, NFR-03, NFR-06, NFR-13 |
| 2 | Cô lập lỗi (fault isolation) | Một service sập chỉ làm hỏng chức năng của chính nó | NFR-04, NFR-05 |
| 3 | Dễ triển khai và demo (deployability) | Một lệnh dựng toàn bộ hệ thống kèm dữ liệu mẫu | NFR-10 |

## 2. Ràng buộc

| Loại | Ràng buộc | Nguồn |
|---|---|---|
| Kỹ thuật | Một API Gateway đứng trước toàn bộ hệ thống | Đề bài |
| Kỹ thuật | Tối thiểu 4 core microservice | Đề bài |
| Kỹ thuật | Toàn bộ khởi chạy bằng một file Docker Compose | Đề bài |
| Kỹ thuật | NestJS và TypeScript cho backend, React và TypeScript cho frontend | Nhóm chọn |
| Kỹ thuật | Chạy trên máy cá nhân 8 GB RAM, không phụ thuộc dịch vụ cloud | Nhóm chọn |
| Tổ chức | 5 thành viên; mỗi service đủ nhỏ để một người phụ trách | Nhóm |
| Quy ước | Một loại tiền VND, số tiền là số nguyên; ngày báo cáo theo giờ Việt Nam | `srs.md` mục 2.4 |

## 3. Bối cảnh hệ thống (C4 Level 1)

```mermaid
flowchart TB
    kh(["Khách hàng<br/>[Person]"])
    nv(["Nhân viên ngân hàng<br/>[Person]"])
    mb["MiniBank<br/>[Software System]<br/>Tài khoản, chuyển tiền,<br/>thanh toán hóa đơn, báo cáo"]
    ncc["Nhà cung cấp thanh toán<br/>[External System - giả lập]<br/>Chuyển tiền cho biller"]

    kh -- "Mở tài khoản, chuyển tiền,<br/>thanh toán hóa đơn, xem báo cáo" --> mb
    nv -- "Nạp, rút tiền, khóa tài khoản,<br/>tra cứu, xem báo cáo" --> mb
    mb -- "Gửi lệnh thanh toán hóa đơn" --> ncc

    classDef person fill:#08427b,stroke:#052e56,color:#fff
    classDef system fill:#1168bd,stroke:#0b4884,color:#fff
    classDef external fill:#999999,stroke:#6b6b6b,color:#fff
    class kh,nv person
    class mb system
    class ncc external
```

- Nhà cung cấp thanh toán nằm ngoài ranh giới hệ thống về mặt khái niệm. Trong bản cài đặt nó là một module giả lập bên trong Payment Service (`srs.md` FR-PAY-05), nên Docker Compose không có container riêng cho nó.

## 4. Chiến lược giải pháp

| Vấn đề | Cách giải quyết | Chi tiết |
|---|---|---|
| Một điểm vào cho frontend | NestJS API Gateway: kiểm tra JWT, định tuyến theo tiền tố, rate limit, ghép dữ liệu cho dashboard | Mục 5, 6.1, 6.7 |
| Giao dịch tiền qua nhiều database | Saga điều phối tập trung (orchestration) trong Transaction Service, compensation bằng release hold | Mục 6.3, 6.4 |
| Chuyển tiền giữa hai tài khoản cùng service | Transaction PostgreSQL cục bộ trong Account Service, không dùng Saga | Mục 6.2, ADR-04 |
| Tranh chấp số dư | Câu lệnh `UPDATE` có điều kiện cho hold, rút tại quầy, đóng tài khoản; `SELECT ... FOR UPDATE` theo thứ tự id cho chuyển tiền | Mục 8.3 |
| Gửi lặp, gọi lại khi lỗi | Idempotency ở bốn chỗ: `Idempotency-Key` của khách hàng và của nhân viên tại quầy, `transactionId` giữa các service, `eventId` cho sự kiện | Mục 8.2 |
| Service lỗi hoặc treo giữa Saga | Lưu trạng thái sau mỗi bước, `RecoveryJob` xử lý tiếp giao dịch treo | Mục 6.6 |
| Báo cáo cần dữ liệu của nhiều service | Report Service tự dựng read model từ sự kiện qua RabbitMQ, không gọi service khác khi xem báo cáo | Mục 5.4, 6.5, ADR-12 |
| Báo cáo không làm chậm hay hỏng giao dịch | Giao tiếp bất đồng bộ, hàng đợi bền vững; Report sập thì sự kiện chờ trong hàng đợi | Mục 6.5 |

## 5. Các khối xây dựng (Building Block View)

### 5.1. Sơ đồ container (C4 Level 2)

```mermaid
flowchart TB
    kh(["Khách hàng"])
    nv(["Nhân viên"])

    subgraph mb["MiniBank - Docker Compose"]
        web["Web App<br/>[React, Vite, nginx]<br/>Giao diện cho khách hàng và nhân viên"]
        gw["API Gateway<br/>[NestJS]<br/>JWT, routing, rate limit,<br/>API composition"]

        ids["Identity Service<br/>[NestJS]<br/>Người dùng, JWT, hồ sơ"]
        acs["Account Service<br/>[NestJS]<br/>Tài khoản, số dư, hold, entry,<br/>nghiệp vụ quầy, người nhận"]
        txs["Transaction Service<br/>[NestJS]<br/>Giao dịch, Saga orchestrator"]
        pys["Payment Service<br/>[NestJS]<br/>Hóa đơn, provider giả lập"]
        rps["Report Service<br/>[NestJS]<br/>Read model, báo cáo, CSV, PDF"]

        mq[["RabbitMQ<br/>exchange minibank.events"]]

        subgraph pg["PostgreSQL - 1 container"]
            db1[("identity_db")]
            db2[("account_db")]
            db3[("transaction_db")]
            db4[("payment_db")]
            db5[("report_db")]
        end
    end

    kh --> web
    nv --> web
    web -- "REST /api, JSON" --> gw
    gw -- "REST" --> ids
    gw -- "REST" --> acs
    gw -- "REST" --> txs
    gw -- "REST" --> pys
    gw -- "REST" --> rps

    txs -- "REST /internal" --> acs
    txs -- "REST /internal" --> pys

    txs -- "publish transaction.*" --> mq
    acs -- "publish account.*" --> mq
    mq -- "consume" --> rps

    ids --> db1
    acs --> db2
    txs --> db3
    pys --> db4
    rps --> db5
```

### 5.2. Trách nhiệm từng container

| Container | Sở hữu | Gọi tới | Phát sự kiện | Nhận sự kiện |
|---|---|---|---|---|
| Web App | Giao diện, lưu token phía client, sinh `Idempotency-Key` | API Gateway | - | - |
| API Gateway | Không có dữ liệu riêng | 5 service qua REST | - | - |
| Identity Service | `users`, `refresh_tokens`; ký JWT | - | - | - |
| Account Service | `accounts`, `holds`, `entries`, `cash_operations`, `beneficiaries`; mọi thay đổi số dư | - | `account.deposited`, `account.withdrawn` | - |
| Transaction Service | `transactions`, `transaction_status_history`; trạng thái Saga | Account, Payment (`/internal`) | `transaction.completed`, `transaction.failed` | - |
| Payment Service | `billers`, `bills`, `payments`, `saved_bills`; provider giả lập | - | - | - |
| Report Service | `activity_records`, `summary_days`, `daily_summaries` (read model) | - | - | `transaction.*`, `account.*` |

- Chỉ Account Service thay đổi số dư. Transaction Service không bao giờ đọc hay ghi `account_db`, nó chỉ yêu cầu Account Service qua API nội bộ.
- Payment Service và Account Service không gọi nhau. Mọi phối hợp giữa tiền và hóa đơn đi qua Transaction Service, nên trạng thái của một giao dịch chỉ nằm ở một chỗ.
- Report Service không gọi service nào. Nếu một báo cáo cần một trường mà sự kiện chưa có, cách sửa là thêm trường vào sự kiện, không phải cho Report gọi sang service khác (`srs.md` FR-RPT-10).

### 5.3. Thành phần bên trong Transaction Service (C4 Level 3)

Transaction Service được vẽ chi tiết vì nó chứa logic Saga, phần trọng tâm của đề tài.

```mermaid
flowchart LR
    gw["API Gateway"]
    acs["Account Service"]
    pys["Payment Service"]
    mq[["RabbitMQ"]]
    db[("transaction_db")]

    subgraph txs["Transaction Service"]
        ctl["TransactionsController<br/>REST công khai"]
        idem["IdempotencyService<br/>tra và lưu Idempotency-Key"]
        tr["TransferService<br/>chuyển tiền nội bộ"]
        saga["BillPaymentSaga<br/>orchestrator, compensation"]
        rec["RecoveryJob<br/>chạy mỗi 30 giây"]
        repo["TransactionRepository<br/>TypeORM, chuyển trạng thái có điều kiện"]
        acl["AccountClient<br/>HTTP, timeout 5 giây"]
        pcl["PaymentClient<br/>HTTP, timeout 5 giây"]
        pub["EventPublisher"]
    end

    gw --> ctl
    ctl --> idem
    ctl --> tr
    ctl --> saga
    rec --> saga
    rec --> tr
    idem --> repo
    tr --> repo
    saga --> repo
    tr --> acl
    saga --> acl
    saga --> pcl
    tr --> pub
    saga --> pub
    repo --> db
    acl --> acs
    pcl --> pys
    pub --> mq
```

- `BillPaymentSaga` và `TransferService` có hàm "chạy tiếp từ trạng thái hiện tại". Request path và `RecoveryJob` cùng gọi hàm này, nên logic xử lý từng trạng thái chỉ viết một lần.

### 5.4. Thành phần bên trong Report Service (C4 Level 3)

```mermaid
flowchart LR
    gw["API Gateway"]
    mq[["RabbitMQ<br/>queue report.events"]]
    db[("report_db")]

    subgraph rps["Report Service"]
        con["EventConsumer<br/>ack thủ công sau commit"]
        rec["ActivityRecorder<br/>chuẩn hóa sự kiện thành activity_record"]
        job["SummaryJob<br/>chạy mỗi 15 phút"]
        ctl["ReportsController<br/>REST công khai"]
        qry["ReportQueryService<br/>báo cáo tháng, ngày, biller"]
        exp["ExportService<br/>CSV, PDF bằng pdfkit"]
        repo["ReportRepository<br/>TypeORM"]
    end

    mq --> con
    con --> rec
    rec --> repo
    job --> repo
    gw --> ctl
    ctl --> qry
    ctl --> exp
    exp --> qry
    qry --> repo
    repo --> db
```

- `ActivityRecorder` chuyển mỗi loại sự kiện về một dạng chung: `kind`, `status`, `amount`, `user_id`, `account_id`, bên đối tác (người nhận hoặc biller), `failure_reason`, `occurred_at`. Mọi truy vấn báo cáo chỉ đọc bảng này và `daily_summaries`.
- Với một giao dịch chuyển tiền `COMPLETED`, khách hàng gửi thấy nó là tiền ra, khách hàng nhận thấy nó là tiền vào. Cả hai cùng đọc một bản ghi, phân biệt bằng `user_id` và `counterparty_user_id`.

### 5.5. Cấu trúc mã nguồn

```
banking system/
  docs/                        srs.md, architecture.md
    design/                    database-design.md, api-design.md
  source/
    backend/                   mỗi thư mục là một package NestJS độc lập
      gateway/
      identity/
      account/
      transaction/
      payment/
      report/
    frontend/                  React, Vite, TypeScript; Dockerfile build ra nginx
  infra/
    postgres/init.sql          tạo 5 database và 5 user
    rabbitmq/definitions.json  exchange, queue, binding; broker nạp khi khởi động
  docker-compose.yml
```

Mỗi service có cùng một bố cục:

```
<service>/
  package.json, package-lock.json, tsconfig.json, nest-cli.json, Dockerfile
  src/
    main.ts, app.module.ts, config.ts   đọc biến môi trường, thiếu biến thì dừng
    common/                    định dạng lỗi, middleware X-Request-Id, guard đọc X-User-*
    domain/                    entity, enum
    features/<tính năng>/      controller, service, DTO
    modules/                   kết nối database, health
    migrations/
```

- Không có thư viện hay workspace dùng chung (ADR-14). Mỗi service có `package.json`, `node_modules` và Docker build context riêng; `common/` được chép riêng vào từng service.
- Hợp đồng giữa các bên là tài liệu `design/api-design.md`. Mỗi service tự khai báo DTO, enum và mã lỗi nó dùng; frontend có bản kiểu API của riêng nó. Kiểu của một sự kiện do service phát định nghĩa, Report khai báo lại phía nhận (NFR-12).

## 6. Luồng chạy (Runtime View)

### 6.1. Đăng nhập và request có xác thực

```mermaid
sequenceDiagram
    autonumber
    actor U as Người dùng
    participant W as Web App
    participant G as API Gateway
    participant I as Identity Service
    participant A as Account Service

    U->>W: Nhập email, mật khẩu
    W->>G: POST /api/auth/login
    G->>I: POST /auth/login (X-Request-Id)
    I->>I: Kiểm tra bcrypt, status ACTIVE
    I-->>G: 200 accessToken, refreshToken
    G-->>W: 200 accessToken, refreshToken

    W->>G: GET /api/accounts (Bearer accessToken)
    G->>G: Verify JWT, xóa X-User-* do client gửi
    G->>A: GET /accounts (X-User-Id, X-User-Role, X-Request-Id)
    A-->>G: 200 danh sách tài khoản của X-User-Id
    G-->>W: 200

    Note over W,G: Access token hết hạn sau 15 phút
    W->>G: GET /api/accounts (token hết hạn)
    G-->>W: 401 SESSION_EXPIRED
    W->>G: POST /api/auth/refresh (refreshToken)
    G->>I: POST /auth/refresh
    I->>I: Thu hồi refresh token cũ, cấp cặp mới
    I-->>G: 200 cặp token mới
    G-->>W: 200
    W->>G: Gửi lại GET /api/accounts
```

- Gateway bỏ tiền tố `/api` khi chuyển tiếp, service nhận `/auth/login`, `/accounts`.
- Identity Service ký JWT bằng HS256 với `JWT_SECRET`; Gateway verify bằng cùng secret. Các service phía sau không verify JWT mà đọc `X-User-Id`, `X-User-Role`, `X-User-Name` (ADR-07). Account Service lấy `owner_name` lúc mở tài khoản từ `X-User-Name`.

### 6.2. Chuyển tiền nội bộ

```mermaid
sequenceDiagram
    autonumber
    actor KH as Khách hàng
    participant G as API Gateway
    participant T as Transaction Service
    participant A as Account Service
    participant MQ as RabbitMQ

    KH->>G: POST /api/transactions/transfers (Idempotency-Key)
    G->>T: Chuyển tiếp kèm X-User-Id
    T->>T: Kiểm tra hạn mức và Idempotency-Key
    T->>T: INSERT transaction PENDING
    T->>A: POST /internal/transfers (transactionId, fromAccountId, toAccountNumber, amount, ownerId)
    A->>A: BEGIN, SELECT FOR UPDATE hai tài khoản theo thứ tự id
    A->>A: Kiểm tra chủ sở hữu, ACTIVE, availableBalance
    alt Đủ điều kiện
        A->>A: Trừ nguồn, cộng đích, INSERT entry DEBIT và CREDIT, COMMIT
        A-->>T: 200 COMPLETED, toAccountId, toOwnerId
        T->>T: PENDING sang COMPLETED
        T-)MQ: transaction.completed
        T-->>G: 201 status COMPLETED
    else INSUFFICIENT_FUNDS, ACCOUNT_FROZEN, ACCOUNT_CLOSED, ACCOUNT_NOT_FOUND, SAME_ACCOUNT
        A->>A: ROLLBACK
        A-->>T: 422 code
        T->>T: PENDING sang FAILED kèm failureReason
        T-)MQ: transaction.failed
        T-->>G: 201 status FAILED, failureReason
    end
    G-->>KH: Kết quả giao dịch
```

- Lỗi kiểm tra không cần service khác (thiếu trường, số tiền ngoài hạn mức) trả 4xx và không tạo giao dịch. Lỗi do service khác quyết định thì giao dịch được tạo với trạng thái `FAILED`, để khách hàng thấy nó trong lịch sử.

### 6.3. Thanh toán hóa đơn thành công

```mermaid
sequenceDiagram
    autonumber
    actor KH as Khách hàng
    participant G as API Gateway
    participant T as Transaction Service
    participant A as Account Service
    participant P as Payment Service
    participant MQ as RabbitMQ

    KH->>G: POST /api/transactions/bill-payments (Idempotency-Key)
    G->>T: Chuyển tiếp kèm X-User-Id
    T->>T: INSERT transaction PENDING
    T->>A: POST /internal/holds (transactionId, accountId, ownerId, amount)
    A->>A: UPDATE available_balance có điều kiện, INSERT hold ACTIVE
    A-->>T: 201 hold ACTIVE
    T->>T: PENDING sang FUNDS_HELD
    T->>P: POST /internal/payments (transactionId, billerCode, billCode, amount)
    P->>P: Khóa bill, kiểm tra UNPAID và số tiền, gọi provider giả lập
    P->>P: bill PAID, INSERT payment SUCCEEDED
    P-->>T: 200 SUCCEEDED
    T->>T: FUNDS_HELD sang PAYMENT_CONFIRMED
    T->>A: POST /internal/holds/{transactionId}/capture
    A->>A: balance giảm amount, hold CAPTURED, INSERT entry DEBIT
    A-->>T: 200
    T->>T: PAYMENT_CONFIRMED sang COMPLETED
    T-)MQ: transaction.completed
    T-->>G: 201 status COMPLETED
    G-->>KH: Thanh toán thành công
```

### 6.4. Thanh toán hóa đơn thất bại - rollback bằng compensation

Đây là sơ đồ bắt buộc của Hướng 1: Payment báo lỗi sau khi Account Service đã trừ tiền khả dụng của khách hàng.

```mermaid
sequenceDiagram
    autonumber
    actor KH as Khách hàng
    participant G as API Gateway
    participant T as Transaction Service
    participant A as Account Service
    participant P as Payment Service
    participant MQ as RabbitMQ

    KH->>G: POST /api/transactions/bill-payments (hóa đơn của mã khách hàng FAIL001)
    G->>T: Chuyển tiếp kèm X-User-Id
    T->>T: INSERT transaction PENDING
    T->>A: POST /internal/holds (transactionId, accountId, ownerId, amount)
    A->>A: availableBalance giảm amount, hold ACTIVE
    A-->>T: 201 hold ACTIVE
    T->>T: PENDING sang FUNDS_HELD

    T->>P: POST /internal/payments (transactionId, billerCode, billCode, amount)
    alt Provider từ chối hoặc hóa đơn đã thanh toán
        P->>P: INSERT payment DECLINED, bill giữ UNPAID
        P-->>T: 422 PAYMENT_DECLINED hoặc BILL_ALREADY_PAID
    else Payment Service không chạy (từ chối kết nối)
        T->>T: Lỗi kết nối, chắc chắn Payment chưa thực hiện
    end

    Note over T,A: Bắt đầu compensation
    T->>T: FUNDS_HELD sang COMPENSATING
    T->>A: POST /internal/holds/{transactionId}/release
    A->>A: availableBalance tăng lại amount, hold RELEASED
    A-->>T: 200
    T->>T: COMPENSATING sang FAILED kèm failureReason
    T-)MQ: transaction.failed
    T-->>G: 201 status FAILED, failureReason
    G-->>KH: Thanh toán thất bại, số dư khả dụng đã hoàn lại

    opt Account Service lỗi khi release
        Note over T: Giao dịch đứng ở COMPENSATING, RecoveryJob gọi release lại tới khi thành công
    end
```

- `balance` không thay đổi trong suốt luồng này; chỉ `availableBalance` giảm rồi tăng lại. Sao kê không có entry nào, vì entry `DEBIT` chỉ được tạo khi capture (ADR-03).
- Lỗi kết nối được coi là chắc chắn chưa thực hiện, nên compensation ngay. Quá thời gian chờ thì không chắc, nên đi theo mục 6.6.

### 6.5. Report Service tạm thời sập

```mermaid
sequenceDiagram
    autonumber
    participant T as Transaction Service
    participant MQ as RabbitMQ
    participant R as Report Service
    participant DB as report_db

    Note over R: Container bị dừng
    T-)MQ: transaction.completed (persistent)
    MQ->>MQ: Message nằm trong queue bền vững report.events
    Note over T: Không chờ Report, giao dịch đã COMPLETED

    Note over R: Container chạy lại
    MQ->>R: Giao lần lượt các message tồn
    R->>DB: INSERT activity_record, event_id là khóa duy nhất
    R->>DB: Đánh dấu ngày của sự kiện là STALE trong summary_days
    R-->>MQ: ack sau COMMIT

    opt R sập sau COMMIT nhưng trước ack
        MQ->>R: Giao lại cùng message
        R->>DB: Trùng event_id, bỏ qua
        R-->>MQ: ack
    end
```

- Transaction Service và Account Service chỉ phụ thuộc RabbitMQ, không phụ thuộc Report Service. Nếu chính RabbitMQ sập thì giao dịch vẫn hoàn tất, báo cáo thiếu các giao dịch của khoảng thời gian đó (ADR-08).
- Trong lúc Report dừng, dashboard vẫn hiện, phần thu chi tháng là `null` (mục 6.7); trang báo cáo hiện `SERVICE_UNAVAILABLE`.

### 6.6. Xử lý giao dịch treo (RecoveryJob)

`RecoveryJob` chạy mỗi 30 giây, lấy các giao dịch ở trạng thái chưa kết thúc và không đổi trạng thái quá 60 giây.

| Trạng thái treo | Hành động | Trạng thái kết quả |
|---|---|---|
| `PENDING`, chuyển tiền nội bộ | Gọi lại `POST /internal/transfers` cùng `transactionId` (idempotent) | `COMPLETED` hoặc `FAILED` theo kết quả |
| `PENDING`, thanh toán hóa đơn | Gọi `release`. Nếu chưa có hold, Account ghi một hold `RELEASED` để lệnh tạo hold đến muộn bị từ chối | `FAILED` (`TIMEOUT_CANCELLED`) |
| `FUNDS_HELD` | Gọi `POST /internal/payments/{transactionId}/resolve` | `SUCCEEDED`: sang `PAYMENT_CONFIRMED` rồi capture. `DECLINED` hoặc `CANCELLED`: sang `COMPENSATING` rồi release |
| `PAYMENT_CONFIRMED` | Gọi lại capture | `COMPLETED` |
| `COMPENSATING` | Gọi lại release | `FAILED` |

Ví dụ với hóa đơn của mã khách hàng `SLOW...` (provider phản hồi sau 10 giây, quá timeout 5 giây):

```mermaid
sequenceDiagram
    autonumber
    actor KH as Khách hàng
    participant T as Transaction Service
    participant A as Account Service
    participant P as Payment Service

    T->>P: POST /internal/payments (hóa đơn của mã khách hàng SLOW001)
    Note over T,P: Không phản hồi sau 5 giây
    T-->>KH: 202 status FUNDS_HELD
    loop Mỗi 2 giây
        KH->>T: GET /api/transactions/{id} qua Gateway
        T-->>KH: FUNDS_HELD
    end
    P->>P: Provider trả kết quả sau 10 giây, payment SUCCEEDED

    Note over T: 60 giây sau, RecoveryJob nhặt giao dịch
    T->>P: POST /internal/payments/{transactionId}/resolve
    P-->>T: SUCCEEDED
    T->>T: FUNDS_HELD sang PAYMENT_CONFIRMED
    T->>A: POST /internal/holds/{transactionId}/capture
    A-->>T: 200
    T->>T: PAYMENT_CONFIRMED sang COMPLETED
    KH->>T: GET /api/transactions/{id}
    T-->>KH: COMPLETED
```

- `resolve` chạy `INSERT ... ON CONFLICT (transaction_id) DO NOTHING` một bản ghi `CANCELLED`, rồi đọc lại bản ghi theo `transaction_id`. Ràng buộc duy nhất trên `payments.transaction_id` quyết định bên nào thắng: nếu lệnh thanh toán ghi trước thì `resolve` thấy `SUCCEEDED`; nếu `resolve` ghi trước thì lệnh thanh toán đến muộn vi phạm ràng buộc, rollback, hóa đơn giữ `UNPAID` (ADR-10).

### 6.7. API composition cho dashboard

```mermaid
sequenceDiagram
    autonumber
    participant W as Web App
    participant G as API Gateway
    participant A as Account Service
    participant T as Transaction Service
    participant R as Report Service

    W->>G: GET /api/dashboard
    par Gọi song song
        G->>A: GET /accounts
        A-->>G: Danh sách tài khoản
    and
        G->>T: GET /transactions?pageSize=5
        T-->>G: 5 giao dịch gần nhất
    and
        G->>R: GET /reports/monthly?month=tháng hiện tại
        R-->>G: Tổng vào, tổng ra, dataAsOf, hoặc lỗi
    end
    G->>G: Ghép kết quả, phần lỗi thành null kèm danh sách degraded
    G-->>W: 200 accounts, recentTransactions, monthSummary
```

- Gateway dùng `Promise.allSettled`. Account là phần bắt buộc: Account lỗi thì trả 503. Transaction hoặc Report lỗi thì phần đó là `null` và tên service nằm trong mảng `degraded`.
- Số dư trên dashboard lấy từ Account, là số liệu tức thời. Tổng thu chi lấy từ Report, có thể trễ vài giây; frontend hiển thị `dataAsOf` cạnh phần này.

### 6.8. Tổng hợp số liệu ngày (SummaryJob)

```mermaid
sequenceDiagram
    autonumber
    participant MQ as RabbitMQ
    participant C as EventConsumer
    participant DB as report_db
    participant J as SummaryJob

    MQ->>C: transaction.completed (occurredAt 23:59 ngày D)
    C->>DB: INSERT activity_record, summary_days ngày D = STALE

    Note over J: Sau 00:00 ngày D+1, lần chạy kế tiếp
    J->>DB: Tìm ngày đã kết thúc có summary_days = STALE
    DB-->>J: ngày D
    J->>DB: Cùng transaction: summary_days ngày D = FRESH, ghi đè daily_summaries ngày D

    Note over MQ,C: Report từng sập qua nửa đêm, một sự kiện của ngày D đến muộn
    MQ->>C: transaction.failed (occurredAt ngày D)
    C->>DB: INSERT activity_record, summary_days ngày D = STALE
    J->>DB: Lần chạy sau tính lại toàn bộ ngày D
```

- Job luôn tính lại cả ngày từ `activity_records` rồi ghi đè, không cộng dồn. Job đặt `FRESH` trước khi đọc, nên một sự kiện đến đúng lúc job chạy sẽ đặt lại `STALE` sau đó, không bị bỏ sót (`design/database-design.md` mục 6.3). Nhờ vậy chạy lại bao nhiêu lần cũng cho cùng kết quả, và sự kiện đến muộn không làm số liệu lệch.
- Báo cáo ngày hôm nay, hoặc ngày chưa có bản tổng hợp, được tính trực tiếp từ `activity_records` khi nhân viên xem. Bảng tổng hợp chỉ để báo cáo nhiều ngày (biểu đồ 7 ngày, báo cáo theo biller) không phải quét lại toàn bộ bản ghi.

## 7. Triển khai (Deployment View)

```mermaid
flowchart LR
    subgraph host["Máy cá nhân"]
        br["Trình duyệt"]
        subgraph net["Docker network: minibank"]
            web["web<br/>:80"]
            gw["api-gateway<br/>:3000"]
            ids["identity-service<br/>:3001"]
            acs["account-service<br/>:3002"]
            txs["transaction-service<br/>:3003"]
            pys["payment-service<br/>:3004"]
            rps["report-service<br/>:3005"]
            pg[("postgres<br/>:5432")]
            mq[["rabbitmq<br/>:5672, :15672"]]
        end
    end

    br -- "localhost:8080" --> web
    br -- "localhost:3000" --> gw
    br -- "localhost:15672" --> mq
```

| Container | Image | Cổng mở ra host | Phụ thuộc (healthy trước khi chạy) |
|---|---|---|---|
| `web` | build từ `source/frontend/` | 8080 | `api-gateway` |
| `api-gateway` | build từ `source/backend/gateway/` | 3000 | 5 service |
| `identity-service` | `source/backend/identity/` | không | `postgres` |
| `account-service` | `source/backend/account/` | không | `postgres`, `rabbitmq` |
| `transaction-service` | `source/backend/transaction/` | không | `postgres`, `rabbitmq`, `account-service`, `payment-service` |
| `payment-service` | `source/backend/payment/` | không | `postgres` |
| `report-service` | `source/backend/report/` | không | `postgres`, `rabbitmq` |
| `postgres` | `postgres:16-alpine` | không; xem dữ liệu bằng `docker compose exec postgres psql` | - |
| `rabbitmq` | `rabbitmq:3-management-alpine`, nạp `infra/rabbitmq/definitions.json` | 15672 (trang quản trị, để demo) | - |

- Trình duyệt gọi thẳng API Gateway ở `localhost:3000`; Gateway bật CORS cho `http://localhost:8080`. Không có reverse proxy nào khác đứng trước Gateway, nên Gateway là cổng vào backend duy nhất.
- `infra/postgres/init.sql` chạy lần đầu, tạo 5 database và 5 user; mỗi user chỉ có quyền trên database của mình.
- Mỗi service tự chạy migration và seed khi khởi động. Mỗi container có healthcheck gọi `GET /health`; `depends_on` dùng `condition: service_healthy`.
- Dừng hoặc chạy lại từng service để demo chịu lỗi: `docker compose stop report-service`, `docker compose start report-service`. Trong lúc dừng, trang quản trị RabbitMQ cho thấy số message tồn trong `report.events` tăng dần.

## 8. Các khái niệm xuyên suốt

### 8.1. Xác thực và tin cậy giữa các service

- Chỉ Gateway verify JWT. Gateway xóa mọi `X-User-*` từ client rồi gắn lại từ token, nên client không giả được danh tính.
- Service phía sau đọc danh tính từ header bằng một guard trong `common/` của chính service đó và kiểm tra vai trò bằng decorator. Kiểm tra quyền sở hữu dữ liệu (tài khoản này có phải của `X-User-Id` không) nằm ở service sở hữu dữ liệu.
- Route dùng chung cho hai vai trò (ví dụ `GET /accounts`, `GET /transactions`) tự lọc theo `X-User-Id` khi vai trò là `CUSTOMER` và bỏ qua mọi tham số lọc theo người dùng khác do khách hàng gửi lên.
- Đường dẫn `/internal/*` chỉ gọi được trong mạng Docker: Gateway chặn tiền tố này và các service không mở cổng ra host.

### 8.2. Idempotency

| Tầng | Khóa | Nơi lưu | Hành vi khi gặp lại |
|---|---|---|---|
| Khách hàng gọi Transaction | `Idempotency-Key` + `userId` | `transactions(user_id, idempotency_key)` unique, kèm hash nội dung request | Cùng nội dung: trả giao dịch cũ. Khác nội dung: 409 `IDEMPOTENCY_CONFLICT` |
| Nhân viên nạp, rút tại quầy | `Idempotency-Key` + `staffId` | `cash_operations(staff_id, idempotency_key)` unique | Trả phiếu quầy cũ, không đổi số dư thêm |
| Transaction gọi Account | `transactionId` | `holds(transaction_id)` unique; `entries(reference_id, account_id, type)` unique | Trả kết quả lần đầu, không đổi số dư thêm |
| Transaction gọi Payment | `transactionId` | `payments(transaction_id)` unique | Trả kết quả lần đầu |
| RabbitMQ giao cho Report | `eventId` | `activity_records(event_id)` unique | Bỏ qua, vẫn ack |

- Frontend sinh `Idempotency-Key` (UUID) khi người dùng mở màn hình xác nhận, và giữ nguyên khóa đó cho mọi lần gửi lại của cùng lần xác nhận.

### 8.3. Kiểm soát đồng thời

Mọi thao tác làm giảm số dư khả dụng dùng một câu `UPDATE` có điều kiện. PostgreSQL khóa hàng trong lúc cập nhật, nên hai lệnh đồng thời không thể cùng trừ khi chỉ đủ tiền cho một lệnh. Tạo hold:

```sql
UPDATE accounts
SET available_balance = available_balance - $amount
WHERE id = $accountId
  AND owner_id = $ownerId
  AND status = 'ACTIVE'
  AND available_balance >= $amount
RETURNING id;
```

Rút tại quầy trừ cả hai số dư trong cùng một câu, nên tranh chấp với hold theo đúng một quy tắc:

```sql
UPDATE accounts
SET balance = balance - $amount,
    available_balance = available_balance - $amount
WHERE account_number = $number
  AND status = 'ACTIVE'
  AND available_balance >= $amount
RETURNING id;
```

Đóng tài khoản:

```sql
UPDATE accounts
SET status = 'CLOSED'
WHERE id = $accountId
  AND owner_id = $ownerId
  AND status = 'ACTIVE'
  AND balance = 0
  AND available_balance = 0
RETURNING id;
```

- `available_balance = 0` cùng `balance = 0` nghĩa là không còn hold `ACTIVE`, nên không cần đếm bảng `holds`. Lệnh đóng và lệnh tạo hold cùng khóa một hàng; lệnh chạy sau thấy trạng thái mới và thất bại (NFR-13).
- 0 hàng bị cập nhật thì đọc lại tài khoản để xác định lý do (`ACCOUNT_NOT_FOUND`, `ACCOUNT_FROZEN`, `ACCOUNT_CLOSED`, `INSUFFICIENT_FUNDS`, `ACCOUNT_NOT_EMPTY`). `INSERT` hold, entry, phiếu quầy nằm trong cùng transaction với câu `UPDATE`.
- Chuyển tiền nội bộ khóa hai tài khoản bằng `SELECT ... FOR UPDATE` theo thứ tự id tăng dần. Hai lệnh chuyển ngược chiều nhau giữa cùng hai tài khoản khóa theo cùng thứ tự, nên không deadlock.
- Payment khóa hàng `bills` bằng `SELECT ... FOR UPDATE` trước khi kiểm tra `UNPAID`, nên hai người trả cùng một hóa đơn chỉ một người thành công (FR-PAY-04).
- Transaction Service đổi trạng thái bằng `UPDATE transactions SET status = $to WHERE id = $id AND status = $from`. Nếu request path và `RecoveryJob` cùng xử lý một giao dịch, bên cập nhật được 0 hàng dừng lại.

### 8.4. Giao tiếp nội bộ và timeout

- Gọi đồng bộ giữa service bằng REST JSON, timeout 5 giây mỗi lời gọi. Request path không tự gọi lại khi lỗi; việc gọi lại chỉ do `RecoveryJob` làm, dựa trên trạng thái đã lưu.
- Gateway timeout 15 giây cho Transaction Service (đủ cho tối đa ba lời gọi nội bộ) và cho các route xuất tệp của Report Service, 5 giây cho các route khác.
- Phân loại lỗi khi Transaction gọi Payment: 4xx và từ chối kết nối là "chắc chắn chưa thực hiện", compensation ngay. Quá thời gian chờ và 5xx là "không chắc", để `RecoveryJob` gọi `resolve`.

### 8.5. Sự kiện

- Một topic exchange `minibank.events`. Routing key: `transaction.completed`, `transaction.failed`, `account.deposited`, `account.withdrawn`.
- Queue bền vững `report.events` bind `transaction.*` và `account.*`. Topology này khai báo trong `infra/rabbitmq/definitions.json`, broker nạp khi khởi động, nên queue đã có trước khi service nào chạy và sự kiện phát ra trước khi Report chạy lần đầu không bị mất. Message gửi ở chế độ persistent. Consumer ack thủ công sau khi transaction database commit.
- Sự kiện được phát sau khi transaction database đã commit, không dùng outbox (ADR-08).
- Sự kiện mang đủ dữ liệu cho báo cáo, vì Report không gọi ngược lại (FR-RPT-10). `userId` là người khởi tạo giao dịch, hoặc chủ tài khoản với sự kiện `account.*`.

```json
{
  "eventId": "2b6f0c9e-...",
  "type": "transaction.completed",
  "occurredAt": "2026-11-17T08:30:00Z",
  "userId": "8a1d...",
  "requestId": "3f1c...",
  "data": {
    "transactionId": "c41e...",
    "kind": "TRANSFER",
    "amount": 350000,
    "fromAccountId": "5d02...",
    "fromAccountNumber": "1000000001",
    "toAccountId": "91be...",
    "toAccountNumber": "1000000002",
    "toUserId": "e7a4...",
    "billerCode": null,
    "billCode": null,
    "failureReason": null
  }
}
```

| Sự kiện | Trường riêng trong `data` |
|---|---|
| `transaction.completed`, `transaction.failed` với `kind` = `TRANSFER` | `fromAccountId`, `fromAccountNumber`, `toAccountId`, `toAccountNumber`, `toUserId` (tài khoản đích null nếu thất bại trước khi tìm được), `failureReason` |
| `transaction.completed`, `transaction.failed` với `kind` = `BILL_PAYMENT` | `fromAccountId`, `fromAccountNumber`, `billerCode`, `billCode`, `failureReason` |
| `account.deposited`, `account.withdrawn` | `cashOperationId`, `accountId`, `accountNumber`, `amount`, `staffId` |

- Số tài khoản có trong sự kiện để Report in được báo cáo giao dịch mà không gọi Account. Schema đầy đủ ở `design/api-design.md` mục 6.

### 8.6. Lỗi, log và truy vết

- Định dạng lỗi chung và danh sách mã lỗi ở `srs.md` mục 8.3. Exception filter trong `common/` của mỗi service chuyển mọi lỗi về định dạng này.
- Log JSON ra stdout. Mỗi dòng log có `service`, `requestId`, và `transactionId` khi có.
- `X-Request-Id` đi từ Gateway xuống mọi lời gọi nội bộ và vào trường `requestId` của sự kiện, nên một lệnh thanh toán lần được qua log của cả 5 service, kể cả lúc Report ghi nhận nó.

### 8.7. Tiền và thời gian

- Cột tiền kiểu `bigint`. Driver PostgreSQL của Node trả `bigint` dưới dạng chuỗi, nên entity cần một transformer chuyển sang `number`. Giới hạn số nguyên an toàn của JavaScript (khoảng 9 x 10^15) lớn hơn nhiều so với hạn mức VND của hệ thống.
- Thời gian lưu `timestamptz` UTC. Report Service quy đổi sang ngày giờ Việt Nam (`Asia/Ho_Chi_Minh`) khi gom theo ngày và tháng, nên một giao dịch lúc 23:30 UTC thuộc ngày hôm sau theo giờ Việt Nam.

## 9. Quyết định kiến trúc

| Mã | Quyết định | Lý do | Phương án bị loại |
|---|---|---|---|
| ADR-01 | Saga điều phối tập trung (orchestration) trong Transaction Service | Trạng thái giao dịch nằm ở một bảng, đọc được bất cứ lúc nào; sequence diagram và demo rõ ràng | Choreography qua sự kiện: logic Saga rải ở 3 service, khó biết một giao dịch đang ở đâu |
| ADR-02 | Gọi nội bộ đồng bộ bằng REST; RabbitMQ chỉ dùng để phát sự kiện cho Report | Orchestrator cần kết quả từng bước để quyết định bước tiếp; REST gọi thử được bằng curl | Request-reply qua RabbitMQ: phải tự quản lý correlation và timeout. NestJS TCP transport: không gọi thử bằng tay được |
| ADR-03 | Hold, capture, release thay vì trừ thẳng rồi hoàn tiền | `balance` chỉ giảm khi chắc chắn; sao kê không có cặp entry trừ rồi hoàn | Trừ thẳng rồi `CREDIT` hoàn lại: sao kê có hai dòng thừa, số dư tạm thời sai |
| ADR-04 | Chuyển tiền nội bộ là một transaction PostgreSQL cục bộ, không dùng Saga | Hai tài khoản cùng nằm trong `account_db`, transaction có sẵn của database đã đảm bảo nguyên tử. Saga chỉ dùng khi dữ liệu nằm ở hai database | Saga cho cả chuyển tiền nội bộ: thêm trạng thái và compensation không cần thiết |
| ADR-05 | Một container PostgreSQL, 5 database, 5 user | Tiết kiệm RAM khi chạy local; mỗi service vẫn chỉ có quyền trên database của mình | 5 container PostgreSQL |
| ADR-06 | API Gateway tự viết bằng NestJS | Cùng stack với nhóm; cần API composition cho dashboard và định dạng lỗi chung | Kong hoặc nginx: cấu hình plugin JWT riêng, composition vẫn phải viết thêm một service |
| ADR-07 | Chỉ Gateway verify JWT, service tin header `X-User-*` | Kiểm tra token ở một chỗ; service đơn giản | Mỗi service tự verify JWT: lặp cấu hình secret ở 6 nơi |
| ADR-08 | Phát sự kiện sau commit, không dùng transactional outbox | Sự kiện chỉ nuôi read model báo cáo, không phải nguồn dữ liệu tiền. Mất một sự kiện khi service sập đúng giữa commit và publish làm báo cáo thiếu một dòng, số dư và giao dịch vẫn đúng; script NFR-14 phát hiện được | Transactional outbox: thêm bảng và worker ở Account và Transaction |
| ADR-09 | Frontend hỏi định kỳ (polling) trạng thái giao dịch thay vì WebSocket | Chỉ cần cho giao dịch trả 202, hiếm gặp; không cần giữ kết nối qua Gateway | WebSocket hoặc SSE qua Gateway |
| ADR-10 | Ràng buộc duy nhất `payments.transaction_id` phân xử giữa lệnh thanh toán và `resolve` | Một ràng buộc database giải quyết tranh chấp, không cần khóa phân tán | Khóa phân tán bằng Redis |
| ADR-11 | Không dùng Redis | Ràng buộc duy nhất và `UPDATE` có điều kiện của PostgreSQL đủ cho idempotency và đồng thời | Thêm Redis làm cache và lock: thêm một container mà không giải quyết vấn đề nào chưa được giải quyết |
| ADR-12 | Report Service dựng read model từ sự kiện | Báo cáo tháng và báo cáo ngày cần dữ liệu của Account và Transaction; read model trả lời bằng một truy vấn cục bộ và vẫn chạy khi các service đó đang bận hoặc sập | Gọi Account và Transaction mỗi lần xem báo cáo (API composition): chậm, kéo tải lên service nghiệp vụ, Report hỏng khi một service hỏng. Đọc thẳng database service khác: phá vỡ quy tắc sở hữu dữ liệu |
| ADR-13 | Tạo PDF ở server bằng `pdfkit` | Thư viện JavaScript thuần, không thêm container hay trình duyệt headless; cùng một luồng với xuất CSV | Puppeteer: kéo theo Chromium vài trăm MB. Tạo PDF ở frontend: logic báo cáo nằm hai nơi |
| ADR-14 | Không chia sẻ mã giữa các service; mỗi service là một package độc lập | Đổi mã của một service không buộc build và deploy lại service khác; hợp đồng giữa các bên là tài liệu API, không phải một gói mã. Chấp nhận chép lại phần tiện ích nhỏ (định dạng lỗi, middleware, guard) | Thư viện chung trong monorepo hoặc workspace: một thay đổi ở thư viện kéo theo build lại cả 6 service và gắn các service vào cùng một phiên bản |

## 10. Kịch bản chất lượng

Kịch bản và cách kiểm chứng nằm ở `srs.md` mục 7 (NFR-01 đến NFR-14) và mục 9 (đối chiếu tiêu chí đánh giá). Mục 1.2 của tài liệu này nối ba mục tiêu chất lượng với các NFR tương ứng.

## 11. Rủi ro và nợ kỹ thuật

| Rủi ro | Hậu quả | Mức chấp nhận |
|---|---|---|
| Service tin header `X-User-*` | Ai vào được mạng Docker thì giả được danh tính bất kỳ | Chấp nhận, hệ thống chỉ chạy local |
| Không có outbox | Báo cáo thiếu giao dịch nếu service sập giữa commit và publish, hoặc khi RabbitMQ sập; số dư không bị ảnh hưởng | Chấp nhận (ADR-08), phát hiện bằng script NFR-14 |
| Báo cáo trễ so với dữ liệu gốc | Ngay sau một giao dịch, báo cáo thu chi có thể chưa có nó | Chấp nhận, mọi báo cáo hiện `dataAsOf` (FR-RPT-09) |
| Thêm trường vào sự kiện | Bản ghi cũ trong read model không có trường mới | Chấp nhận; trong phạm vi đề tài có thể xóa `report_db` và phát lại bằng dữ liệu seed |
| Access token còn hiệu lực sau khi vô hiệu hóa người dùng hoặc đổi mật khẩu | Phiên cũ còn thao tác được tối đa 15 phút | Chấp nhận, ghi trong FR-ID-06 và UC-04 |
| Mỗi service một instance | `RecoveryJob` và `SummaryJob` giả định chỉ có một bản chạy; chạy nhiều bản cần `FOR UPDATE SKIP LOCKED` khi nhặt việc | Chấp nhận, không scale trong phạm vi đề tài |
| Phân xử bằng ràng buộc `payments.transaction_id` chỉ đúng vì provider chạy trong cùng transaction của Payment Service | Một provider thật bên ngoài cần nhận `transactionId` làm khóa idempotency của chính nó | Ngoài phạm vi, provider là giả lập |
| Một container PostgreSQL | PostgreSQL sập thì cả 5 service cùng mất dữ liệu | Chấp nhận cho môi trường local (ADR-05) |

## 12. Thuật ngữ

Xem `srs.md` mục 1.3.
