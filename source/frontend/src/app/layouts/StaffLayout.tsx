import { OfflineBanner } from '../../shared/network/OfflineBanner';
import { STAFF_NAV } from '../nav';
import { PATHS } from '../paths';
import { AppShell } from './AppShell';

export function StaffLayout() {
  return (
    <>
      <OfflineBanner />
      <AppShell nav={STAFF_NAV} profilePath={PATHS.staff.profile} brandLabel='Quầy giao dịch' dark />
    </>
  );
}
