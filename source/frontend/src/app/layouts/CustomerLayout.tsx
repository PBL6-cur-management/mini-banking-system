import { OfflineBanner } from '../../shared/network/OfflineBanner';
import { CUSTOMER_NAV } from '../nav';
import { PATHS } from '../paths';
import { AppShell } from './AppShell';

export function CustomerLayout() {
  return (
    <>
      <OfflineBanner />
      <AppShell nav={CUSTOMER_NAV} profilePath={PATHS.profile} brandLabel='Ngân hàng số' />
    </>
  );
}
