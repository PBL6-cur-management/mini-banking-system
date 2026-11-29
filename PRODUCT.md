# MiniBank

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Khách hàng cá nhân quản lý tài khoản VND, chuyển tiền, thanh toán hóa đơn và xem báo cáo của mình. Nhân viên ngân hàng tra cứu khách hàng, nạp/rút tại quầy, khóa tài khoản và theo dõi giao dịch, báo cáo toàn hệ thống. Hai vai trò và nghiệp vụ lấy từ `docs/srs.md`. Người dùng giao quyền quyết định thiết kế phù hợp cho cả khách hàng và nhân viên.

## Product Purpose

Ứng dụng ngân hàng thu nhỏ để thực hiện và giải thích giao dịch phân tán, xử lý tranh chấp số dư và Saga hoàn tác khi thanh toán lỗi. Kết quả tài chính, trạng thái và lý do thất bại phải đọc được rõ ràng.

## Operating Context

Đồ án Hướng 1 trong `../requirements/detai.pdf`. Chạy local bằng Docker Compose; dữ liệu mẫu và nhà cung cấp thanh toán là giả lập. Người dùng thao tác bằng tiếng Việt, trên trình duyệt desktop hoặc mobile. Không quảng bá đây là ngân hàng thật.

## Capabilities and Constraints

React, TypeScript, NestJS, PostgreSQL và RabbitMQ. Một API Gateway, năm service, database độc lập. Một loại tiền VND; báo cáo theo giờ Việt Nam. Số dư tức thời khác với báo cáo cập nhật từ sự kiện. Trạng thái giao dịch có thể đang xử lý và cần hỏi lại. Khách hàng chỉ xem dữ liệu của mình. Giữ nguyên quy tắc trong SRS, API và các luồng chức năng khi thay diện mạo.

## Brand Commitments

Tên sản phẩm MiniBank. Người dùng yêu cầu thay toàn bộ UI hiện tại để loại bỏ AI slop, dùng plugin Impeccable như quy trình của PBL6/curriculum-management. Repo tham chiếu cung cấp quy trình, không cung cấp thương hiệu DUT cho MiniBank.

Người dùng lấy trải nghiệm MB Bank làm tham chiếu về sự hiện đại, thân thiện và dễ dùng; đã bác bỏ sidebar tối và khối số dư xanh dương lớn. Hướng hiện tại dùng thanh điều hướng sáng, cụm tài khoản và thao tác gọn, màu nhấn xanh trên nền sáng cùng trạng thái tài chính rõ ràng. Không sao chép logo, nhận diện hay tính năng ngoài SRS của MB Bank.

## Evidence on Hand

`docs/srs.md`, `docs/architecture.md`, `docs/design/api-design.md`, `docs/design/database-design.md`; dữ liệu seed hai khách hàng và một nhân viên. Không có khách hàng thương mại, chứng nhận bảo mật, ưu đãi hay chỉ số tiếp thị để đưa lên giao diện.

## Product Principles

1. Số tiền, tài khoản nguồn/đích và trạng thái đọc được trước khi hành động.
2. Xác nhận rõ thao tác di chuyển tiền; gửi lại không tạo lần trừ tiền thứ hai.
3. Bảng và danh sách ưu tiên đối chiếu; biểu đồ chỉ dùng cho dữ liệu thực.
4. Lỗi cho biết vấn đề và bước xử lý; các phần còn dùng được không bị che bởi lỗi báo cáo.
5. Tiếng Việt cụ thể; trạng thái có chữ, không chỉ có màu.

## Accessibility & Inclusion

Thao tác được bằng bàn phím, focus rõ, tương phản WCAG AA; form có nhãn, lỗi gắn với trường; hỗ trợ reduced motion và bố cục 320px trở lên. Các yêu cầu này là tiêu chuẩn triển khai UI cho lần cải tổ.
