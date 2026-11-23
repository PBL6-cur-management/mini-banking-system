# Thiết kế cơ sở dữ liệu - MiniBank

Tài liệu mô tả schema của 5 database: bảng, cột, ràng buộc, index, và các câu truy vấn mà ràng buộc hay index được thiết kế để phục vụ. Yêu cầu nghiệp vụ ở `../srs.md`, quyết định kiến trúc ở `../architecture.md`. Hợp đồng API ở `api-design.md`.

## 1. Quy ước chung

| Quy ước | Nội dung |
|---|---|
| Tên | Bảng và cột `snake_case`, tên bảng số nhiều. Entity TypeORM dùng `camelCase` và khai báo `name` cho cột |
| Khóa chính | `uuid`, mặc định `gen_random_uuid()`. Riêng bảng chỉ ghi thêm (lịch sử, read model) dùng `bigint` tự tăng |
| Tiền | `bigint`, đơn vị VND. Entity khai báo transformer chuyển chuỗi do driver trả về sang `number` (`architecture.md` 8.7) |
| Thời gian | `timestamptz`, lưu UTC. `created_at` mặc định `now()`; `updated_at` do TypeORM `@UpdateDateColumn` cập nhật |
| Enum | Kiểu `enum` của PostgreSQL. Danh sách giá trị khai báo trong `domain/enums/` của service sở hữu bảng |
| Khóa ngoại | Chỉ trong cùng một database. Tham chiếu sang service khác chỉ lưu id, không có khóa ngoại (`srs.md` mục 6) |
| Migration | Mỗi service có migration TypeORM riêng, chạy khi khởi động. Không dùng `synchronize: true` |
| Quyền | Mỗi service kết nối bằng user riêng, chỉ có quyền trên database của mình (`infra/postgres/init.sql`) |

## 2. Identity Service - `identity_db`

```mermaid
erDiagram
    users ||--o{ refresh_tokens : "cấp"
    users {
        uuid id PK
        varchar email UK
        varchar password_hash
        varchar full_name
        varchar phone
        user_role role
        user_status status
        smallint pwd_change_failures
        timestamptz pwd_change_first_failed_at
        timestamptz pwd_change_locked_until
        timestamptz created_at
        timestamptz updated_at
    }
    refresh_tokens {
        uuid id PK
        uuid user_id FK
        char token_hash UK
        timestamptz expires_at
        timestamptz revoked_at
        timestamptz created_at
    }
```

Enum: `user_role` = `CUSTOMER`, `STAFF`. `user_status` = `ACTIVE`, `DISABLED`.

### 2.1. `users`

| Cột | Kiểu | Null | Mặc định | Ghi chú |
|---|---|---|---|---|
| `id` | `uuid` | không | `gen_random_uuid()` | PK |
| `email` | `varchar(255)` | không | | Lưu dạng chữ thường. Unique |
| `password_hash` | `varchar(60)` | không | | bcrypt, cost 10 |
| `full_name` | `varchar(100)` | không | | Không đổi được sau khi đăng ký (FR-ID-08) |
| `phone` | `varchar(10)` | không | | Dạng `0xxxxxxxxx` |
| `role` | `user_role` | không | `'CUSTOMER'` | |
| `status` | `user_status` | không | `'ACTIVE'` | |
| `pwd_change_failures` | `smallint` | không | `0` | Số lần nhập sai mật khẩu hiện tại khi đổi mật khẩu, trong cửa sổ 15 phút |
| `pwd_change_first_failed_at` | `timestamptz` | có | | Mốc bắt đầu cửa sổ 15 phút |
| `pwd_change_locked_until` | `timestamptz` | có | | Khác null và ở tương lai thì đổi mật khẩu trả 429 |
| `created_at` | `timestamptz` | không | `now()` | |
| `updated_at` | `timestamptz` | không | `now()` | |

Đếm sai mật khẩu (UC-04): lần sai đầu tiên, hoặc lần sai khi `pwd_change_first_failed_at` cũ hơn 15 phút, đặt bộ đếm về 1 và mốc về hiện tại. Bộ đếm chạm 5 thì đặt `pwd_change_locked_until = now() + 15 phút`. Đổi thành công thì xóa cả ba cột.

| Index, ràng buộc | Phục vụ |
|---|---|
| `uq_users_email` UNIQUE (`email`) | Đăng nhập, chặn đăng ký trùng (409 `ALREADY_EXISTS`) |
| `ix_users_phone` (`phone`) | Nhân viên tìm theo số điện thoại (FR-ID-10) |

- Tìm theo một phần họ tên dùng `full_name ILIKE '%' || $q || '%'`, quét tuần tự. Ở quy mô dữ liệu demo không cần index trigram.

### 2.2. `refresh_tokens`

| Cột | Kiểu | Null | Mặc định | Ghi chú |
|---|---|---|---|---|
| `id` | `uuid` | không | `gen_random_uuid()` | PK |
| `user_id` | `uuid` | không | | FK `users.id`, `ON DELETE CASCADE` |
| `token_hash` | `char(64)` | không | | SHA-256 dạng hex của refresh token. Token gốc chỉ nằm ở client |
| `expires_at` | `timestamptz` | không | | `created_at + 7 ngày` |
| `revoked_at` | `timestamptz` | có | | Khác null là đã thu hồi |
| `created_at` | `timestamptz` | không | `now()` | |

| Index, ràng buộc | Phục vụ |
|---|---|
| `uq_refresh_tokens_hash` UNIQUE (`token_hash`) | Làm mới phiên, đăng xuất |
| `ix_refresh_tokens_user` (`user_id`) WHERE `revoked_at IS NULL` | Thu hồi mọi token của người dùng khi đổi mật khẩu (FR-ID-09) |

- Refresh token là 32 byte ngẫu nhiên mã hóa base64url, không phải JWT, nên chỉ kiểm tra được bằng cách tra database. Lưu hash để lộ database không lộ token dùng được.
- Làm mới phiên: `UPDATE refresh_tokens SET revoked_at = now() WHERE token_hash = $h AND revoked_at IS NULL AND expires_at > now() RETURNING user_id`. 0 hàng thì trả 401 `SESSION_EXPIRED`. Hai request làm mới cùng một token chạy đồng thời thì chỉ một request cập nhật được hàng.

## 3. Account Service - `account_db`

```mermaid
erDiagram
    accounts ||--o{ entries : "ghi"
    accounts |o--o{ holds : "giữ tiền"
    accounts ||--o{ cash_operations : "nạp, rút"
    accounts ||--o{ beneficiaries : "được lưu"
    accounts {
        uuid id PK
        char account_number UK
        uuid owner_id
        varchar owner_name
        account_status status
        bigint balance
        bigint available_balance
        timestamptz created_at
        timestamptz updated_at
        timestamptz closed_at
    }
    holds {
        uuid id PK
        uuid transaction_id UK
        uuid account_id FK
        bigint amount
        hold_status status
        varchar description
        timestamptz created_at
        timestamptz updated_at
    }
    entries {
        uuid id PK
        uuid account_id FK
        entry_type type
        bigint amount
        bigint balance_after
        uuid reference_id
        varchar description
        timestamptz created_at
    }
    cash_operations {
        uuid id PK
        uuid staff_id
        varchar idempotency_key
        char request_hash
        cash_operation_type type
        uuid account_id FK
        bigint amount
        varchar note
        timestamptz created_at
    }
    beneficiaries {
        uuid id PK
        uuid user_id
        uuid account_id FK
        char account_number
        varchar nickname
        timestamptz created_at
    }
```

Enum: `account_status` = `ACTIVE`, `FROZEN`, `CLOSED`. `hold_status` = `ACTIVE`, `CAPTURED`, `RELEASED`. `entry_type` = `DEBIT`, `CREDIT`, `DEPOSIT`, `WITHDRAWAL`. `cash_operation_type` = `DEPOSIT`, `WITHDRAWAL`.

### 3.1. `accounts`

| Cột | Kiểu | Null | Mặc định | Ghi chú |
|---|---|---|---|---|
| `id` | `uuid` | không | `gen_random_uuid()` | PK |
| `account_number` | `char(10)` | không | `nextval('account_number_seq')::text` | Sequence bắt đầu từ `1000000001`. Unique |
| `owner_id` | `uuid` | không | | Id người dùng ở Identity |
| `owner_name` | `varchar(100)` | không | | Bản sao họ tên từ header `X-User-Name` lúc mở tài khoản |
| `status` | `account_status` | không | `'ACTIVE'` | |
| `balance` | `bigint` | không | `0` | |
| `available_balance` | `bigint` | không | `0` | |
| `created_at` | `timestamptz` | không | `now()` | |
| `updated_at` | `timestamptz` | không | `now()` | |
| `closed_at` | `timestamptz` | có | | Đặt khi chuyển sang `CLOSED` |

| Index, ràng buộc | Phục vụ |
|---|---|
| `uq_accounts_number` UNIQUE (`account_number`) | Tra cứu người nhận, nạp và rút tại quầy |
| `ix_accounts_owner` (`owner_id`) | Danh sách tài khoản của khách hàng, đếm giới hạn 3 tài khoản |
| `ck_accounts_balance` CHECK (`balance >= 0`) | FR-ACC-12 |
| `ck_accounts_available` CHECK (`available_balance >= 0 AND available_balance <= balance`) | FR-ACC-12. Nếu code có lỗi làm lệch số dư, database từ chối thay vì lưu số sai |
| `ck_accounts_closed` CHECK (`status <> 'CLOSED' OR (balance = 0 AND closed_at IS NOT NULL)`) | Tài khoản đã đóng không bao giờ còn tiền |

- Các câu `UPDATE` có điều kiện cho tạo hold, rút tại quầy, đóng tài khoản ở `architecture.md` mục 8.3.
- Giới hạn 3 tài khoản chưa đóng: mở tài khoản chạy trong một transaction có `SELECT pg_advisory_xact_lock(1, hashtext($ownerId))` trước khi đếm. Không có khóa này thì hai request mở tài khoản đồng thời cùng đếm được 2 và cùng tạo, thành 4 tài khoản.

### 3.2. `holds`

| Cột | Kiểu | Null | Mặc định | Ghi chú |
|---|---|---|---|---|
| `id` | `uuid` | không | `gen_random_uuid()` | PK |
| `transaction_id` | `uuid` | không | | Id giao dịch ở Transaction. Unique |
| `account_id` | `uuid` | có | | FK `accounts.id`. Null ở bản ghi chặn (xem dưới) |
| `amount` | `bigint` | không | | |
| `status` | `hold_status` | không | `'ACTIVE'` | |
| `description` | `varchar(140)` | có | | Nội dung chuyển sang entry `DEBIT` khi capture, ví dụ `Thanh toan hoa don EVN EVN2611001` |
| `created_at` | `timestamptz` | không | `now()` | |
| `updated_at` | `timestamptz` | không | `now()` | |

| Index, ràng buộc | Phục vụ |
|---|---|
| `uq_holds_transaction` UNIQUE (`transaction_id`) | Idempotency của tạo hold; chặn hold đến muộn sau release |
| `ix_holds_account_active` (`account_id`) WHERE `status = 'ACTIVE'` | Liệt kê hold đang hoạt động ở chi tiết tài khoản |
| `ck_holds_shape` CHECK (`(account_id IS NOT NULL AND amount > 0) OR (account_id IS NULL AND amount = 0 AND status = 'RELEASED')`) | Chỉ bản ghi chặn mới được thiếu tài khoản |

- Bản ghi chặn: release gọi khi chưa có hold (FR-ACC-08) chèn một hàng `account_id = NULL`, `amount = 0`, `status = 'RELEASED'`. Lệnh tạo hold đến muộn với cùng `transaction_id` vi phạm `uq_holds_transaction`, đọc lại thấy `RELEASED`, và không trừ tiền.
- Tạo hold: trong một transaction, `INSERT` hold với `ON CONFLICT (transaction_id) DO NOTHING` trước; 0 hàng thì trả hold đã có. Sau đó mới chạy câu `UPDATE accounts` có điều kiện; câu này thất bại thì rollback cả `INSERT`.

### 3.3. `entries`

| Cột | Kiểu | Null | Mặc định | Ghi chú |
|---|---|---|---|---|
| `id` | `uuid` | không | `gen_random_uuid()` | PK |
| `account_id` | `uuid` | không | | FK `accounts.id` |
| `type` | `entry_type` | không | | |
| `amount` | `bigint` | không | | Luôn dương; hướng tiền suy ra từ `type` |
| `balance_after` | `bigint` | không | | `balance` của tài khoản ngay sau entry này |
| `reference_id` | `uuid` | không | | Id giao dịch (`DEBIT`, `CREDIT`) hoặc id phiếu quầy (`DEPOSIT`, `WITHDRAWAL`) |
| `description` | `varchar(140)` | có | | Nội dung chuyển tiền, hoặc mô tả hóa đơn từ hold |
| `created_at` | `timestamptz` | không | `now()` | |

| Index, ràng buộc | Phục vụ |
|---|---|
| `uq_entries_ref` UNIQUE (`reference_id`, `account_id`, `type`) | Idempotency của chuyển tiền và capture: gọi lại không tạo entry thứ hai |
| `ix_entries_account_time` (`account_id`, `created_at` DESC) | Sao kê phân trang, mới nhất trước |
| `ck_entries_amount` CHECK (`amount > 0 AND balance_after >= 0`) | |

- Entry chỉ được thêm, không bao giờ sửa hay xóa.

### 3.4. `cash_operations`

| Cột | Kiểu | Null | Mặc định | Ghi chú |
|---|---|---|---|---|
| `id` | `uuid` | không | `gen_random_uuid()` | PK. Là `reference_id` của entry tương ứng |
| `staff_id` | `uuid` | không | | Id nhân viên thực hiện |
| `idempotency_key` | `varchar(64)` | không | | Header `Idempotency-Key` |
| `request_hash` | `char(64)` | không | | SHA-256 của body request, để phát hiện cùng khóa khác nội dung |
| `type` | `cash_operation_type` | không | | |
| `account_id` | `uuid` | không | | FK `accounts.id` |
| `amount` | `bigint` | không | | CHECK `amount > 0` |
| `note` | `varchar(140)` | có | | Ghi chú của nhân viên |
| `created_at` | `timestamptz` | không | `now()` | |

| Index, ràng buộc | Phục vụ |
|---|---|
| `uq_cash_ops_idem` UNIQUE (`staff_id`, `idempotency_key`) | FR-ACC-15 |
| `ix_cash_ops_account` (`account_id`, `created_at` DESC) | Tra cứu của nhân viên, đối chiếu NFR-01 và NFR-14 |

### 3.5. `beneficiaries`

| Cột | Kiểu | Null | Mặc định | Ghi chú |
|---|---|---|---|---|
| `id` | `uuid` | không | `gen_random_uuid()` | PK |
| `user_id` | `uuid` | không | | Khách hàng sở hữu danh sách |
| `account_id` | `uuid` | không | | FK `accounts.id`. Dùng để hiện trạng thái tài khoản người nhận |
| `account_number` | `char(10)` | không | | Bản sao để ràng buộc unique không cần join |
| `nickname` | `varchar(50)` | không | | |
| `created_at` | `timestamptz` | không | `now()` | |

| Index, ràng buộc | Phục vụ |
|---|---|
| `uq_beneficiaries_user_number` UNIQUE (`user_id`, `account_number`) | 409 `ALREADY_EXISTS` |
| `ix_beneficiaries_user` (`user_id`, `created_at`) | Danh sách người nhận |

- Tên đã che không lưu; lúc đọc join `accounts` và che `owner_name` bằng hàm `maskName` của Account Service.
- Giới hạn 20 người nhận dùng cùng cách khóa với giới hạn tài khoản: `pg_advisory_xact_lock(2, hashtext($userId))`.

### 3.6. Quy tắc che tên

`maskName("Nguyễn Văn An")` trả `NGUYEN V*** A`: bỏ dấu, viết hoa; giữ nguyên từ đầu; các từ giữa giữ chữ cái đầu và thêm `***`; từ cuối chỉ giữ chữ cái đầu. Tên hai từ `Lê An` thành `LE A`.

## 4. Transaction Service - `transaction_db`

```mermaid
erDiagram
    transactions ||--|{ transaction_status_history : "chuyển trạng thái"
    transactions {
        uuid id PK
        uuid user_id
        varchar idempotency_key
        char request_hash
        txn_kind kind
        txn_status status
        txn_failure_reason failure_reason
        bigint amount
        uuid from_account_id
        char from_account_number
        char to_account_number
        uuid to_account_id
        uuid to_user_id
        varchar to_masked_name
        varchar biller_code
        varchar bill_code
        varchar description
        timestamptz created_at
        timestamptz updated_at
        timestamptz completed_at
    }
    transaction_status_history {
        bigint id PK
        uuid transaction_id FK
        txn_status from_status
        txn_status to_status
        varchar actor
        varchar note
        timestamptz created_at
    }
```

Enum: `txn_kind` = `TRANSFER`, `BILL_PAYMENT`. `txn_status` = `PENDING`, `FUNDS_HELD`, `PAYMENT_CONFIRMED`, `COMPENSATING`, `COMPLETED`, `FAILED`. `txn_failure_reason` = danh sách ở `srs.md` mục 5.3.

### 4.1. `transactions`

| Cột | Kiểu | Null | Mặc định | Ghi chú |
|---|---|---|---|---|
| `id` | `uuid` | không | `gen_random_uuid()` | PK. Là `transactionId` truyền sang Account và Payment |
| `user_id` | `uuid` | không | | Khách hàng tạo giao dịch |
| `idempotency_key` | `varchar(64)` | không | | |
| `request_hash` | `char(64)` | không | | SHA-256 của body request đã sắp xếp khóa |
| `kind` | `txn_kind` | không | | |
| `status` | `txn_status` | không | `'PENDING'` | |
| `failure_reason` | `txn_failure_reason` | có | | Chỉ khác null khi `FAILED` |
| `amount` | `bigint` | không | | |
| `from_account_id` | `uuid` | không | | |
| `from_account_number` | `char(10)` | có | | Điền từ phản hồi của Account; dùng cho biên lai và sự kiện |
| `to_account_number` | `char(10)` | có | | `TRANSFER`: số tài khoản khách hàng nhập |
| `to_account_id` | `uuid` | có | | `TRANSFER`: điền từ phản hồi của Account |
| `to_user_id` | `uuid` | có | | `TRANSFER`: chủ tài khoản đích, cho sự kiện |
| `to_masked_name` | `varchar(100)` | có | | `TRANSFER`: tên đã che, cho biên lai |
| `biller_code` | `varchar(10)` | có | | `BILL_PAYMENT` |
| `bill_code` | `varchar(20)` | có | | `BILL_PAYMENT` |
| `description` | `varchar(140)` | có | | Nội dung chuyển tiền |
| `created_at` | `timestamptz` | không | `now()` | |
| `updated_at` | `timestamptz` | không | `now()` | Cập nhật ở mỗi lần đổi trạng thái; `RecoveryJob` dựa vào cột này |
| `completed_at` | `timestamptz` | có | | Thời điểm tới trạng thái cuối |

| Index, ràng buộc | Phục vụ |
|---|---|
| `uq_transactions_idem` UNIQUE (`user_id`, `idempotency_key`) | FR-TXN-04 |
| `ix_transactions_user_time` (`user_id`, `created_at` DESC) | Lịch sử giao dịch của khách hàng, 5 giao dịch gần nhất trên dashboard |
| `ix_transactions_created` (`created_at` DESC) | Tra cứu toàn hệ thống của nhân viên |
| `ix_transactions_unfinished` (`updated_at`) WHERE `status NOT IN ('COMPLETED', 'FAILED')` | `RecoveryJob`. Index chỉ chứa giao dịch chưa kết thúc nên luôn nhỏ |
| `ck_transactions_amount` CHECK (`amount BETWEEN 1000 AND 50000000`) | FR-TXN-03 |
| `ck_transactions_kind` CHECK (`(kind = 'TRANSFER' AND to_account_number IS NOT NULL AND biller_code IS NULL) OR (kind = 'BILL_PAYMENT' AND biller_code IS NOT NULL AND bill_code IS NOT NULL AND to_account_number IS NULL)`) | Mỗi loại giao dịch có đúng bộ cột của nó |
| `ck_transactions_failure` CHECK (`(status = 'FAILED') = (failure_reason IS NOT NULL)`) | |

Tạo giao dịch có idempotency:

```sql
INSERT INTO transactions (user_id, idempotency_key, request_hash, kind, amount, from_account_id, ...)
VALUES ($userId, $key, $hash, $kind, $amount, $fromAccountId, ...)
ON CONFLICT (user_id, idempotency_key) DO NOTHING
RETURNING id;
```

- 0 hàng: đọc giao dịch đã có theo (`user_id`, `idempotency_key`). `request_hash` khác thì trả 409 `IDEMPOTENCY_CONFLICT`, giống thì trả giao dịch đó.

`RecoveryJob` nhặt việc:

```sql
SELECT id FROM transactions
WHERE status NOT IN ('COMPLETED', 'FAILED')
  AND updated_at < now() - interval '60 seconds'
ORDER BY updated_at
LIMIT 50;
```

- Một lần xử lý thất bại không đổi trạng thái nên không đổi `updated_at`; giao dịch đó được nhặt lại ở lần chạy 30 giây sau.
- Đổi trạng thái dùng `UPDATE ... WHERE id = $id AND status = $from` (`architecture.md` 8.3), kèm `INSERT` một dòng lịch sử trong cùng transaction.

### 4.2. `transaction_status_history`

| Cột | Kiểu | Null | Mặc định | Ghi chú |
|---|---|---|---|---|
| `id` | `bigint` | không | identity | PK |
| `transaction_id` | `uuid` | không | | FK `transactions.id` |
| `from_status` | `txn_status` | có | | Null ở dòng tạo giao dịch |
| `to_status` | `txn_status` | không | | |
| `actor` | `varchar(20)` | không | | `REQUEST` hoặc `RECOVERY_JOB` |
| `note` | `varchar(200)` | có | | Mã lỗi từ service khác, ví dụ `PAYMENT_DECLINED`, hoặc `timeout` |
| `created_at` | `timestamptz` | không | `now()` | |

| Index | Phục vụ |
|---|---|
| `ix_txn_history_txn` (`transaction_id`, `id`) | Lịch sử trạng thái ở màn hình giám sát của nhân viên (FR-TXN-12) |

## 5. Payment Service - `payment_db`

```mermaid
erDiagram
    billers ||--o{ bills : "phát hành"
    billers ||--o{ saved_bills : "được lưu"
    bills |o--o{ payments : "được trả"
    billers {
        varchar code PK
        varchar name
        biller_category category
    }
    bills {
        uuid id PK
        varchar biller_code FK
        varchar bill_code
        varchar customer_code
        varchar customer_name
        char period
        bigint amount
        bill_status status
        timestamptz paid_at
        timestamptz created_at
    }
    payments {
        uuid id PK
        uuid transaction_id UK
        uuid bill_id FK
        bigint amount
        payment_status status
        varchar decline_reason
        varchar provider_ref
        timestamptz created_at
    }
    saved_bills {
        uuid id PK
        uuid user_id
        varchar biller_code FK
        varchar customer_code
        varchar nickname
        timestamptz created_at
    }
```

Enum: `biller_category` = `ELECTRICITY`, `WATER`, `INTERNET`. `bill_status` = `UNPAID`, `PAID`. `payment_status` = `SUCCEEDED`, `DECLINED`, `CANCELLED`.

### 5.1. `billers`

| Cột | Kiểu | Null | Ghi chú |
|---|---|---|---|
| `code` | `varchar(10)` | không | PK: `EVN`, `WATER`, `VNPT` |
| `name` | `varchar(100)` | không | |
| `category` | `biller_category` | không | |

### 5.2. `bills`

| Cột | Kiểu | Null | Mặc định | Ghi chú |
|---|---|---|---|---|
| `id` | `uuid` | không | `gen_random_uuid()` | PK |
| `biller_code` | `varchar(10)` | không | | FK `billers.code` |
| `bill_code` | `varchar(20)` | không | | Mã hóa đơn |
| `customer_code` | `varchar(20)` | không | | Mã khách hàng tại biller. Tiền tố `FAIL`, `SLOW` điều khiển provider giả lập (FR-PAY-05) |
| `customer_name` | `varchar(100)` | không | | Tên khách hàng tại biller |
| `period` | `char(7)` | không | | Kỳ hóa đơn `YYYY-MM` |
| `amount` | `bigint` | không | | CHECK `amount > 0` |
| `status` | `bill_status` | không | `'UNPAID'` | |
| `paid_at` | `timestamptz` | có | | |
| `created_at` | `timestamptz` | không | `now()` | |

| Index, ràng buộc | Phục vụ |
|---|---|
| `uq_bills_code` UNIQUE (`biller_code`, `bill_code`) | Thanh toán tìm hóa đơn theo mã |
| `ix_bills_customer` (`biller_code`, `customer_code`, `period` DESC) | Tra cứu hóa đơn theo mã khách hàng (FR-PAY-02), đếm hóa đơn chưa trả của hóa đơn đã lưu |

### 5.3. `payments`

| Cột | Kiểu | Null | Mặc định | Ghi chú |
|---|---|---|---|---|
| `id` | `uuid` | không | `gen_random_uuid()` | PK |
| `transaction_id` | `uuid` | không | | Unique |
| `bill_id` | `uuid` | có | | FK `bills.id`. Null khi hóa đơn không tồn tại hoặc ở bản ghi `CANCELLED` do `resolve` tạo |
| `amount` | `bigint` | có | | Null ở bản ghi `CANCELLED` |
| `status` | `payment_status` | không | | |
| `decline_reason` | `varchar(30)` | có | | `PAYMENT_DECLINED`, `BILL_ALREADY_PAID`, `BILL_NOT_FOUND`, `AMOUNT_MISMATCH` khi `DECLINED` |
| `provider_ref` | `varchar(40)` | có | | Mã tham chiếu provider trả về khi `SUCCEEDED` |
| `created_at` | `timestamptz` | không | `now()` | |

| Index, ràng buộc | Phục vụ |
|---|---|
| `uq_payments_transaction` UNIQUE (`transaction_id`) | Idempotency; phân xử giữa thanh toán và `resolve` (ADR-10) |
| `ix_payments_bill` (`bill_id`) | Đối chiếu NFR-14 |

Thanh toán chạy trong một transaction database:

1. `SELECT ... FROM bills WHERE biller_code = $b AND bill_code = $c FOR UPDATE`.
2. Kiểm tra `UNPAID` và số tiền, gọi provider giả lập (cùng tiến trình, có thể chờ 10 giây với mã `SLOW`).
3. `INSERT` payment `SUCCEEDED` hoặc `DECLINED`; nếu `SUCCEEDED` thì `UPDATE bills SET status = 'PAID', paid_at = now()`.
4. `COMMIT`. Nếu bước 3 vi phạm `uq_payments_transaction` (đã có bản ghi, ví dụ `CANCELLED` do `resolve`), rollback và trả bản ghi đã có.

- Bước 1 khóa hàng hóa đơn tới khi commit, nên hai lệnh thanh toán cùng một hóa đơn chạy lần lượt; lệnh sau thấy `PAID` (FR-PAY-04).
- Lỗi nghiệp vụ (`BILL_NOT_FOUND`, `AMOUNT_MISMATCH`, `BILL_ALREADY_PAID`, provider từ chối) vẫn ghi một bản ghi `DECLINED`, để gọi lại cùng `transactionId` trả đúng lỗi lần đầu thay vì kiểm tra lại trên dữ liệu đã thay đổi.

### 5.4. `saved_bills`

| Cột | Kiểu | Null | Mặc định | Ghi chú |
|---|---|---|---|---|
| `id` | `uuid` | không | `gen_random_uuid()` | PK |
| `user_id` | `uuid` | không | | |
| `biller_code` | `varchar(10)` | không | | FK `billers.code` |
| `customer_code` | `varchar(20)` | không | | |
| `nickname` | `varchar(50)` | không | | |
| `created_at` | `timestamptz` | không | `now()` | |

| Index, ràng buộc | Phục vụ |
|---|---|
| `uq_saved_bills` UNIQUE (`user_id`, `biller_code`, `customer_code`) | 409 `ALREADY_EXISTS` |
| `ix_saved_bills_user` (`user_id`, `created_at`) | Danh sách hóa đơn đã lưu |

- Giới hạn 10 mục khóa bằng `pg_advisory_xact_lock(3, hashtext($userId))` trước khi đếm.

## 6. Report Service - `report_db`

```mermaid
erDiagram
    summary_days ||--o{ daily_summaries : "gồm"
    activity_records {
        bigint id PK
        uuid event_id UK
        activity_kind kind
        activity_status status
        bigint amount
        uuid user_id
        uuid account_id
        char account_number
        uuid counterparty_user_id
        uuid counterparty_account_id
        char counterparty_account_number
        varchar biller_code
        varchar bill_code
        varchar failure_reason
        uuid transaction_id
        uuid cash_operation_id
        timestamptz occurred_at
        date local_date
        timestamptz recorded_at
    }
    summary_days {
        date local_date PK
        summary_state state
        timestamptz computed_at
    }
    daily_summaries {
        bigint id PK
        date local_date FK
        activity_kind kind
        activity_status status
        varchar failure_reason
        varchar biller_code
        int tx_count
        bigint total_amount
    }
```

Enum: `activity_kind` = `TRANSFER`, `BILL_PAYMENT`, `DEPOSIT`, `WITHDRAWAL`. `activity_status` = `COMPLETED`, `FAILED`. `summary_state` = `STALE`, `FRESH`.

### 6.1. `activity_records`

Một hàng cho mỗi sự kiện. Bảng chỉ được thêm.

| Cột | Kiểu | Null | Ghi chú |
|---|---|---|---|
| `id` | `bigint` identity | không | PK. Thứ tự ghi nhận |
| `event_id` | `uuid` | không | Unique, chống xử lý trùng (FR-RPT-02) |
| `kind` | `activity_kind` | không | |
| `status` | `activity_status` | không | Sự kiện `account.*` luôn `COMPLETED` |
| `amount` | `bigint` | không | |
| `user_id` | `uuid` | không | Người khởi tạo giao dịch, hoặc chủ tài khoản với nạp, rút |
| `account_id` | `uuid` | không | Tài khoản nguồn, hoặc tài khoản được nạp, rút |
| `account_number` | `char(10)` | có | Null nếu giao dịch thất bại trước khi Account trả số tài khoản |
| `counterparty_user_id` | `uuid` | có | `TRANSFER`: chủ tài khoản đích |
| `counterparty_account_id` | `uuid` | có | `TRANSFER`: tài khoản đích |
| `counterparty_account_number` | `char(10)` | có | `TRANSFER`: số tài khoản đích, hiện ở cột đối tác của báo cáo |
| `biller_code` | `varchar(10)` | có | `BILL_PAYMENT` |
| `bill_code` | `varchar(20)` | có | `BILL_PAYMENT` |
| `failure_reason` | `varchar(30)` | có | Khi `FAILED` |
| `transaction_id` | `uuid` | có | Sự kiện `transaction.*` |
| `cash_operation_id` | `uuid` | có | Sự kiện `account.*` |
| `occurred_at` | `timestamptz` | không | Lấy từ sự kiện, không phải lúc nhận |
| `local_date` | `date` | không | Ngày theo giờ Việt Nam của `occurred_at`, do `ActivityRecorder` tính lúc ghi |
| `recorded_at` | `timestamptz` | không | `now()` lúc ghi |

| Index, ràng buộc | Phục vụ |
|---|---|
| `uq_activity_event` UNIQUE (`event_id`) | FR-RPT-02 |
| `ix_activity_user_date` (`user_id`, `local_date`) | Tiền ra, nạp, rút của khách hàng trong tháng |
| `ix_activity_cp_user_date` (`counterparty_user_id`, `local_date`) WHERE `counterparty_user_id IS NOT NULL` | Tiền nhận của khách hàng trong tháng |
| `ix_activity_account_date` (`account_id`, `local_date`) | Báo cáo lọc theo tài khoản, xuất báo cáo giao dịch |
| `ix_activity_cp_account_date` (`counterparty_account_id`, `local_date`) WHERE `counterparty_account_id IS NOT NULL` | Như trên, phía nhận |
| `ix_activity_date_kind` (`local_date`, `kind`) | Báo cáo ngày tính trực tiếp, `SummaryJob` |
| `ix_activity_occurred` (`occurred_at`) | `dataAsOf` = `MAX(occurred_at)` |

Ánh xạ sự kiện sang cột (hợp đồng sự kiện ở `api-design.md` mục 6):

| Cột | `transaction.*`, `TRANSFER` | `transaction.*`, `BILL_PAYMENT` | `account.deposited` | `account.withdrawn` |
|---|---|---|---|---|
| `kind` | `TRANSFER` | `BILL_PAYMENT` | `DEPOSIT` | `WITHDRAWAL` |
| `status` | theo routing key | theo routing key | `COMPLETED` | `COMPLETED` |
| `user_id` | `userId` | `userId` | `userId` | `userId` |
| `account_id`, `account_number` | `fromAccountId`, `fromAccountNumber` | `fromAccountId`, `fromAccountNumber` | `accountId`, `accountNumber` | `accountId`, `accountNumber` |
| `counterparty_*` | `toUserId`, `toAccountId`, `toAccountNumber` | null | null | null |
| `biller_code`, `bill_code` | null | `billerCode`, `billCode` | null | null |
| `transaction_id`, `cash_operation_id` | `transactionId`, null | `transactionId`, null | null, `cashOperationId` | null, `cashOperationId` |

Ghi nhận một sự kiện:

```sql
BEGIN;
INSERT INTO activity_records (event_id, kind, status, amount, ..., occurred_at, local_date)
VALUES (...)
ON CONFLICT (event_id) DO NOTHING;
-- 0 hàng: sự kiện trùng, COMMIT và ack, bỏ qua câu dưới
INSERT INTO summary_days (local_date, state) VALUES ($localDate, 'STALE')
ON CONFLICT (local_date) DO UPDATE SET state = 'STALE';
COMMIT;
```

- Mọi sự kiện đều đánh dấu ngày của nó là `STALE`, kể cả ngày hôm nay. `SummaryJob` chỉ lấy ngày `STALE` đã kết thúc, nên "ngày chưa có bản tổng hợp" và "ngày có sự kiện đến muộn" (UC-27) được xử lý cùng một cách. Ngày không có sự kiện nào không có hàng trong `summary_days`, và báo cáo coi ngày đó bằng 0.

### 6.2. `summary_days`

| Cột | Kiểu | Null | Mặc định | Ghi chú |
|---|---|---|---|---|
| `local_date` | `date` | không | | PK |
| `state` | `summary_state` | không | `'STALE'` | `FRESH`: hàng `daily_summaries` của ngày này khớp `activity_records` |
| `computed_at` | `timestamptz` | có | | Lần tổng hợp gần nhất |

### 6.3. `daily_summaries`

| Cột | Kiểu | Null | Ghi chú |
|---|---|---|---|
| `id` | `bigint` identity | không | PK |
| `local_date` | `date` | không | FK `summary_days.local_date` |
| `kind` | `activity_kind` | không | |
| `status` | `activity_status` | không | |
| `failure_reason` | `varchar(30)` | có | Phân bố lý do thất bại (FR-RPT-05) |
| `biller_code` | `varchar(10)` | có | Báo cáo thu hộ theo biller (FR-RPT-06) |
| `tx_count` | `int` | không | |
| `total_amount` | `bigint` | không | |

| Index, ràng buộc | Phục vụ |
|---|---|
| `uq_daily_summaries` UNIQUE NULLS NOT DISTINCT (`local_date`, `kind`, `status`, `failure_reason`, `biller_code`) | Mỗi nhóm một hàng. `NULLS NOT DISTINCT` cần PostgreSQL 15 trở lên; image dùng bản 16 |

`SummaryJob` tổng hợp một ngày:

```sql
BEGIN;
INSERT INTO summary_days (local_date, state, computed_at) VALUES ($d, 'FRESH', now())
ON CONFLICT (local_date) DO UPDATE SET state = 'FRESH', computed_at = now();
DELETE FROM daily_summaries WHERE local_date = $d;
INSERT INTO daily_summaries (local_date, kind, status, failure_reason, biller_code, tx_count, total_amount)
SELECT local_date, kind, status, failure_reason, biller_code, COUNT(*), SUM(amount)
FROM activity_records
WHERE local_date = $d
GROUP BY local_date, kind, status, failure_reason, biller_code;
COMMIT;
```

- Câu đầu tiên khóa hàng `summary_days` của ngày đó trước khi đọc `activity_records`. Một sự kiện đến muộn cùng lúc phải chờ khóa này ở câu đánh dấu `STALE` của nó, rồi đánh dấu lại `STALE` sau khi job commit, nên không có sự kiện nào bị bỏ sót mà ngày vẫn ở `FRESH`.
- Danh sách ngày cần tổng hợp: `SELECT local_date FROM summary_days WHERE state = 'STALE' AND local_date < $todayLocal`.

### 6.4. Truy vấn báo cáo tháng

Tiền vào và tiền ra của khách hàng `$me` trong tháng, không lọc tài khoản (UC-23):

```sql
SELECT kind, SUM(amount) AS total, COUNT(*) AS cnt
FROM activity_records
WHERE status = 'COMPLETED'
  AND local_date BETWEEN $firstDay AND $lastDay
  AND (
        (kind = 'TRANSFER' AND counterparty_user_id = $me AND user_id <> $me)
     OR (kind = 'DEPOSIT' AND user_id = $me)
  )
GROUP BY kind;                                   -- tiền vào

SELECT kind, biller_code, SUM(amount) AS total, COUNT(*) AS cnt
FROM activity_records
WHERE status = 'COMPLETED'
  AND local_date BETWEEN $firstDay AND $lastDay
  AND user_id = $me
  AND (kind <> 'TRANSFER' OR counterparty_user_id IS DISTINCT FROM $me)
  AND kind IN ('TRANSFER', 'BILL_PAYMENT', 'WITHDRAWAL')
GROUP BY kind, biller_code;                      -- tiền ra
```

Khi lọc theo tài khoản `$acc`, điều kiện tiền vào thành `(kind = 'TRANSFER' AND counterparty_account_id = $acc AND counterparty_user_id = $me) OR (kind = 'DEPOSIT' AND account_id = $acc AND user_id = $me)`, điều kiện tiền ra thành `account_id = $acc AND user_id = $me`. Chuyển tiền giữa hai tài khoản của mình được tính khi có lọc.

- Report không có bảng tài khoản nên không kiểm tra được `$acc` thuộc về ai. Mọi điều kiện theo tài khoản luôn đi kèm điều kiện theo `$me`, nên truyền id tài khoản của người khác chỉ cho ra báo cáo rỗng, không lộ dữ liệu (NFR-08).

## 7. Dữ liệu seed

Id cố định của người dùng seed viết cứng trong seed của cả Identity và Account (giá trị ở bảng dưới), để hai bên khớp nhau mà không gọi nhau.

| Người dùng | Email | Mật khẩu | Vai trò | Id |
|---|---|---|---|---|
| Lê Minh Quân | `staff@minibank.local` | `Staff@123` | `STAFF` | `00000000-0000-4000-8000-000000000001` |
| Nguyễn Văn An | `an@minibank.local` | `Customer@123` | `CUSTOMER` | `00000000-0000-4000-8000-000000000002` |
| Trần Thị Bình | `binh@minibank.local` | `Customer@123` | `CUSTOMER` | `00000000-0000-4000-8000-000000000003` |

| Tài khoản | Chủ | Số dư ban đầu | Dùng cho |
|---|---|---|---|
| `1000000001` | Nguyễn Văn An | 5.000.000 | Chuyển tiền, thanh toán hóa đơn |
| `1000000002` | Trần Thị Bình | 1.000.000 | NFR-02: 20 lệnh 100.000 song song |

- Số dư ban đầu được tạo bằng phiếu quầy `DEPOSIT` của nhân viên seed và entry tương ứng, không ghi thẳng vào `balance`. Account phát `account.deposited` cho các phiếu này, để công thức của NFR-01 và đối chiếu NFR-14 đúng ngay từ đầu.
- Seed chỉ chạy khi bảng rỗng.

| Biller | Mã khách hàng | Tên tại biller | Hóa đơn |
|---|---|---|---|
| `EVN` Điện lực | `PE0100123` | Nguyễn Văn An | `EVN2610001` kỳ 2026-10, 412.000, `PAID`; `EVN2611001` kỳ 2026-11, 450.000, `UNPAID` |
| `EVN` Điện lực | `FAIL001` | Khách hàng thử lỗi | `EVN2611901` kỳ 2026-11, 300.000, `UNPAID` |
| `EVN` Điện lực | `SLOW001` | Khách hàng thử chậm | `EVN2611902` kỳ 2026-11, 250.000, `UNPAID` |
| `WATER` Cấp nước | `NC0200456` | Nguyễn Văn An | `WAT2611001` kỳ 2026-11, 120.000, `UNPAID` |
| `VNPT` Internet | `VN0300789` | Trần Thị Bình | `VNP2611001` kỳ 2026-11, 220.000, `UNPAID` |

- Hóa đơn `FAIL` và `SLOW` dùng lại được: demo xong có thể chạy `docker compose down -v` rồi `up` để về dữ liệu seed.
