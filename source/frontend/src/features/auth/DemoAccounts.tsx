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
    <div className="mt-6 rounded-lg border border-gray-200 bg-white text-sm">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between px-4 py-3 font-medium text-gray-600"
      >
        Tài khoản demo
        <ChevronDown className={`size-4 transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <ul className="divide-y divide-gray-100 border-t border-gray-100">
          {DEMO_ACCOUNTS.map((a) => (
            <li key={a.email}>
              <button
                type="button"
                onClick={() => onPick(a.email, a.password)}
                className="w-full px-4 py-2.5 text-left hover:bg-brand-50"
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
