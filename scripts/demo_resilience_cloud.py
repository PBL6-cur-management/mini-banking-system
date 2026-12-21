#!/usr/bin/env python3
"""MiniBank Cloud Resilience & Financial Integrity Demo Script (OCI OKE).

Dành cho buổi bảo vệ đồ án KTHDV: chứng minh độ bền vững, tính nhất quán tiền,
cô lập lỗi và tự phục hồi trực tiếp trên bản triển khai Cloud (OCI OKE).

Chỉ dùng Python 3 standard library (+ kubectl cho các kịch bản tiêm lỗi pod & đối chiếu 5 DB).

Cách chạy:
  python scripts/demo_resilience_cloud.py --chill             # 4 kịch bản "chill" 3 giây: Race + Deadlock + Retry + Saga Rollback
  python scripts/demo_resilience_cloud.py --all
  python scripts/demo_resilience_cloud.py --scenario 1,2,3,8  # Chọn lẻ từng kịch bản
  python scripts/demo_resilience_cloud.py                     # Chế độ menu tương tác cho buổi bảo vệ
"""
from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request
import uuid

DEFAULT_BASE_URL = os.environ.get("MINIBANK_CLOUD_URL", "https://minibank.oguri-lab.io.vn")
DEFAULT_NAMESPACE = os.environ.get("MINIBANK_K8S_NS", "minibank")
DEFAULT_KUBECONFIG = os.environ.get("KUBECONFIG", os.path.expanduser("~/.kube/config-minibank"))

# ANSI colors (supported on Windows Terminal / PowerShell 5.1+ modern consoles)
if os.name == "nt":
    os.system("")
BOLD = "\033[1m"
CYAN = "\033[96m"
GREEN = "\033[92m"
YELLOW = "\033[93m"
RED = "\033[91m"
DIM = "\033[2m"
RESET = "\033[0m"


def banner(title: str) -> None:
    line = "=" * 78
    print(f"\n{CYAN}{BOLD}{line}\n  {title}\n{line}{RESET}", flush=True)


def info(msg: str) -> None:
    print(f"  {DIM}•{RESET} {msg}", flush=True)


def ok_msg(msg: str) -> None:
    print(f"  {GREEN}{BOLD}[PASS]{RESET} {msg}", flush=True)


def warn_msg(msg: str) -> None:
    print(f"  {YELLOW}{BOLD}[WARN]{RESET} {msg}", flush=True)


def fail_msg(msg: str) -> None:
    print(f"  {RED}{BOLD}[FAIL]{RESET} {msg}", flush=True)


def assert_true(cond: bool, msg: str) -> None:
    if not cond:
        fail_msg(msg)
        raise AssertionError(msg)


def fmt_vnd(amount: int) -> str:
    return f"{amount:,} VND".replace(",", ".")


class CloudClient:
    def __init__(self, base_url: str, namespace: str, kubeconfig: str | None):
        self.base_url = base_url.rstrip("/")
        self.api_base = f"{self.base_url}/api"
        self.namespace = namespace
        self.kubeconfig = kubeconfig
        self.run_id = uuid.uuid4().hex[:8]
        self.password = "Defense@123"
        self.user_a = None
        self.token_a = None
        self.user_b = None
        self.token_b = None
        self.staff_token = None
        self.acc_a = None
        self.acc_b = None

    def req(
        self,
        method: str,
        path: str,
        body: dict | None = None,
        token: str | None = None,
        idem_key: str | None = None,
        extra_headers: dict | None = None,
        timeout: int = 25,
    ) -> tuple[int, dict | str, dict]:
        headers = {"Accept": "application/json"}
        data = None
        if body is not None:
            headers["Content-Type"] = "application/json"
            data = json.dumps(body).encode("utf-8")
        if token:
            headers["Authorization"] = f"Bearer {token}"
        if idem_key:
            headers["Idempotency-Key"] = idem_key
        if extra_headers:
            headers.update(extra_headers)
        request = urllib.request.Request(f"{self.api_base}{path}", data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(request, timeout=timeout) as resp:
                raw = resp.read().decode("utf-8", errors="replace")
                parsed = json.loads(raw) if raw.strip().startswith(("{", "[")) else raw
                return resp.status, parsed, dict(resp.headers)
        except urllib.error.HTTPError as err:
            raw = err.read().decode("utf-8", errors="replace")
            try:
                parsed = json.loads(raw)
            except Exception:
                parsed = raw
            return err.code, parsed, dict(err.headers)

    def kubectl(self, *args: str, input_text: str | None = None, check: bool = True) -> str:
        cmd = ["kubectl"]
        if self.kubeconfig and os.path.exists(self.kubeconfig):
            cmd += ["--kubeconfig", self.kubeconfig]
        cmd += ["-n", self.namespace, *args]
        proc = subprocess.run(cmd, input=input_text, text=True, capture_output=True)
        if check and proc.returncode != 0:
            raise RuntimeError(f"kubectl {' '.join(args)} failed: {proc.stderr.strip()}")
        return proc.stdout.strip()

    def pg_query_json(self, db: str, sql_text: str) -> list[dict]:
        wrapped = f"SELECT COALESCE(json_agg(t), '[]'::json) FROM ({sql_text}) t;"
        out = self.kubectl(
            "exec", "-i", "statefulset/postgres", "--",
            "psql", "-U", "postgres", "-d", db, "-tA", "-v", "ON_ERROR_STOP=1",
            input_text=wrapped,
        )
        return json.loads(out or "[]")

    def pg_exec(self, db: str, sql_text: str) -> str:
        return self.kubectl(
            "exec", "-i", "statefulset/postgres", "--",
            "psql", "-U", "postgres", "-d", db, "-tA", "-v", "ON_ERROR_STOP=1",
            input_text=sql_text,
        )

    def login(self, email: str, password: str) -> str:
        deadline = time.monotonic() + 70
        while True:
            status, body, _ = self.req("POST", "/auth/login", {"email": email, "password": password})
            if status != 429:
                assert_true(status == 200 and isinstance(body, dict) and body.get("accessToken"), f"Login failed: {status} {body}")
                return body["accessToken"]
            assert_true(time.monotonic() < deadline, "Login throttled > 70s")
            warn_msg("Đang gặp login rate-limit (5 req/phút/IP — bằng chứng Rate Limit hoạt động!), đợi 5s...")
            time.sleep(5)

    def ensure_fixtures(self) -> None:
        if self.acc_a and self.acc_b:
            return
        info(f"Khởi tạo cặp tài khoản kiểm thử riêng cho phiên {self.run_id} (không đụng dữ liệu mẫu)...")
        email_a = f"demo-{self.run_id}-a@minibank.test"
        email_b = f"demo-{self.run_id}-b@minibank.test"
        phone_base = int(self.run_id[:6], 16) % 10_000_000
        s1, u1, _ = self.req("POST", "/auth/register", {"email": email_a, "password": self.password, "fullName": f"Demo A {self.run_id}", "phone": f"09{phone_base:07d}1"})
        s2, u2, _ = self.req("POST", "/auth/register", {"email": email_b, "password": self.password, "fullName": f"Demo B {self.run_id}", "phone": f"09{phone_base:07d}2"})
        assert_true(s1 in (200, 201) and s2 in (200, 201), f"Register failed: {s1}/{s2}")
        self.user_a, self.user_b = u1, u2
        self.token_a = self.login(email_a, self.password)
        self.token_b = self.login(email_b, self.password)
        self.staff_token = self.login("staff@minibank.local", "Staff@123")
        _, self.acc_a, _ = self.req("POST", "/accounts", token=self.token_a)
        _, self.acc_b, _ = self.req("POST", "/accounts", token=self.token_b)
        info(f"Tài khoản nguồn A: {BOLD}{self.acc_a['accountNumber']}{RESET} | Tài khoản đích B: {BOLD}{self.acc_b['accountNumber']}{RESET}")

    def deposit(self, account_number: str, amount: int, note: str, idem_key: str | None = None) -> tuple[int, dict, dict]:
        return self.req(
            "POST",
            "/accounts/deposits",
            {"accountNumber": account_number, "amount": amount, "note": note},
            token=self.staff_token,
            idem_key=idem_key or str(uuid.uuid4()),
        )

    def balance_of(self, acc_id: str, token: str) -> tuple[int, int]:
        st, body, _ = self.req("GET", f"/accounts/{acc_id}", token=token)
        assert_true(st == 200, f"Get account failed: {st} {body}")
        return body["balance"], body["availableBalance"]

    # ------------------------------------------------------------------
    # SCENARIO 1: 20 CONCURRENT TRANSFERS (NO NEGATIVE BALANCE)
    # ------------------------------------------------------------------
    def scenario_1_concurrency(self) -> None:
        banner("KỊCH BẢN 1: CHỐNG ÂM SỐ DƯ KHI 20 LỆNH CHUYỂN TIỀN ĐỒNG THỜI (NFR-02)")
        self.ensure_fixtures()
        st, acc_src, _ = self.req("POST", "/accounts", token=self.token_a)
        assert_true(st in (200, 201), f"Create fresh account failed: {st} {acc_src}")
        st, _, _ = self.deposit(acc_src["accountNumber"], 1_000_000, f"concurrency-{self.run_id}")
        assert_true(st in (200, 201), "Deposit failed")
        b_dest_before, _ = self.balance_of(self.acc_b["id"], self.token_b)

        info(f"Tài khoản {acc_src['accountNumber']} có đúng {BOLD}1.000.000 VND{RESET}.")
        info(f"Bắn đồng thời {BOLD}20 request song song{RESET}, mỗi lệnh chuyển {BOLD}100.000 VND{RESET} (tổng đòi 2.000.000 VND)...")

        payload = {"fromAccountId": acc_src["id"], "toAccountNumber": self.acc_b["accountNumber"], "amount": 100_000, "description": "Race test"}
        t0 = time.perf_counter()
        with ThreadPoolExecutor(max_workers=20) as pool:
            results = list(pool.map(
                lambda i: self.req("POST", "/transactions/transfers", payload, token=self.token_a, idem_key=f"race-{self.run_id}-{i}"),
                range(20),
            ))
        elapsed = (time.perf_counter() - t0) * 1000

        completed = [b for st, b, _ in results if st == 201 and isinstance(b, dict) and b.get("status") == "COMPLETED"]
        failed = [b for st, b, _ in results if st == 201 and isinstance(b, dict) and b.get("status") == "FAILED"]
        b_src, avail_src = self.balance_of(acc_src["id"], self.token_a)
        b_dest_after, _ = self.balance_of(self.acc_b["id"], self.token_b)

        info(f"Hoàn tất 20 lệnh trong {elapsed:.0f} ms → Thành công: {GREEN}{len(completed)}{RESET} | Từ chối (INSUFFICIENT_FUNDS): {YELLOW}{len(failed)}{RESET}")
        info(f"Số dư nguồn sau test: balance={fmt_vnd(b_src)}, available={fmt_vnd(avail_src)}")
        info(f"Tài khoản đích tăng đúng: {fmt_vnd(b_dest_after - b_dest_before)}")

        assert_true(len(completed) == 10 and len(failed) == 10, f"Expected 10/10, got {len(completed)}/{len(failed)}")
        assert_true(all(x.get("failureReason") == "INSUFFICIENT_FUNDS" for x in failed), "Unexpected failure reason")
        assert_true(b_src == 0 and avail_src == 0 and (b_dest_after - b_dest_before) == 1_000_000, "Money conservation violated")
        ok_msg("KHÔNG âm số dư, KHÔNG lệch 1 đồng! Khóa thứ tự SQL SELECT ... FOR UPDATE hoạt động tuyệt đối.")

    # ------------------------------------------------------------------
    # SCENARIO 2: IDEMPOTENCY REPLAY + 409 CONFLICT
    # ------------------------------------------------------------------
    def scenario_2_idempotency(self) -> None:
        banner("KỊCH BẢN 2: CHỐNG TRỪ TIỀN 2 LẦN KHI MẠNG CHẬP CHỜN / RETRY (NFR-03)")
        self.ensure_fixtures()
        st, _, _ = self.deposit(self.acc_a["accountNumber"], 500_000, f"idem-fund-{self.run_id}")
        assert_true(st in (200, 201), "Deposit failed")
        bal_before, _ = self.balance_of(self.acc_a["id"], self.token_a)

        key = f"idem-{self.run_id}-{uuid.uuid4().hex[:6]}"
        payload = {"fromAccountId": self.acc_a["id"], "toAccountNumber": self.acc_b["accountNumber"], "amount": 150_000, "description": "Retry test"}
        info(f"Bắn đồng thời {BOLD}5 request lặp cùng Idempotency-Key={key}{RESET} (số tiền 150.000 VND)...")

        with ThreadPoolExecutor(max_workers=5) as pool:
            res = list(pool.map(lambda _: self.req("POST", "/transactions/transfers", payload, token=self.token_a, idem_key=key), range(5)))

        statuses = [s for s, _, _ in res]
        tx_ids = {b["id"] for _, b, _ in res if isinstance(b, dict) and "id" in b}
        replayed = sum(
            1 for s, _, h in res
            if s in (200, 202) and {k.lower(): v for k, v in h.items()}.get("idempotent-replayed") == "true"
        )
        bal_after, _ = self.balance_of(self.acc_a["id"], self.token_a)

        info(f"HTTP statuses: {statuses} | Số mã giao dịch duy nhất: {len(tx_ids)} | Số lượt replay: {replayed}")
        info(f"Số dư trước: {fmt_vnd(bal_before)} → Sau 5 lần gửi: {fmt_vnd(bal_after)} (chỉ trừ đúng {fmt_vnd(bal_before - bal_after)})")

        # Attack: same key, different amount
        st_conf, body_conf, _ = self.req("POST", "/transactions/transfers", {**payload, "amount": 250_000}, token=self.token_a, idem_key=key)
        info(f"Gửi lại cùng khóa nhưng đổi số tiền thành 250.000 VND → HTTP {st_conf}, code={body_conf.get('code') if isinstance(body_conf, dict) else body_conf}")

        assert_true(len(tx_ids) == 1 and statuses.count(201) == 1 and replayed == 4, f"Idempotency failed: statuses={statuses}, replayed={replayed}")
        assert_true(bal_before - bal_after == 150_000, "Balance deducted more than once!")
        assert_true(st_conf == 409 and body_conf.get("code") == "IDEMPOTENCY_CONFLICT", "Conflict not rejected with 409")
        ok_msg("Gửi lặp 5 lần chỉ trừ tiền ĐÚNG 1 LẦN; đổi nội dung cùng khóa bị chặn ngay 409 IDEMPOTENCY_CONFLICT.")

    # ------------------------------------------------------------------
    # SCENARIO 3: SAGA ROLLBACK / COMPENSATION (FAIL BILL)
    # ------------------------------------------------------------------
    def scenario_3_saga_rollback(self) -> None:
        banner("KỊCH BẢN 3: SAGA ROLLBACK TỰ HOÀN TIỀN KHI ĐỐI TÁC TỪ CHỐI (COMPENSATION)")
        self.ensure_fixtures()
        st, _, _ = self.deposit(self.acc_a["accountNumber"], 1_000_000, f"saga-fund-{self.run_id}")
        assert_true(st in (200, 201), "Deposit failed")
        bal_before, avail_before = self.balance_of(self.acc_a["id"], self.token_a)

        bill_code = f"DFAIL{self.run_id.upper()}"
        cust_code = f"FAIL{self.run_id[:5].upper()}"
        info(f"Tạo hóa đơn kiểm thử riêng {BOLD}{bill_code}{RESET} (mã KH {cust_code}, 300.000 VND — giả lập EVN từ chối)...")
        self.pg_exec(
            "payment_db",
            f"INSERT INTO bills (biller_code, bill_code, customer_code, customer_name, period, amount, status) "
            f"VALUES ('EVN', '{bill_code}', '{cust_code}', 'Demo Saga Rollback', '2026-12', 300000, 'UNPAID');",
        )

        t0 = time.perf_counter()
        st, tx, hdrs = self.req(
            "POST",
            "/transactions/bill-payments",
            {"fromAccountId": self.acc_a["id"], "billerCode": "EVN", "billCode": bill_code, "amount": 300_000},
            token=self.token_a,
            idem_key=f"saga-fail-{self.run_id}",
        )
        ms = (time.perf_counter() - t0) * 1000
        req_id = hdrs.get("x-request-id") or hdrs.get("X-Request-Id")
        bal_after, avail_after = self.balance_of(self.acc_a["id"], self.token_a)

        # Fetch Saga status history via Staff endpoint
        _, detail, _ = self.req("GET", f"/transactions/{tx['id']}", token=self.staff_token)
        history = detail.get("history") or detail.get("statusHistory") or []
        steps = " → ".join(f"{h.get('toStatus')}" for h in history) if history else tx.get("status")

        info(f"Transaction ID: {tx.get('id')} | X-Request-Id: {req_id} | Thời gian: {ms:.0f} ms")
        info(f"Chuỗi trạng thái Saga: {BOLD}{steps}{RESET} (failureReason={tx.get('failureReason')})")
        info(f"Số dư trước: balance={fmt_vnd(bal_before)}, avail={fmt_vnd(avail_before)}")
        info(f"Số dư sau  : balance={fmt_vnd(bal_after)}, avail={fmt_vnd(avail_after)}")

        assert_true(st == 201 and tx.get("status") == "FAILED" and tx.get("failureReason") == "PAYMENT_DECLINED", f"Unexpected tx: {tx}")
        assert_true(bal_before == bal_after and avail_before == avail_after, "Hold was not released!")
        ok_msg("Account giữ tiền → EVN từ chối → Saga tự động COMPENSATING → giải phóng Hold hoàn toàn, số dư nguyên vẹn!")

    # ------------------------------------------------------------------
    # SCENARIO 4: SECURITY BOUNDARY & SPOOFING PROTECTION
    # ------------------------------------------------------------------
    def scenario_4_security(self) -> None:
        banner("KỊCH BẢN 4: CHỐNG GIẢ MẠO DANH TÍNH & CÔ LẬP TUYẾN NỘI BỘ (NFR-07/08)")
        self.ensure_fixtures()
        spoof = {"X-User-Id": self.user_a["id"], "X-User-Role": "STAFF", "X-User-Name": "Fake Admin"}

        s_no_jwt, _, _ = self.req("GET", "/accounts", extra_headers=spoof)
        s_spoof_role, _, _ = self.req("POST", "/accounts/deposits", {"accountNumber": self.acc_a["accountNumber"], "amount": 9_000_000}, token=self.token_b, idem_key=f"spoof-{self.run_id}", extra_headers=spoof)
        s_cross_read, _, _ = self.req("GET", f"/accounts/{self.acc_a['id']}", token=self.token_b, extra_headers=spoof)
        s_internal_1, _, _ = self.req("POST", "/internal/holds", {}, token=self.token_a)
        s_internal_2, _, _ = self.req("POST", "/accounts/../internal/holds", {}, token=self.token_a)

        bal_a_before, _ = self.balance_of(self.acc_a["id"], self.token_a)
        _, stolen, _ = self.req("POST", "/transactions/transfers", {"fromAccountId": self.acc_a["id"], "toAccountNumber": self.acc_b["accountNumber"], "amount": 10_000}, token=self.token_b, idem_key=f"steal-{self.run_id}")
        bal_a_after, _ = self.balance_of(self.acc_a["id"], self.token_a)

        info(f"Không JWT kèm header giả X-User-Role: STAFF       → HTTP {s_no_jwt} (chặn 401)")
        info(f"Token khách B giả header STAFF để tự nạp 9 triệu  → HTTP {s_spoof_role} (chặn 403)")
        info(f"Token khách B đọc tài khoản khách A               → HTTP {s_cross_read} (chặn 404)")
        info(f"Gọi thẳng /api/internal/holds & path traversal    → HTTP {s_internal_1} / {s_internal_2} (chặn 404)")
        info(f"Khách B cố chuyển tiền từ tài khoản khách A       → status={stolen.get('status')} ({stolen.get('failureReason')}), số dư A không đổi")

        assert_true(s_no_jwt == 401 and s_spoof_role == 403 and s_cross_read == 404, "Auth/Ownership bypass detected!")
        assert_true(s_internal_1 in (400, 404) and s_internal_2 in (400, 404), "Internal route exposed!")
        assert_true(stolen.get("status") == "FAILED" and bal_a_before == bal_a_after, "Stolen transfer succeeded!")
        ok_msg("API Gateway xóa sạch header giả, chặn tuyệt đối /internal/* và bảo vệ quyền sở hữu dữ liệu.")

    # ------------------------------------------------------------------
    # SCENARIO 5: FAULT ISOLATION (KILL REPORT POD ON K8S)
    # ------------------------------------------------------------------
    def scenario_5_report_fault_isolation(self) -> None:
        banner("KỊCH BẢN 5: CÔ LẬP LỖI TRÊN CLOUD — TẮT POD REPORT-SERVICE TRÊN OKE (NFR-04)")
        self.ensure_fixtures()
        st, _, _ = self.deposit(self.acc_a["accountNumber"], 200_000, f"iso-fund-{self.run_id}")
        assert_true(st in (200, 201), "Deposit failed")

        try:
            info("1. Tắt hẳn report-service trên cụm Kubernetes: kubectl scale deploy/report-service --replicas=0")
            self.kubectl("scale", "deployment/report-service", "--replicas=0")
            deadline = time.monotonic() + 45
            while time.monotonic() < deadline:
                pods = self.kubectl("get", "pods", "-l", "app=report-service", "-o", "jsonpath={.items[*].metadata.name}")
                if not pods:
                    break
                time.sleep(2)
            # Wait for RabbitMQ management stats (5s refresh interval) to reflect 0 consumers
            deadline_rmq = time.monotonic() + 20
            while time.monotonic() < deadline_rmq:
                _, ops0, _ = self.req("GET", "/ops/health-matrix", token=self.staff_token)
                if ops0.get("rabbitmq", {}).get("consumers", 1) == 0:
                    break
                time.sleep(2)
            info("   → report-service đã DỪNG HOÀN TOÀN (0 pod chạy, 0 RabbitMQ consumer).")

            st_dash, dash, _ = self.req("GET", "/dashboard", token=self.token_a)
            info(f"2. Khách mở Dashboard khi Report đang sập → HTTP {st_dash}, degraded={dash.get('degraded')}, số tài khoản trả về={len(dash.get('accounts', []))}")
            assert_true(st_dash == 200 and "report" in (dash.get("degraded") or []), f"Dashboard did not degrade cleanly: {st_dash} {dash}")

            st_tx, tx, _ = self.req(
                "POST",
                "/transactions/transfers",
                {"fromAccountId": self.acc_a["id"], "toAccountNumber": self.acc_b["accountNumber"], "amount": 50_000, "description": f"while-report-down-{self.run_id}"},
                token=self.token_a,
                idem_key=f"iso-tx-{self.run_id}",
            )
            info(f"3. Thực hiện chuyển tiền 50.000 VND lúc Report đang tắt → status={tx.get('status')} (id={tx.get('id')})")
            assert_true(st_tx == 201 and tx.get("status") == "COMPLETED", f"Transfer blocked by Report outage: {tx}")

            rmq = {}
            deadline_msg = time.monotonic() + 15
            while time.monotonic() < deadline_msg:
                _, ops, _ = self.req("GET", "/ops/health-matrix", token=self.staff_token)
                rmq = ops.get("rabbitmq", {})
                if rmq.get("messagesReady", 0) >= 1 and rmq.get("consumers", -1) == 0:
                    break
                time.sleep(2)
            info(f"4. Kiểm tra RabbitMQ qua Staff Ops API → queue={rmq.get('queue')}, messagesReady={BOLD}{rmq.get('messagesReady')}{RESET}, consumers={rmq.get('consumers')}")
            assert_true(rmq.get("messagesReady", 0) >= 1 and rmq.get("consumers", -1) == 0, f"Expected buffered event in RabbitMQ: {rmq}")
        finally:
            info("5. Khởi động lại report-service: kubectl scale deploy/report-service --replicas=1")
            self.kubectl("scale", "deployment/report-service", "--replicas=1")
            self.kubectl("rollout", "status", "deployment/report-service", "--timeout=90s")

        info("6. Đợi Report tự nhận bù sự kiện tồn đọng từ RabbitMQ...")
        deadline = time.monotonic() + 30
        drained = False
        while time.monotonic() < deadline:
            _, ops, _ = self.req("GET", "/ops/health-matrix", token=self.staff_token)
            rmq = ops.get("rabbitmq", {})
            if rmq.get("messages", 1) == 0 and rmq.get("consumers", 0) >= 1:
                drained = True
                break
            time.sleep(2)
        assert_true(drained, "RabbitMQ queue did not drain after report-service restart")
        cnt = self.pg_query_json("report_db", f"SELECT count(*)::int AS c FROM activity_records WHERE transaction_id = '{tx['id']}'")[0]["c"]
        assert_true(cnt == 1, f"Event {tx['id']} not found in report_db after recovery")
        ok_msg("Report sập → Dashboard hạ cấp mềm, chuyển tiền vẫn xong, RabbitMQ giữ tin nhắn bền vững & tự đồng bộ bù 100% khi bật lại!")

    # ------------------------------------------------------------------
    # SCENARIO 6: SIGKILL TRANSACTION POD MID-SLOW-SAGA + SELF-HEALING
    # ------------------------------------------------------------------
    def scenario_6_sigkill_recovery(self) -> None:
        banner("KỊCH BẢN 6: GIẾT NÓNG (SIGKILL) POD TRANSACTION-SERVICE GIỮA SAGA CHẬM (NFR-06)")
        self.ensure_fixtures()
        st, _, _ = self.deposit(self.acc_a["accountNumber"], 500_000, f"slow-fund-{self.run_id}")
        assert_true(st in (200, 201), "Deposit failed")

        bill_code = f"DSLOW{self.run_id.upper()}"
        cust_code = f"SLOW{self.run_id[:5].upper()}"
        info(f"1. Tạo hóa đơn chậm {BOLD}{bill_code}{RESET} (mã KH {cust_code}, 250.000 VND — đối tác phản hồi sau 10s > timeout 5s)...")
        self.pg_exec(
            "payment_db",
            f"INSERT INTO bills (biller_code, bill_code, customer_code, customer_name, period, amount, status) "
            f"VALUES ('EVN', '{bill_code}', '{cust_code}', 'Demo SIGKILL Recovery', '2026-12', 250000, 'UNPAID');",
        )

        info("2. Gửi lệnh thanh toán hóa đơn → Transaction vượt timeout 5s, trả 202 FUNDS_HELD...")
        st, tx, _ = self.req(
            "POST",
            "/transactions/bill-payments",
            {"fromAccountId": self.acc_a["id"], "billerCode": "EVN", "billCode": bill_code, "amount": 250_000},
            token=self.token_a,
            idem_key=f"slow-{self.run_id}",
        )
        assert_true(st == 202 and tx.get("status") == "FUNDS_HELD", f"Expected 202 FUNDS_HELD, got {st} {tx}")
        tx_id = tx["id"]
        info(f"   → Giao dịch {BOLD}{tx_id}{RESET} đang ở trạng thái {YELLOW}FUNDS_HELD{RESET} (đã tạm giữ 250.000 VND).")

        pod_name = self.kubectl("get", "pods", "-l", "app=transaction-service", "-o", "jsonpath={.items[0].metadata.name}")
        info(f"3. GIẾT NÓNG pod {RED}{pod_name}{RESET} bằng SIGKILL (kubectl delete pod --force --grace-period=0)!")
        self.kubectl("delete", "pod", pod_name, "--force", "--grace-period=0")

        info("4. Chờ Kubernetes tự khởi tạo pod transaction-service mới (Self-Healing)...")
        self.kubectl("rollout", "status", "deployment/transaction-service", "--timeout=90s")
        new_pod = self.kubectl("get", "pods", "-l", "app=transaction-service", "-o", "jsonpath={.items[0].metadata.name}")
        info(f"   → Kubernetes đã tự dựng pod mới: {GREEN}{new_pod}{RESET}")

        info("5. Đợi đối tác EVN hoàn tất (10s) rồi kích hoạt đối soát RecoveryJob (như vận hành Staff Ops)...")
        time.sleep(8)
        st_rec, rec, _ = self.req("POST", "/transactions/ops/recovery/run", {"minAgeSeconds": 5}, token=self.staff_token)
        info(f"   → RecoveryJob: HTTP {st_rec}, scanned={rec.get('scanned')}, recovered={rec.get('recoveredIds')}")

        deadline = time.monotonic() + 75
        final_tx = tx
        while time.monotonic() < deadline:
            _, final_tx, _ = self.req("GET", f"/transactions/{tx_id}", token=self.token_a)
            if final_tx.get("status") in ("COMPLETED", "FAILED"):
                break
            time.sleep(3)

        assert_true(final_tx.get("status") == "COMPLETED", f"Transaction did not recover to COMPLETED: {final_tx}")
        bal, avail = self.balance_of(self.acc_a["id"], self.token_a)
        assert_true(bal == avail, f"Active hold leaked after recovery: balance={bal}, available={avail}")
        ok_msg(f"Sau khi bị SIGKILL giữa giao dịch, pod tự hồi sinh & RecoveryJob tự đối soát chốt {final_tx['status']}, 0 hold treo!")

    # ------------------------------------------------------------------
    # SCENARIO 7: 5-DATABASE FINANCIAL RECONCILIATION
    # ------------------------------------------------------------------
    def scenario_7_reconcile_5dbs(self) -> None:
        banner("KỊCH BẢN 7: KIỂM TOÁN BẢO TOÀN TIỀN XUYÊN 5 DATABASE ĐỘC LẬP (NFR-01/14)")
        self.ensure_fixtures()
        # Wait for RabbitMQ queue to drain
        deadline = time.monotonic() + 30
        while time.monotonic() < deadline:
            _, ops, _ = self.req("GET", "/ops/health-matrix", token=self.staff_token)
            if ops.get("rabbitmq", {}).get("messages", 1) == 0:
                break
            time.sleep(1)

        acc = self.pg_query_json("account_db", "SELECT COALESCE(sum(balance),0)::bigint AS balance, COALESCE(sum(available_balance),0)::bigint AS available FROM accounts")[0]
        cash_rows = self.pg_query_json("account_db", "SELECT type::text, count(*)::int AS count, COALESCE(sum(amount),0)::bigint AS amount FROM cash_operations GROUP BY type")
        cash = {r["type"]: r for r in cash_rows}
        paid = self.pg_query_json("payment_db", "SELECT count(*)::int AS count, COALESCE(sum(amount),0)::bigint AS amount FROM payments WHERE status='SUCCEEDED'")[0]
        active_holds = self.pg_query_json("account_db", "SELECT count(*)::int AS c FROM holds WHERE status='ACTIVE'")[0]["c"]
        pending_tx = self.pg_query_json("transaction_db", "SELECT count(*)::int AS c FROM transactions WHERE status NOT IN ('COMPLETED','FAILED')")[0]["c"]
        bad_accounts = self.pg_query_json(
            "account_db",
            "SELECT count(*)::int AS c FROM accounts a WHERE available_balance < 0 OR balance < 0 "
            "OR available_balance <> balance - COALESCE((SELECT sum(amount) FROM holds h WHERE h.account_id=a.id AND h.status='ACTIVE'),0)",
        )[0]["c"]

        dep = cash.get("DEPOSIT", {}).get("amount", 0)
        wd = cash.get("WITHDRAWAL", {}).get("amount", 0)
        expected_balance = dep - wd - paid["amount"]

        tx_src = self.pg_query_json("transaction_db", "SELECT kind::text, status::text, count(*)::int AS count, COALESCE(sum(amount),0)::bigint AS amount FROM transactions GROUP BY kind, status")
        rpt_proj = self.pg_query_json("report_db", "SELECT kind::text, status::text, count(*)::int AS count, COALESCE(sum(amount),0)::bigint AS amount FROM activity_records GROUP BY kind, status")
        rpt_map = {(r["kind"], r["status"]): r for r in rpt_proj}

        info(f"Tổng nạp (account_db.cash_operations)      : {fmt_vnd(dep)}")
        info(f"Tổng rút (account_db.cash_operations)      : {fmt_vnd(wd)}")
        info(f"Tổng hóa đơn thành công (payment_db)       : {fmt_vnd(paid['amount'])} ({paid['count']} hóa đơn)")
        info(f"Tổng số dư kỳ vọng (Nạp − Rút − Hóa đơn)   : {BOLD}{fmt_vnd(expected_balance)}{RESET}")
        info(f"Tổng số dư thực tế (account_db.accounts)   : {BOLD}{fmt_vnd(acc['balance'])}{RESET}")
        info(f"Bất biến: activeHolds={active_holds} | stuckTx={pending_tx} | invalidAccounts={bad_accounts}")

        assert_true(acc["balance"] == expected_balance, f"Money conservation mismatch: {acc['balance']} != {expected_balance}")
        assert_true(active_holds == 0 and pending_tx == 0 and bad_accounts == 0, "Invariant failed!")

        total_tx = 0
        for row in tx_src:
            total_tx += row["count"]
            proj = rpt_map.get((row["kind"], row["status"]))
            assert_true(
                proj is not None and proj["count"] == row["count"] and proj["amount"] == row["amount"],
                f"Report projection mismatch for {row}: got {proj}",
            )
        info(f"Đối chiếu Read Model (report_db ↔ transaction_db): khớp {BOLD}{total_tx}/{total_tx}{RESET} giao dịch!")
        ok_msg("BẢO TOÀN TIỀN TUYỆT ĐỐI 100% XUYÊN 5 CSDL ĐỘC LẬP — KHÔNG LỆCH 1 ĐỒNG, KHÔNG SÓT HOLD!")

    # ------------------------------------------------------------------
    # SCENARIO 8: BIDIRECTIONAL TRANSFER DEADLOCK PREVENTION (A <-> B)
    # ------------------------------------------------------------------
    def scenario_8_deadlock_prevention(self) -> None:
        banner("KỊCH BẢN 8: CHỐNG DEADLOCK KHI CHUYỂN TIỀN NGƯỢC CHIỀU A ↔ B CÙNG LÚC")
        self.ensure_fixtures()
        st1, _, _ = self.deposit(self.acc_a["accountNumber"], 1_000_000, f"dl-a-{self.run_id}")
        st2, _, _ = self.deposit(self.acc_b["accountNumber"], 1_000_000, f"dl-b-{self.run_id}")
        assert_true(st1 in (200, 201) and st2 in (200, 201), "Deadlock funding failed")

        bal_a0, _ = self.balance_of(self.acc_a["id"], self.token_a)
        bal_b0, _ = self.balance_of(self.acc_b["id"], self.token_b)
        total_before = bal_a0 + bal_b0

        info(f"Trước test: A={fmt_vnd(bal_a0)} | B={fmt_vnd(bal_b0)} | Tổng={BOLD}{fmt_vnd(total_before)}{RESET}")
        info(f"Bắn đồng thời {BOLD}10 lệnh A → B (50.000đ){RESET} và {BOLD}10 lệnh B → A (50.000đ){RESET} cùng 1 thời điểm (20 luồng)...")

        def shoot(i: int):
            if i % 2 == 0:
                return self.req(
                    "POST", "/transactions/transfers",
                    {"fromAccountId": self.acc_a["id"], "toAccountNumber": self.acc_b["accountNumber"], "amount": 50_000, "description": "A to B"},
                    token=self.token_a, idem_key=f"dl-ab-{self.run_id}-{i}",
                )
            return self.req(
                "POST", "/transactions/transfers",
                {"fromAccountId": self.acc_b["id"], "toAccountNumber": self.acc_a["accountNumber"], "amount": 50_000, "description": "B to A"},
                token=self.token_b, idem_key=f"dl-ba-{self.run_id}-{i}",
            )

        t0 = time.perf_counter()
        with ThreadPoolExecutor(max_workers=20) as pool:
            results = list(pool.map(shoot, range(20)))
        ms = (time.perf_counter() - t0) * 1000

        completed = sum(1 for s, b, _ in results if s == 201 and isinstance(b, dict) and b.get("status") == "COMPLETED")
        errors_5xx = sum(1 for s, _, _ in results if s >= 500)
        bal_a1, _ = self.balance_of(self.acc_a["id"], self.token_a)
        bal_b1, _ = self.balance_of(self.acc_b["id"], self.token_b)
        total_after = bal_a1 + bal_b1

        info(f"Hoàn tất 20 lệnh ngược chiều trong {ms:.0f} ms → COMPLETED={GREEN}{completed}/20{RESET} | Lỗi 5xx/Deadlock={errors_5xx}")
        info(f"Sau test : A={fmt_vnd(bal_a1)} | B={fmt_vnd(bal_b1)} | Tổng={BOLD}{fmt_vnd(total_after)}{RESET}")

        assert_true(completed == 20 and errors_5xx == 0, f"Deadlock or failure detected: completed={completed}, 5xx={errors_5xx}")
        assert_true(bal_a1 == bal_a0 and bal_b1 == bal_b0 and total_after == total_before, "Conservation mismatch after bidirectional transfers")
        ok_msg("0 Deadlock, 20/20 giao dịch hoàn tất sạch — khóa thứ tự SELECT ... FOR UPDATE ORDER BY id ASC hoạt động chuẩn xác!")


def main() -> int:
    parser = argparse.ArgumentParser(description="MiniBank Cloud Resilience Demo Suite (OCI OKE)")
    parser.add_argument("--url", default=DEFAULT_BASE_URL, help=f"Base URL (default: {DEFAULT_BASE_URL})")
    parser.add_argument("--namespace", default=DEFAULT_NAMESPACE, help=f"K8s namespace (default: {DEFAULT_NAMESPACE})")
    parser.add_argument("--kubeconfig", default=DEFAULT_KUBECONFIG, help="Path to kubeconfig")
    parser.add_argument("--chill", action="store_true", help="Chạy nhanh 4 kịch bản trọng yếu (Race + Deadlock + Retry + Saga Rollback)")
    parser.add_argument("--all", action="store_true", help="Chạy tuần tự tất cả kịch bản")
    parser.add_argument("--scenario", help="Danh sách số kịch bản cách nhau dấu phẩy, vd: 1,8,2,3")
    args = parser.parse_args()

    client = CloudClient(args.url, args.namespace, args.kubeconfig)
    scenarios = {
        "1": ("Chống âm tiền — 20 lệnh chuyển đồng thời (Race Condition)", client.scenario_1_concurrency),
        "2": ("Chống trừ trùng — 5 lần retry cùng Idempotency-Key + 409 Conflict", client.scenario_2_idempotency),
        "3": ("Saga Rollback — EVN từ chối FAIL*, tự giải phóng Hold nguyên số dư", client.scenario_3_saga_rollback),
        "4": ("Bảo mật biên — Chống giả header X-User-*, chặn /internal/*", client.scenario_4_security),
        "5": ("Cô lập lỗi K8s — Tắt pod report-service, RabbitMQ giữ tin & đồng bộ bù", client.scenario_5_report_fault_isolation),
        "6": ("SIGKILL K8s — Giết nóng pod transaction-service giữa SLOW bill & RecoveryJob", client.scenario_6_sigkill_recovery),
        "7": ("Kiểm toán 5 DB — Chứng minh bảo toàn tiền & khớp Read Model 100%", client.scenario_7_reconcile_5dbs),
        "8": ("Chống Deadlock — 20 lệnh chuyển ngược chiều A ↔ B bắn cùng lúc", client.scenario_8_deadlock_prevention),
    }

    print(f"{BOLD}MiniBank Cloud Resilience Suite{RESET} → Target: {CYAN}{args.url}{RESET} (K8s ns: {args.namespace})")
    if args.chill:
        selected = ["1", "8", "2", "3"]
    elif args.all:
        selected = ["1", "8", "2", "3", "4", "5", "6", "7"]
    elif args.scenario:
        selected = [s.strip() for s in args.scenario.split(",") if s.strip() in scenarios]
    else:
        print("\nChọn kịch bản muốn trình diễn cho giảng viên:")
        for k, (label, _) in scenarios.items():
            print(f"  [{k}] {label}")
        print("  [C] Bộ CHILL nhanh (1: Race + 8: Deadlock + 2: Retry + 3: Saga Rollback)")
        print("  [A] Chạy toàn bộ (1 → 8)")
        choice = input("\nNhập lựa chọn (vd: C, 1,8,2 hoặc A): ").strip().upper()
        if choice == "C":
            selected = ["1", "8", "2", "3"]
        elif choice == "A":
            selected = ["1", "8", "2", "3", "4", "5", "6", "7"]
        else:
            selected = [s.strip() for s in choice.split(",") if s.strip() in scenarios]

    if not selected:
        print("Không có kịch bản hợp lệ nào được chọn.")
        return 1

    for k in selected:
        scenarios[k][1]()

    banner("TẤT CẢ KỊCH BẢN CHỨNG MINH ĐỘ BỀN VỮNG ĐỀU ĐẠT 100%!")
    return 0


if __name__ == "__main__":
    sys.exit(main())
