# Triển khai MiniBank Microservices trên Oracle Cloud Infrastructure (OCI)

Thư mục này chứa toàn bộ cấu hình triển khai cloud độc lập (không ảnh hưởng `docker-compose.yml` local dùng để phát triển/chấm bài):

- `terraform/`: IaC tạo Compartment `minibank`, VCN `10.20.0.0/16` (Public/Private Subnet, IGW, NAT GW, Service GW), cụm **OKE Basic Cluster** (`v1.34.10`) với 2 ARM64 node pool (`app-pool`: 2 OCPU/12 GB, `data-pool`: 1 OCPU/6 GB), 7 OCIR repositories và bản ghi DNS trên AWS Route 53 (`minibank.oguri-lab.io.vn`, `mq.minibank.oguri-lab.io.vn`).
- `k8s/`: Kubernetes manifests cho Namespace `minibank`, PostgreSQL 16 (1 container – 5 logical DBs trên OCI Block Volume 50 GB PVC), RabbitMQ 3, 5 Core Microservices, API Gateway, Web SPA, NGINX Ingress + cert-manager Let's Encrypt HTTPS.

## Chạy script chứng minh độ bền vững (dùng khi bảo vệ đồ án)

```powershell
cd D:\Workspace\Nam5\KTHDV-Project-Banking\mini-banking-system

# Chế độ menu tương tác (chọn từng kịch bản 1..7 để chiếu cho giảng viên)
python scripts/demo_resilience_cloud.py

# Hoặc chạy toàn bộ 7 kịch bản tự động trên Cloud
python scripts/demo_resilience_cloud.py --all
```

Các kịch bản bao gồm:
1. **Concurrency (20 lệnh chuyển đồng thời)**: Chứng minh không âm số dư, đúng 10 thành công / 10 thiếu tiền.
2. **Idempotency (5 lần retry cùng key + đổi số tiền)**: Chỉ trừ tiền 1 lần, đổi payload trả `409 IDEMPOTENCY_CONFLICT`.
3. **Saga Rollback (`FAIL*`)**: Account hold tiền → EVN từ chối → tự động release hold, số dư nguyên vẹn.
4. **Bảo mật biên Gateway**: Chặn giả mạo `X-User-*`, chặn truy cập chéo tài khoản và chặn `/internal/*`.
5. **Cô lập lỗi K8s (`report-service` tắt hẳn)**: Dashboard hạ cấp mềm, chuyển tiền vẫn chạy, RabbitMQ giữ tin nhắn bền vững & tự đồng bộ bù khi bật lại.
6. **SIGKILL K8s (`transaction-service` chết nóng giữa `SLOW` bill)**: K8s tự dựng pod mới & `RecoveryJob` đối soát chốt trạng thái cuối, không sót hold.
7. **Kiểm toán 5 DB độc lập**: Chứng minh định luật bảo toàn tiền `Tổng số dư == Nạp − Rút − Hóa đơn` và Read Model khớp 100%.
