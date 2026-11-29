# Thiết kế API - MiniBank

Tài liệu mô tả hợp đồng API công khai qua API Gateway, API nội bộ giữa các service, và hợp đồng sự kiện RabbitMQ. Schema database ở `database-design.md`; danh sách route theo vai trò ở `../srs.md` mục 8.2.

## 1. Quy ước chung

### 1.1. Đường dẫn và header

- Frontend gọi `http://localhost:3000/api/...`. Gateway bỏ tiền tố `/api` khi chuyển tiếp, service nhận `/auth/login`, `/accounts`.
- Bảng route trong tài liệu này viết đường dẫn không có `/api`.

| Header | Chiều | Nội dung |
|---|---|---|
| `Authorization: Bearer <accessToken>` | Client tới Gateway | Mọi route trừ đăng ký, đăng nhập, làm mới phiên |
| `Idempotency-Key` | Client tới Gateway tới service | UUID v4, tối đa 64 ký tự. Bắt buộc ở route có đánh dấu trong bảng. Thiếu thì 400 `VALIDATION_ERROR` |
| `X-Request-Id` | Mọi chiều | Gateway nhận từ client hoặc tự sinh UUID; chuyển xuống mọi lời gọi nội bộ và trả lại trong phản hồi |
| `X-User-Id` | Gateway tới service | `sub` của access token |
| `X-User-Role` | Gateway tới service | `CUSTOMER` hoặc `STAFF` |
| `X-User-Name` | Gateway tới service | `name` của access token, mã hóa `encodeURIComponent` vì header HTTP không chứa được ký tự tiếng Việt |
| `Idempotent-Replayed: true` | Service tới client | Có khi phản hồi là kết quả của một request trước với cùng `Idempotency-Key` |

- Gateway xóa mọi header `X-User-*` do client gửi trước khi gắn lại từ token (FR-GW-03).

### 1.2. Định dạng dữ liệu

| Loại | Định dạng | Ví dụ |
|---|---|---|
| Id | UUID chuỗi | `"c41e5a8e-..."` |
| Tiền | Số nguyên VND, kiểu `number` trong JSON | `350000` |
| Thời điểm | ISO 8601 UTC có `Z` | `"2026-11-17T08:30:00.000Z"` |
| Ngày báo cáo | `YYYY-MM-DD` theo giờ Việt Nam | `"2026-11-17"` |
| Tháng | `YYYY-MM` theo giờ Việt Nam | `"2026-11"` |
| Số tài khoản | Chuỗi 10 chữ số | `"1000000001"` |

### 1.3. Phân trang

- Query: `page` (bắt đầu từ 1, mặc định 1), `pageSize` (mặc định 20, tối đa 100).
- Phản hồi: `Page<T>` = `{ items: T[]; page: number; pageSize: number; total: number }`.

### 1.4. Lỗi

Định dạng và danh sách mã ở `srs.md` mục 8.3. Lỗi `VALIDATION_ERROR` có thêm `details`:

```json
{
  "code": "VALIDATION_ERROR",
  "message": "Du lieu khong hop le",
  "requestId": "3f1c...",
  "details": [{ "field": "amount", "message": "amount must be a positive integer" }]
}
```

| HTTP | Khi nào | Mã |
|---|---|---|
| 400 | Thiếu trường, sai kiểu, sai định dạng, thiếu `Idempotency-Key` | `VALIDATION_ERROR` |
| 401 | Không có token, token sai, token hết hạn, đăng nhập sai | `UNAUTHORIZED`, `SESSION_EXPIRED` |
| 403 | Sai vai trò, người dùng bị vô hiệu hóa | `FORBIDDEN`, `USER_DISABLED` |
| 404 | Tài nguyên không tồn tại hoặc thuộc người khác | `NOT_FOUND`, `ACCOUNT_NOT_FOUND`, `BILL_NOT_FOUND` |
| 409 | Trùng dữ liệu, khóa idempotency dùng lại với nội dung khác | `ALREADY_EXISTS`, `IDEMPOTENCY_CONFLICT` |
| 422 | Request đúng định dạng nhưng vi phạm quy tắc nghiệp vụ | `LIMIT_EXCEEDED`, `ACCOUNT_LIMIT_REACHED`, `ACCOUNT_NOT_EMPTY`, `INVALID_PASSWORD`, các lý do thất bại giao dịch |
| 429 | Vượt giới hạn tần suất | `RATE_LIMITED` |
| 503 | Service phía sau không phản hồi hoặc từ chối kết nối | `SERVICE_UNAVAILABLE` |

- Tài nguyên của người khác trả 404 thay vì 403, để không xác nhận được nó tồn tại (NFR-08).
- Riêng tạo giao dịch: lỗi do service khác quyết định không trả 4xx mà trả 201 kèm giao dịch `FAILED` (FR-TXN-11).

## 2. Kiểu dữ liệu dùng chung

Các kiểu dưới đây là hợp đồng; mỗi service và frontend tự khai báo bản của mình khớp với nó, không có thư viện mã chung. Ràng buộc kiểm tra ghi ở chú thích; backend kiểm tra bằng `class-validator`.

### 2.1. Identity

```ts
type Role = 'CUSTOMER' | 'STAFF';
type UserStatus = 'ACTIVE' | 'DISABLED';

interface UserDto {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  role: Role;
  status: UserStatus;
  createdAt: string;
}

interface TokenPairDto {
  accessToken: string;   // JWT HS256, payload { sub, role, name, iat, exp }
  refreshToken: string;  // chuỗi ngẫu nhiên, không phải JWT
  expiresIn: number;     // giây, 900
  user: UserDto;
}

interface RegisterRequest {
  email: string;         // email hợp lệ, tối đa 255
  password: string;      // 8 đến 72 ký tự (giới hạn của bcrypt)
  fullName: string;      // 1 đến 100 ký tự
  phone: string;         // ^0\d{9}$
}
interface LoginRequest { email: string; password: string }
interface RefreshRequest { refreshToken: string }
interface ChangePasswordRequest { currentPassword: string; newPassword: string }  // newPassword 8-72, khác currentPassword
interface UpdateProfileRequest { phone: string }
interface UpdateUserStatusRequest { status: UserStatus }
```

### 2.2. Account

```ts
type AccountStatus = 'ACTIVE' | 'FROZEN' | 'CLOSED';
type EntryType = 'DEBIT' | 'CREDIT' | 'DEPOSIT' | 'WITHDRAWAL';
type CashOperationType = 'DEPOSIT' | 'WITHDRAWAL';

interface AccountDto {
  id: string;
  accountNumber: string;
  ownerId: string;
  ownerName: string;
  status: AccountStatus;
  balance: number;
  availableBalance: number;
  createdAt: string;
  closedAt: string | null;
}

interface AccountDetailDto extends AccountDto {
  activeHolds: { transactionId: string; amount: number; createdAt: string }[];
}

interface EntryDto {
  id: string;
  type: EntryType;
  amount: number;
  balanceAfter: number;
  referenceId: string;   // id giao dịch hoặc id phiếu quầy
  description: string | null;
  createdAt: string;
}

interface AccountLookupDto {
  accountNumber: string;
  maskedName: string;    // NGUYEN V*** A
  status: AccountStatus;
}

interface CashOperationDto {
  id: string;
  type: CashOperationType;
  accountId: string;
  accountNumber: string;
  amount: number;
  balanceAfter: number;
  staffId: string;
  note: string | null;
  createdAt: string;
}

interface BeneficiaryDto {
  id: string;
  accountNumber: string;
  maskedName: string;
  nickname: string;
  accountStatus: AccountStatus;   // CLOSED thì frontend hiển thị đã đóng
  createdAt: string;
}

interface CashOperationRequest { accountNumber: string; amount: number; note?: string }  // amount nguyên dương; note tối đa 140
interface UpdateAccountStatusRequest { status: 'ACTIVE' | 'FROZEN' }
interface CreateBeneficiaryRequest { accountNumber: string; nickname: string }          // nickname 1-50
interface UpdateBeneficiaryRequest { nickname: string }
```

### 2.3. Transaction

```ts
type TxnKind = 'TRANSFER' | 'BILL_PAYMENT';
type TxnStatus = 'PENDING' | 'FUNDS_HELD' | 'PAYMENT_CONFIRMED' | 'COMPENSATING' | 'COMPLETED' | 'FAILED';
type FailureReason =
  | 'INSUFFICIENT_FUNDS' | 'ACCOUNT_NOT_FOUND' | 'ACCOUNT_FROZEN' | 'ACCOUNT_CLOSED'
  | 'SAME_ACCOUNT' | 'AMOUNT_MISMATCH' | 'BILL_NOT_FOUND' | 'BILL_ALREADY_PAID'
  | 'PAYMENT_DECLINED' | 'PAYMENT_UNAVAILABLE' | 'TIMEOUT_CANCELLED';

interface TransactionDto {
  id: string;
  kind: TxnKind;
  status: TxnStatus;
  failureReason: FailureReason | null;
  amount: number;
  fromAccountId: string;
  fromAccountNumber: string | null;
  toAccountNumber: string | null;   // TRANSFER
  toMaskedName: string | null;      // TRANSFER
  billerCode: string | null;        // BILL_PAYMENT
  billCode: string | null;          // BILL_PAYMENT
  description: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

interface StaffTransactionDto extends TransactionDto {
  userId: string;
}

interface TransactionDetailForStaffDto extends StaffTransactionDto {
  history: { fromStatus: TxnStatus | null; toStatus: TxnStatus; actor: 'REQUEST' | 'RECOVERY_JOB'; note: string | null; createdAt: string }[];
}

interface CreateTransferRequest {
  fromAccountId: string;
  toAccountNumber: string;   // 10 chữ số
  amount: number;            // nguyên dương; hạn mức kiểm tra riêng, trả 422 LIMIT_EXCEEDED
  description?: string;      // tối đa 140
}

interface CreateBillPaymentRequest {
  fromAccountId: string;
  billerCode: string;
  billCode: string;
  amount: number;
}
```

### 2.4. Payment

```ts
type BillerCategory = 'ELECTRICITY' | 'WATER' | 'INTERNET';
type BillStatus = 'UNPAID' | 'PAID';

interface BillerDto { code: string; name: string; category: BillerCategory }

interface BillDto {
  billCode: string;
  period: string;         // YYYY-MM
  amount: number;
  status: BillStatus;
  paidAt: string | null;
}

interface BillLookupDto {
  billerCode: string;
  customerCode: string;
  customerName: string;
  bills: BillDto[];       // UNPAID trước, rồi theo kỳ mới nhất
}

interface SavedBillDto {
  id: string;
  billerCode: string;
  customerCode: string;
  customerName: string;
  nickname: string;
  unpaidCount: number;
  createdAt: string;
}

interface CreateSavedBillRequest { billerCode: string; customerCode: string; nickname: string }  // nickname 1-50
```

### 2.5. Report

```ts
type ActivityKind = 'TRANSFER' | 'BILL_PAYMENT' | 'DEPOSIT' | 'WITHDRAWAL';

interface MonthlyReportDto {
  month: string;                     // YYYY-MM
  accountId: string | null;
  totalIn: number;
  totalOut: number;
  net: number;                       // totalIn - totalOut
  inBreakdown: { transferIn: number; deposit: number };
  outBreakdown: {
    transferOut: number;
    withdrawal: number;
    billPayments: { billerCode: string; count: number; amount: number }[];
  };
  failedCount: number;
  daily: { date: string; in: number; out: number }[];   // mọi ngày trong tháng, ngày không có giao dịch bằng 0
  previousMonth: { totalIn: number; totalOut: number };
  dataAsOf: string | null;           // null khi chưa nhận sự kiện nào
}

interface TransactionReportDto {
  accountId: string;
  accountNumber: string;
  ownerName: string;                 // từ X-User-Name
  from: string;
  to: string;
  rows: {
    occurredAt: string;
    kind: ActivityKind;
    direction: 'IN' | 'OUT';
    counterparty: string;            // số tài khoản, "EVN EVN2611001", "Nạp tại quầy", "Rút tại quầy"
    amount: number;
    status: 'COMPLETED' | 'FAILED';
    failureReason: string | null;
    referenceId: string;             // transactionId hoặc cashOperationId
  }[];
  totals: { in: number; out: number };   // chỉ tính COMPLETED
  dataAsOf: string | null;
}

interface DailyReportDto {
  date: string;
  source: 'SUMMARY' | 'LIVE';        // SUMMARY: đọc bảng tổng hợp; LIVE: tính trực tiếp
  byKind: { kind: ActivityKind; status: 'COMPLETED' | 'FAILED'; count: number; amount: number }[];
  failureRate: number;               // số FAILED / tổng giao dịch TRANSFER và BILL_PAYMENT, từ 0 đến 1
  failureReasons: { reason: string; count: number }[];
  last7Days: { date: string; count: number; amount: number }[];   // 7 ngày kết thúc ở date, chỉ COMPLETED
  dataAsOf: string | null;
}

interface BillerReportDto {
  from: string;
  to: string;
  billers: {
    billerCode: string;
    succeededCount: number;
    succeededAmount: number;
    failures: { reason: string; count: number }[];
  }[];
  dataAsOf: string | null;
}
```

## 3. API công khai qua Gateway

Cột "Idem" đánh dấu route bắt buộc `Idempotency-Key`. Lỗi 400, 401, 503 có thể xảy ra ở mọi route và không ghi lại trong bảng.

### 3.1. Identity Service

| Route | Vai trò | Idem | Request | Thành công | Lỗi riêng |
|---|---|---|---|---|---|
| `POST /auth/register` | công khai | | `RegisterRequest` | 201 `UserDto` | 409 `ALREADY_EXISTS` |
| `POST /auth/login` | công khai | | `LoginRequest` | 200 `TokenPairDto` | 401 `UNAUTHORIZED`, 403 `USER_DISABLED`, 429 `RATE_LIMITED` |
| `POST /auth/refresh` | công khai | | `RefreshRequest` | 200 `TokenPairDto` | 401 `SESSION_EXPIRED`, 403 `USER_DISABLED` |
| `POST /auth/logout` | đã đăng nhập | | `RefreshRequest` | 204 | |
| `GET /auth/me` | đã đăng nhập | | | 200 `UserDto` | |
| `POST /auth/change-password` | đã đăng nhập | | `ChangePasswordRequest` | 200 `TokenPairDto` | 422 `INVALID_PASSWORD`, 429 `RATE_LIMITED` |
| `PATCH /users/me` | `CUSTOMER` | | `UpdateProfileRequest` | 200 `UserDto` | |
| `GET /users?q=&page=&pageSize=` | `STAFF` | | | 200 `Page<UserDto>` | |
| `GET /users/{id}` | `STAFF` | | | 200 `UserDto` | 404 `NOT_FOUND` |
| `PATCH /users/{id}/status` | `STAFF` | | `UpdateUserStatusRequest` | 200 `UserDto` | 404 `NOT_FOUND`, 403 `FORBIDDEN` |

- Đăng nhập sai email hoặc mật khẩu đều trả cùng 401 `UNAUTHORIZED`, không cho biết email có tồn tại.
- `GET /users` chỉ trả người dùng vai trò `CUSTOMER`. `q` khớp phần đầu email, phần đầu số điện thoại, hoặc một phần họ tên không phân biệt hoa thường.
- `GET /users/{id}` chỉ trả người dùng vai trò `CUSTOMER`; id của nhân viên trả 404.
- `PATCH /users/{id}/status` với người dùng vai trò `STAFF` trả 403 `FORBIDDEN`: nhân viên không vô hiệu hóa được nhân viên.
- `POST /auth/logout` thu hồi refresh token gửi lên; token không tồn tại hoặc đã thu hồi vẫn trả 204.

### 3.2. Account Service

| Route | Vai trò | Idem | Request | Thành công | Lỗi riêng |
|---|---|---|---|---|---|
| `POST /accounts` | `CUSTOMER` | | không có body | 201 `AccountDto` | 422 `ACCOUNT_LIMIT_REACHED` |
| `GET /accounts` | `CUSTOMER` | | | 200 `AccountDto[]` của mình, kể cả `CLOSED` | |
| `GET /accounts?ownerId=&number=` | `STAFF` | | cần một trong hai tham số; `number` là 1–10 chữ số, khớp phần đầu số tài khoản, tối đa 20 kết quả | 200 `AccountDto[]` | 400 nếu `number` không phải chữ số |
| `GET /accounts/{id}` | `CUSTOMER`, `STAFF` | | | 200 `AccountDetailDto` | 404 `ACCOUNT_NOT_FOUND` |
| `GET /accounts/{id}/entries?from=&to=&page=&pageSize=` | `CUSTOMER`, `STAFF` | | `from`, `to` là ngày | 200 `Page<EntryDto>` | 404 `ACCOUNT_NOT_FOUND` |
| `POST /accounts/{id}/close` | `CUSTOMER` | | | 200 `AccountDto` | 404, 422 `ACCOUNT_NOT_EMPTY`, `ACCOUNT_FROZEN`, `ACCOUNT_CLOSED` |
| `GET /accounts/lookup?number=` | đã đăng nhập | | | 200 `AccountLookupDto` | 404 `ACCOUNT_NOT_FOUND` |
| `POST /accounts/deposits` | `STAFF` | có | `CashOperationRequest` | 201 `CashOperationDto` | 404, 422 `ACCOUNT_FROZEN`, `ACCOUNT_CLOSED`, 409 `IDEMPOTENCY_CONFLICT` |
| `POST /accounts/withdrawals` | `STAFF` | có | `CashOperationRequest` | 201 `CashOperationDto` | 404, 422 `INSUFFICIENT_FUNDS`, `ACCOUNT_FROZEN`, `ACCOUNT_CLOSED`, 409 `IDEMPOTENCY_CONFLICT` |
| `PATCH /accounts/{id}/status` | `STAFF` | | `UpdateAccountStatusRequest` | 200 `AccountDto` | 404, 422 `ACCOUNT_CLOSED` |
| `GET /beneficiaries` | `CUSTOMER` | | | 200 `BeneficiaryDto[]` | |
| `POST /beneficiaries` | `CUSTOMER` | | `CreateBeneficiaryRequest` | 201 `BeneficiaryDto` | 404 `ACCOUNT_NOT_FOUND`, 409 `ALREADY_EXISTS`, 422 `LIMIT_EXCEEDED` |
| `PATCH /beneficiaries/{id}` | `CUSTOMER` | | `UpdateBeneficiaryRequest` | 200 `BeneficiaryDto` | 404 `NOT_FOUND` |
| `DELETE /beneficiaries/{id}` | `CUSTOMER` | | | 204 | 404 `NOT_FOUND` |

- `/accounts/lookup`, `/accounts/deposits`, `/accounts/withdrawals` phải khai báo trước `/accounts/{id}` trong controller, hoặc `{id}` dùng `ParseUUIDPipe`. Không thì NestJS khớp `lookup` thành một id.
- Gửi lại nạp, rút với cùng `Idempotency-Key` và cùng body trả 200 phiếu cũ kèm `Idempotent-Replayed: true`.
- Khóa và mở khóa chỉ chuyển giữa `ACTIVE` và `FROZEN`; đặt trạng thái đang có trả 200 không đổi gì.

### 3.3. Transaction Service

| Route | Vai trò | Idem | Request | Thành công | Lỗi riêng |
|---|---|---|---|---|---|
| `POST /transactions/transfers` | `CUSTOMER` | có | `CreateTransferRequest` | 201 `TransactionDto` (`COMPLETED` hoặc `FAILED`); 202 nếu còn `PENDING` | 422 `LIMIT_EXCEEDED`, 409 `IDEMPOTENCY_CONFLICT` |
| `POST /transactions/bill-payments` | `CUSTOMER` | có | `CreateBillPaymentRequest` | 201 `TransactionDto` (`COMPLETED` hoặc `FAILED`); 202 nếu chưa có trạng thái cuối | 422 `LIMIT_EXCEEDED`, 409 `IDEMPOTENCY_CONFLICT` |
| `GET /transactions?kind=&status=&from=&to=&page=&pageSize=` | `CUSTOMER` | | | 200 `Page<TransactionDto>` của mình | |
| `GET /transactions?userId=&id=&kind=&status=&from=&to=&page=&pageSize=` | `STAFF` | | | 200 `Page<StaffTransactionDto>` | |
| `GET /transactions/{id}` | `CUSTOMER` | | | 200 `TransactionDto` | 404 `NOT_FOUND` |
| `GET /transactions/{id}` | `STAFF` | | | 200 `TransactionDetailForStaffDto` | 404 `NOT_FOUND` |

- Gửi lại với cùng `Idempotency-Key` và cùng body trả giao dịch hiện tại kèm `Idempotent-Replayed: true`: 200 nếu đã ở trạng thái cuối, 202 nếu chưa.
- `fromAccountId` không thuộc người dùng: giao dịch `FAILED` với `ACCOUNT_NOT_FOUND`, vì Account Service là nơi kiểm tra quyền sở hữu.
- Biên lai (FR-TXN-07) là một trang frontend dựng từ `TransactionDto`, không có route riêng.

Ví dụ chuyển tiền thành công:

```http
POST /api/transactions/transfers
Authorization: Bearer eyJ...
Idempotency-Key: 6f1d2c1e-6a43-4b8e-9d0a-1b2c3d4e5f60

{ "fromAccountId": "5d02...", "toAccountNumber": "1000000002", "amount": 350000, "description": "Tra tien an trua" }
```

```json
{
  "id": "c41e...",
  "kind": "TRANSFER",
  "status": "COMPLETED",
  "failureReason": null,
  "amount": 350000,
  "fromAccountId": "5d02...",
  "fromAccountNumber": "1000000001",
  "toAccountNumber": "1000000002",
  "toMaskedName": "TRAN T*** B",
  "billerCode": null,
  "billCode": null,
  "description": "Tra tien an trua",
  "createdAt": "2026-11-17T08:30:00.000Z",
  "updatedAt": "2026-11-17T08:30:00.120Z",
  "completedAt": "2026-11-17T08:30:00.120Z"
}
```

Ví dụ thanh toán hóa đơn bị từ chối (hóa đơn của mã khách hàng `FAIL001`), HTTP 201:

```json
{
  "id": "9b70...",
  "kind": "BILL_PAYMENT",
  "status": "FAILED",
  "failureReason": "PAYMENT_DECLINED",
  "amount": 300000,
  "fromAccountId": "5d02...",
  "fromAccountNumber": "1000000001",
  "toAccountNumber": null,
  "toMaskedName": null,
  "billerCode": "EVN",
  "billCode": "EVN2611901",
  "description": null,
  "createdAt": "2026-11-17T08:31:00.000Z",
  "updatedAt": "2026-11-17T08:31:00.400Z",
  "completedAt": "2026-11-17T08:31:00.400Z"
}
```

### 3.4. Payment Service

| Route | Vai trò | Idem | Request | Thành công | Lỗi riêng |
|---|---|---|---|---|---|
| `GET /billers` | đã đăng nhập | | | 200 `BillerDto[]` | |
| `GET /bills?billerCode=&customerCode=` | `CUSTOMER` | | | 200 `BillLookupDto` | 404 `BILL_NOT_FOUND` |
| `GET /saved-bills` | `CUSTOMER` | | | 200 `SavedBillDto[]` | |
| `POST /saved-bills` | `CUSTOMER` | | `CreateSavedBillRequest` | 201 `SavedBillDto` | 404 `BILL_NOT_FOUND`, 409 `ALREADY_EXISTS`, 422 `LIMIT_EXCEEDED` |
| `DELETE /saved-bills/{id}` | `CUSTOMER` | | | 204 | 404 `NOT_FOUND` |

- `POST /saved-bills` kiểm tra mã khách hàng có ít nhất một hóa đơn ở biller đó, để không lưu được mã gõ sai.

### 3.5. Report Service

| Route | Vai trò | Request | Thành công | Lỗi riêng |
|---|---|---|---|---|
| `GET /reports/monthly?month=&accountId=` | `CUSTOMER` | `month` mặc định tháng hiện tại | 200 `MonthlyReportDto` | 400 nếu `month` ở tương lai |
| `GET /reports/transactions/export?accountId=&from=&to=&format=` | `CUSTOMER` | `format` = `json`, `csv`, `pdf`; khoảng tối đa 366 ngày | 200 `TransactionReportDto` hoặc tệp | 404 `ACCOUNT_NOT_FOUND`, 422 `LIMIT_EXCEEDED` |
| `GET /reports/daily?date=&format=` | `STAFF` | `date` mặc định hôm nay; `format` = `json`, `csv` | 200 `DailyReportDto` hoặc tệp | |
| `GET /reports/billers?from=&to=&format=` | `STAFF` | khoảng tối đa 366 ngày; `format` = `json`, `csv` | 200 `BillerReportDto` hoặc tệp | |

- Xuất báo cáo giao dịch trả 404 `ACCOUNT_NOT_FOUND` khi `report_db` không có bản ghi nào của tài khoản đó gắn với người dùng hiện tại: Report không có bảng tài khoản, nên đây là cách duy nhất để vừa lấy số tài khoản cho tiêu đề báo cáo vừa không lộ tài khoản của người khác.
- PDF giới hạn 5.000 dòng; vượt quá trả 422 `LIMIT_EXCEEDED` và frontend gợi ý tải CSV. CSV ghi dạng stream, không giới hạn số dòng.
- Tệp trả về có `Content-Disposition: attachment; filename="..."`:

| Báo cáo | Tên tệp |
|---|---|
| Giao dịch của tài khoản | `minibank_<accountNumber>_<from>_<to>.csv` hoặc `.pdf` |
| Hoạt động ngày | `minibank_daily_<date>.csv` |
| Thu hộ theo biller | `minibank_billers_<from>_<to>.csv` |

- CSV: UTF-8 có BOM, dấu phân cách `,`, dòng đầu là tên cột tiếng Việt, số tiền không có dấu phân cách hàng nghìn để Excel đọc là số. Cột của báo cáo giao dịch: `Thoi diem` (giờ Việt Nam), `Loai`, `Chieu`, `Doi tac`, `So tien`, `Trang thai`, `Ly do that bai`, `Ma tham chieu`.

Ví dụ báo cáo tháng:

```json
{
  "month": "2026-11",
  "accountId": null,
  "totalIn": 1350000,
  "totalOut": 920000,
  "net": 430000,
  "inBreakdown": { "transferIn": 350000, "deposit": 1000000 },
  "outBreakdown": {
    "transferOut": 200000,
    "withdrawal": 0,
    "billPayments": [
      { "billerCode": "EVN", "count": 1, "amount": 450000 },
      { "billerCode": "VNPT", "count": 1, "amount": 270000 }
    ]
  },
  "failedCount": 1,
  "daily": [{ "date": "2026-11-01", "in": 0, "out": 0 }, { "date": "2026-11-02", "in": 1000000, "out": 0 }],
  "previousMonth": { "totalIn": 5000000, "totalOut": 1200000 },
  "dataAsOf": "2026-11-17T08:31:00.400Z"
}
```

### 3.6. API Gateway

| Route | Vai trò | Thành công | Lỗi riêng |
|---|---|---|---|
| `GET /dashboard` | `CUSTOMER` | 200 `DashboardDto` | 503 khi Account lỗi |

```ts
interface DashboardDto {
  accounts: AccountDto[];
  recentTransactions: TransactionDto[] | null;   // GET /transactions?pageSize=5, lấy items
  monthSummary: { month: string; totalIn: number; totalOut: number; dataAsOf: string | null } | null;
  degraded: ('transaction' | 'report')[];
}
```

- Gateway gọi ba service với timeout 5 giây mỗi lời gọi, chuyển tiếp nguyên header `X-User-*` và `X-Request-Id`.

## 4. API nội bộ

Chỉ gọi được trong mạng Docker (FR-GW-04). Không cần JWT; bên gọi gửi `X-Request-Id`. Lỗi dùng cùng định dạng ở mục 1.4. Mọi route nội bộ idempotent theo `transactionId`.

### 4.1. Account Service

```ts
interface CreateHoldRequest {
  transactionId: string;
  accountId: string;
  ownerId: string;
  amount: number;
  description: string;      // chuyển sang entry DEBIT khi capture
}
interface HoldDto {
  transactionId: string;
  accountId: string | null;
  accountNumber: string | null;
  amount: number;
  status: 'ACTIVE' | 'CAPTURED' | 'RELEASED';
}

interface InternalTransferRequest {
  transactionId: string;
  fromAccountId: string;
  ownerId: string;
  toAccountNumber: string;
  amount: number;
  description: string | null;
}
interface InternalTransferResult {
  transactionId: string;
  fromAccountNumber: string;
  toAccountId: string;
  toAccountNumber: string;
  toOwnerId: string;
  toMaskedName: string;
}
```

| Route | Request | Thành công | Lỗi |
|---|---|---|---|
| `POST /internal/holds` | `CreateHoldRequest` | 201 `HoldDto`; 200 `HoldDto` nếu `transactionId` đã có hold (kể cả `RELEASED`) | 404 `ACCOUNT_NOT_FOUND`; 422 `ACCOUNT_FROZEN`, `ACCOUNT_CLOSED`, `INSUFFICIENT_FUNDS` |
| `POST /internal/holds/{transactionId}/capture` | không có body | 200 `HoldDto` (`CAPTURED`) | 404 `NOT_FOUND`; 409 `HOLD_NOT_ACTIVE` nếu đã `RELEASED` |
| `POST /internal/holds/{transactionId}/release` | không có body | 200 `HoldDto` (`RELEASED`); chưa có hold thì tạo bản ghi chặn | 409 `HOLD_NOT_ACTIVE` nếu đã `CAPTURED` |
| `POST /internal/transfers` | `InternalTransferRequest` | 200 `InternalTransferResult` | 404 `ACCOUNT_NOT_FOUND`; 422 `ACCOUNT_FROZEN`, `ACCOUNT_CLOSED`, `INSUFFICIENT_FUNDS`, `SAME_ACCOUNT` |

- Transaction Service phải kiểm tra `status` trong phản hồi 200 của `POST /internal/holds`: `RELEASED` nghĩa là giao dịch đã bị hủy trước đó, không được đi tiếp sang Payment.
- `ownerId` không khớp chủ tài khoản trả 404 `ACCOUNT_NOT_FOUND`, giống tài khoản không tồn tại.
- `HOLD_NOT_ACTIVE` chỉ xảy ra khi có lỗi logic ở Transaction Service (capture sau release, hoặc ngược lại). `RecoveryJob` ghi log mức error và để giao dịch đứng yên cho người kiểm tra, không thử lại.
- `POST /internal/transfers` gọi lại sau khi đã thành công: tìm thấy entry `DEBIT` với `reference_id = transactionId`, trả lại kết quả lần đầu. Lần trước thất bại thì không có gì được lưu, và lời gọi lại kiểm tra lại từ đầu.

### 4.2. Payment Service

```ts
interface InternalPaymentRequest {
  transactionId: string;
  billerCode: string;
  billCode: string;
  amount: number;
}
interface PaymentResultDto {
  transactionId: string;
  status: 'SUCCEEDED' | 'DECLINED' | 'CANCELLED';
  reason: 'PAYMENT_DECLINED' | 'BILL_ALREADY_PAID' | 'BILL_NOT_FOUND' | 'AMOUNT_MISMATCH' | null;
  providerRef: string | null;
}
```

| Route | Request | Thành công | Lỗi |
|---|---|---|---|
| `POST /internal/payments` | `InternalPaymentRequest` | 200 `PaymentResultDto` (`SUCCEEDED`) | 404 `BILL_NOT_FOUND`; 422 `PAYMENT_DECLINED`, `BILL_ALREADY_PAID`, `AMOUNT_MISMATCH`, `TIMEOUT_CANCELLED` |
| `POST /internal/payments/{transactionId}/resolve` | không có body | 200 `PaymentResultDto` | |

- `POST /internal/payments` gọi lại trả đúng kết quả lần đầu: `SUCCEEDED` trả 200, `DECLINED` trả lại mã lỗi lần đầu, `CANCELLED` (do `resolve` ghi trước) trả 422 `TIMEOUT_CANCELLED`.
- `resolve` không bao giờ lỗi nghiệp vụ: chưa có bản ghi thì ghi `CANCELLED` rồi trả nó (`architecture.md` 6.6).

Transaction Service phân loại phản hồi của Payment:

| Phản hồi | Phân loại | Hành động |
|---|---|---|
| 200 `SUCCEEDED` | thành công | Sang `PAYMENT_CONFIRMED`, capture |
| 404, 422 | chắc chắn thất bại | Sang `COMPENSATING`, `failureReason` = mã lỗi |
| Từ chối kết nối | chắc chắn chưa thực hiện | Sang `COMPENSATING`, `failureReason` = `PAYMENT_UNAVAILABLE` |
| Quá 5 giây, 5xx | không chắc | Giữ `FUNDS_HELD`, trả 202, để `RecoveryJob` gọi `resolve` |

### 4.3. Health

| Route | Service | Thành công | Lỗi |
|---|---|---|---|
| `GET /health` | cả 6 container backend | 200 `{ "status": "ok", "checks": { "db": "up", "mq": "up" } }` | 503 cùng dạng, check hỏng là `"down"` |

- Gateway không có database, chỉ trả `status`. Identity và Payment không dùng RabbitMQ nên không có `mq`.
- Gateway chặn `/health` của service phía sau từ ngoài, giống `/internal/`; `GET /api/health` là health của chính Gateway.

## 5. Gateway: bảng định tuyến và timeout

| Tiền tố | Service | Timeout |
|---|---|---|
| `/auth`, `/users` | `identity-service:3001` | 5 giây |
| `/accounts`, `/beneficiaries` | `account-service:3002` | 5 giây |
| `/transactions` | `transaction-service:3003` | 15 giây |
| `/billers`, `/bills`, `/saved-bills` | `payment-service:3004` | 5 giây |
| `/reports` | `report-service:3005` | 15 giây cho `/reports/transactions/export`, 5 giây cho route khác |
| `/dashboard` | xử lý tại Gateway | 5 giây mỗi lời gọi con |

- Phản hồi tệp được pipe nguyên dạng stream, không đọc vào bộ nhớ (FR-GW-09).
- Giới hạn tần suất đăng nhập (FR-GW-06) dùng `@nestjs/throttler` lưu trong bộ nhớ của Gateway; khởi động lại Gateway thì bộ đếm về 0.

## 6. Hợp đồng sự kiện

### 6.1. Topology

| Thành phần | Giá trị |
|---|---|
| Exchange | `minibank.events`, kiểu `topic`, durable |
| Queue | `report.events`, durable |
| Binding | `transaction.*`, `account.*` |
| Message | `persistent`, `content_type: application/json`, `message_id` = `eventId` |

- Topology khai báo trong `infra/rabbitmq/definitions.json`, broker nạp khi khởi động, kèm user và quyền của nó. Nhờ vậy sự kiện phát ra trước khi Report Service chạy lần đầu (ví dụ sự kiện nạp tiền của dữ liệu seed) vẫn vào hàng đợi, thay vì bị exchange bỏ đi vì chưa có queue nào bind.
- Report Service dùng `prefetch` 10 và ack thủ công sau khi commit. Message không parse được hoặc thiếu trường bắt buộc bị `nack` không requeue và ghi log mức error, để một message hỏng không chặn cả hàng đợi.

### 6.2. Envelope

```ts
interface EventEnvelope<T> {
  eventId: string;      // UUID, sinh khi phát
  type: 'transaction.completed' | 'transaction.failed' | 'account.deposited' | 'account.withdrawn';
  occurredAt: string;   // thời điểm commit, không phải lúc phát
  userId: string;       // người khởi tạo giao dịch, hoặc chủ tài khoản với account.*
  requestId: string | null;   // null khi do RecoveryJob hoặc seed phát
  data: T;
}
```

### 6.3. `transaction.completed`, `transaction.failed`

```ts
interface TransactionEventData {
  transactionId: string;
  kind: 'TRANSFER' | 'BILL_PAYMENT';
  amount: number;
  fromAccountId: string;
  fromAccountNumber: string | null;
  toAccountId: string | null;        // TRANSFER; null nếu thất bại trước khi tìm được tài khoản đích
  toAccountNumber: string | null;    // TRANSFER
  toUserId: string | null;           // TRANSFER
  billerCode: string | null;         // BILL_PAYMENT
  billCode: string | null;           // BILL_PAYMENT
  failureReason: FailureReason | null;
}
```

```json
{
  "eventId": "2b6f0c9e-...",
  "type": "transaction.completed",
  "occurredAt": "2026-11-17T08:30:00.120Z",
  "userId": "00000000-0000-4000-8000-000000000002",
  "requestId": "3f1c...",
  "data": {
    "transactionId": "c41e...",
    "kind": "TRANSFER",
    "amount": 350000,
    "fromAccountId": "5d02...",
    "fromAccountNumber": "1000000001",
    "toAccountId": "91be...",
    "toAccountNumber": "1000000002",
    "toUserId": "00000000-0000-4000-8000-000000000003",
    "billerCode": null,
    "billCode": null,
    "failureReason": null
  }
}
```

### 6.4. `account.deposited`, `account.withdrawn`

```ts
interface CashEventData {
  cashOperationId: string;
  accountId: string;
  accountNumber: string;
  amount: number;
  staffId: string;
}
```

- `userId` của envelope là chủ tài khoản, không phải nhân viên; báo cáo thu chi tính theo chủ tài khoản.

### 6.5. Thay đổi hợp đồng

- Chỉ thêm trường mới, không đổi tên hay xóa trường cũ. Report bỏ qua trường nó không biết.
- Trường mới không có ở các bản ghi cũ trong `report_db`; trong phạm vi đề tài, cách xử lý là xóa `report_db` và dựng lại từ dữ liệu seed (`architecture.md` mục 11).
