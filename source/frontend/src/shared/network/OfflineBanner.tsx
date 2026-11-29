import { useOnlineStatus } from './useOnlineStatus';

export function OfflineBanner() {
  return useOnlineStatus() ? null : (
    <div role='status' className='sticky top-0 z-40 bg-warning py-2 text-center text-sm text-white'>
      Mất kết nối mạng. Dữ liệu có thể chưa cập nhật.
    </div>
  );
}
