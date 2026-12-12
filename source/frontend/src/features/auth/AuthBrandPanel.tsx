import { ArrowDownLeft, ArrowUpRight, Landmark } from 'lucide-react';

export function AuthBrandPanel() {
  return (
    <aside className="auth-brand-panel" aria-label="Giới thiệu MiniBank">
      <div className="auth-brand-copy">
        <p className="auth-brand-kicker">
          <Landmark className="size-4" aria-hidden="true" />
          Ngân hàng mô phỏng
        </p>
        <h2>Quản lý tài khoản,<br />thanh toán rõ ràng.</h2>
        <p>
          Trải nghiệm chuyển tiền, thanh toán hóa đơn và theo dõi giao dịch trong môi trường học tập an toàn.
        </p>
      </div>

      <div className="auth-preview" aria-hidden="true">
        <div className="auth-preview-top">
          <span>MiniBank</span>
          <span className="auth-preview-status">Tài khoản mô phỏng</span>
        </div>
        <div className="auth-preview-account">
          <span>Số dư khả dụng</span>
          <strong>6.000.000 đ</strong>
        </div>
        <div className="auth-preview-actions">
          <div>
            <span className="auth-preview-action-icon"><ArrowUpRight className="size-5" /></span>
            <span>Chuyển tiền</span>
          </div>
          <div>
            <span className="auth-preview-action-icon"><ArrowDownLeft className="size-5" /></span>
            <span>Giao dịch</span>
          </div>
        </div>
      </div>
    </aside>
  );
}
