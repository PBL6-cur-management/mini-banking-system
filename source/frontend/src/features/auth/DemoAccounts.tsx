import { ChevronDown } from 'lucide-react';
import { useState } from 'react';

interface DemoAccount {
  label: string;
  email: string;
  password: string;
}

const DEMO_ACCOUNTS: DemoAccount[] = [
  { label: 'Nhân viên — Lê Minh Quân', email: 'staff@minibank.local', password: 'Staff@123' },
  { label: 'Khách hàng — Nguyễn Văn An', email: 'an@minibank.local', password: 'Customer@123' },
  { label: 'Khách hàng — Trần Thị Bình', email: 'binh@minibank.local', password: 'Customer@123' },
];

export function DemoAccounts({ onPick }: { onPick: (email: string, password: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-7 border-t border-gray-200 text-sm">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="demo-account-toggle"
      >
        <span>
          <span className="demo-account-title">Tài khoản demo</span>
          <span className="demo-account-caption">Chọn để điền nhanh</span>
        </span>
        <ChevronDown className={open ? 'demo-chevron is-open' : 'demo-chevron'} />
      </button>
      {open && (
        <ul className="demo-account-list">
          {DEMO_ACCOUNTS.map((a) => (
            <li key={a.email}>
              <button
                type="button"
                onClick={() => onPick(a.email, a.password)}
                className="demo-account-option"
              >
                <span className="block font-medium text-ink">{a.label}</span>
                <span className="text-xs text-gray-500">{a.email}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
