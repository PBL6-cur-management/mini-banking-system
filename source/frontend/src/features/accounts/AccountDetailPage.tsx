import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { PATHS } from '../../app/paths';
import { Button } from '../../shared/ui/Button';
import { PageHeader } from '../../shared/ui/PageHeader';
import { AccountDetailView } from './AccountDetailView';
import { CloseAccountDialog } from './CloseAccountDialog';

export function AccountDetailPage() {
  const { id = '' } = useParams();
  const [closing, setClosing] = useState(false);
  return (
    <>
      <Link to={PATHS.accounts} className="mb-4 inline-flex items-center gap-1 text-brand-600">
        <ArrowLeft aria-hidden="true" className="size-4 shrink-0" />
        Tài khoản
      </Link>
      <PageHeader title="Chi tiết tài khoản" />
      <AccountDetailView
        accountId={id}
        mode="customer"
        actions={
          <Button variant="ghost" onClick={() => setClosing(true)}>
            Đóng tài khoản
          </Button>
        }
      />
      {closing && <CloseAccountDialog accountId={id} onClose={() => setClosing(false)} />}
    </>
  );
}
