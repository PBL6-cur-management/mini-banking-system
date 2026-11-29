# Kiểm chứng MiniBank

Kiểm tra ngày 29/11/2026 trên Windows, Docker Desktop Linux containers. Bộ kiểm thử lặp lại tạo người dùng, tài khoản và hóa đơn riêng, không dùng hết hóa đơn seed. Database đang chạy có thêm lịch sử thử nghiệm; số dư hiện tại được giữ theo các nghiệp vụ đã ghi, không xóa hoặc đặt lại bằng SQL.

## Backend và triển khai

| Phạm vi | Kiểm tra | Kết quả |
|---|---|---|
| Account | Database dùng một lần: 20 lời gọi nội bộ đồng thời cùng transactionId khi chỉ đủ tiền cho một lần; 10 cuộc đua hold/rút | Qua; ghi đúng một chuyển khoản, lời gọi lặp cùng thành công; rút/giữ chỉ một bên thắng |
| Payment | Nest HTTP và PostgreSQL dùng một lần: vai trò, validation, lookup, lưu hóa đơn, idempotency, cùng hóa đơn, cùng transactionId khác hóa đơn, SLOW/resolve/hủy | Qua |
| Report | 10 kiểm thử: thu/chi theo chiều và quyền, tự chuyển giữa tài khoản, thời gian Việt Nam/ngày nhuận, sự kiện trùng, tổng hợp, CSV, PDF Unicode, health MQ, PDF trên 5.000 dòng và CSV backpressure | Qua |
| Transaction transport | 20 kiểm thử: DNS lỗi/chậm, hết hạn trước kết nối, mất kết nối sau gửi, response chậm/cụt/JSON lỗi, redirect, 4xx/5xx và requestId | Qua trên Windows và Linux Node 22; lỗi trước kết nối là unreachable, sau kết nối giữ uncertain |
| Identity | Đăng ký, bcrypt, cấm tạo STAFF, chuẩn hóa email, refresh token một lần, logout, sửa hồ sơ, đổi mật khẩu/thu hồi refresh, khóa/mở người dùng | Qua |
| NFR-01, NFR-14 | Đối chiếu tổng tiền và hold với Account/Transaction/Payment; Report với nguồn khi queue rỗng | Qua |
| NFR-02 | 20 lệnh 100.000đ đồng thời từ số dư 1.000.000đ | 10 COMPLETED, 10 FAILED/INSUFFICIENT_FUNDS, số dư cuối 0 |
| NFR-03 | Nạp/chuyển gửi lặp 5 lần cùng khóa; cùng khóa khác nội dung | Một nghiệp vụ; nội dung khác trả 409 |
| NFR-04 | Dừng Report, giao dịch tiếp tục; dashboard 200 với accounts, monthSummary null và degraded report; chạy lại nhận bù | Qua, nhận bù trong 30 giây |
| NFR-05 | Dừng Payment, thử hóa đơn và chuyển tiền | Hóa đơn FAILED/PAYMENT_UNAVAILABLE, nhả hold; chuyển tiền vẫn được |
| NFR-06 | SIGKILL Transaction khi đang thanh toán SLOW; khởi động lại | Giao dịch kết thúc nhất quán trong 120 giây, không còn hold ACTIVE |
| NFR-07, NFR-08 | Header giả mạo, đường dẫn internal, đọc tài khoản người khác, xuất báo cáo người khác, giả tài khoản nguồn | Bị chặn; không đổi số dư người khác |
| NFR-09 | 1.000 chuyển khoản thực qua Gateway; PDF hơn 1.000 dòng | p95 chuyển tiền 0,063 giây; PDF 1,156 giây trên máy kiểm tra |
| NFR-10 | Compose riêng, database/volume trắng, không mở cổng host | 9 container healthy; 3 user, 2 tài khoản tổng 6.000.000đ, 3 biller, 6 hóa đơn; Report tự nhận 2 lần nạp seed tổng 6.000.000đ, không chạy replay |
| NFR-11 | JSON log cùng requestId qua Gateway/Transaction/Account/Payment, transactionId khi có; health của mọi container | Qua |
| NFR-13 | Hold và rút cùng lúc; đóng tài khoản trống và hold cùng lúc | Qua; không âm số dư, không tài khoản CLOSED còn hold ACTIVE |

Monthly Report với accountId người khác trả báo cáo rỗng theo hợp đồng trong database-design §6.4; xuất báo cáo tài khoản người khác trả 404. Các database thử nghiệm và project Compose riêng đã được dọn sau khi kiểm chứng; dữ liệu ngân hàng đang demo được giữ.

## Chạy lại

```powershell
python scripts/verify.py --faults --performance
python scripts/verify_identity.py
python scripts/reconcile.py
```

Không chạy kiểm thử chịu lỗi đồng thời với thao tác demo hoặc rebuild service. `--performance` tạo thêm 1.000 giao dịch thực và giữ lịch sử kiểm thử.

## Giao diện

Kiểm tra tự động bằng `scripts/browser_check.py`, kết hợp review ảnh desktop/mobile theo hướng thiết kế đang áp dụng. Ảnh và báo cáo JSON cục bộ được lưu trong `.impeccable/review/`; không dùng ảnh của hướng thiết kế cũ để chứng nhận bản mới.

Build frontend cuối cùng qua TypeScript và Vite, asset local `index-zzMzWMMH.js`; detector Impeccable trả `[]`. Vite còn cảnh báo bundle JavaScript lớn hơn 500 kB và annotation của dependency Zod; build vẫn thành công. Docker build từ source cuối phục vụ `index-CRN2cJXd.js`, SHA-256 `5091cbf09bb2eecb508e11d22038e009703a2fbc5b64ced75bcd6b06bf966f0b`.

Browser QA trên bản Docker qua 20 route và 53 ảnh ở 1440/1280/390/320px: không lỗi JavaScript/console, tràn ngang hoặc request ghi nghiệp vụ. Dashboard có giao dịch thật và API không degraded; đã xem ảnh dashboard desktop/mobile. Manifest và hash nằm trong `.impeccable/review/browser-check.json`. Bước lấy bằng chứng dashboard đọc API có xác thực trước khi chuyển trang để tránh lỗi response body của Playwright. CI được theo dõi trên PR trước merge.

Hệ thống thị giác được ghi từ source trong `DESIGN.md` và `.impeccable/design.json`; đây không phải chứng nhận accessibility toàn diện.

Các kết quả thời gian trên là phép đo local, không phải cam kết hiệu năng production. Giới hạn và nợ kỹ thuật về phát sự kiện sau commit được ghi tại architecture ADR-08; `scripts/replay_events.py` hỗ trợ sửa read model mà không thay dữ liệu tiền.
