import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { accountApi } from '../../api/account/endpoints';
import { identityApi } from '../../api/identity/endpoints';
import { PATHS } from '../../app/paths';
import { useDebouncedValue } from '../../shared/hooks/useDebouncedValue';
import { Button } from '../../shared/ui/Button';

const SUGGEST_DEBOUNCE_MS = 250;
const MIN_QUERY_LENGTH = 2;
const MAX_SUGGESTIONS = 5;
const MAX_ACCOUNT_NUMBER_LENGTH = 10;
const DIGITS = /^\d+$/;

interface Props { initial?: string; autoFocus?: boolean; onSubmit?: (query: string) => void }

export function StaffSearchBox({ initial = '', autoFocus, onSubmit }: Props) {
  const navigate = useNavigate();
  const [input, setInput] = useState(initial);
  const [open, setOpen] = useState(false);
  const term = useDebouncedValue(input.trim(), SUGGEST_DEBOUNCE_MS);
  const ready = term.length >= MIN_QUERY_LENGTH;
  const isNumber = DIGITS.test(term) && term.length <= MAX_ACCOUNT_NUMBER_LENGTH;
  const customers = useQuery({ queryKey: ['users', 'suggest', term], queryFn: () => identityApi.searchUsers(term, 1), enabled: ready });
  const accounts = useQuery({ queryKey: ['accounts', 'suggest', term], queryFn: () => accountApi.findByNumber(term), enabled: ready && isNumber });
  const customerItems = (customers.data?.items ?? []).slice(0, MAX_SUGGESTIONS);
  const accountItems = isNumber ? (accounts.data ?? []).slice(0, MAX_SUGGESTIONS) : [];
  const loading = customers.isFetching || accounts.isFetching;
  const showList = open && ready && (loading || customerItems.length > 0 || accountItems.length > 0 || customers.isSuccess);

  function go(to: string) { setOpen(false); navigate(to); }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (onSubmit) { setOpen(false); onSubmit(input.trim()); return; }
    const first = accountItems[0] ? PATHS.staff.account(accountItems[0].id) : customerItems[0] && PATHS.staff.customer(customerItems[0].id);
    if (first) go(first);
  }

  return (
    <form onSubmit={submit} className="relative flex gap-2">
      <div className="relative flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-gray-400" />
        <input
          value={input}
          autoFocus={autoFocus}
          onChange={(e) => { setInput(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          placeholder="Họ tên, số điện thoại, email hoặc số tài khoản"
          aria-label="Tìm khách hàng hoặc tài khoản"
          className="h-11 w-full rounded-lg border border-gray-300 bg-white pl-10 pr-3 outline-none focus:ring-2 focus:ring-brand-600"
        />
        {showList && (
          // onMouseDown keeps focus on the input so the blur doesn't close the list before the click lands.
          <ul className="absolute z-20 mt-1 w-full overflow-hidden rounded-lg border border-gray-200 bg-white text-sm shadow-lg" onMouseDown={(e) => e.preventDefault()}>
            {accountItems.map((a) => (
              <li key={a.id}><button type="button" className="flex w-full justify-between gap-3 px-4 py-2 text-left hover:bg-brand-50" onClick={() => go(PATHS.staff.account(a.id))}>
                <span><span className="font-medium tracking-wider">{a.accountNumber}</span> · {a.ownerName}</span><span className="text-gray-500">Tài khoản</span>
              </button></li>
            ))}
            {customerItems.map((u) => (
              <li key={u.id}><button type="button" className="flex w-full justify-between gap-3 px-4 py-2 text-left hover:bg-brand-50" onClick={() => go(PATHS.staff.customer(u.id))}>
                <span><span className="font-medium">{u.fullName}</span> · {u.phone} · {u.email}</span><span className="text-gray-500">Khách hàng</span>
              </button></li>
            ))}
            {!loading && customerItems.length === 0 && accountItems.length === 0 && <li className="px-4 py-2 text-gray-500">Không có kết quả phù hợp</li>}
            {loading && customerItems.length === 0 && accountItems.length === 0 && <li className="px-4 py-2 text-gray-500">Đang tìm…</li>}
          </ul>
        )}
      </div>
      <Button type="submit">Tìm kiếm</Button>
    </form>
  );
}
