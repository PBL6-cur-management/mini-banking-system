import { ApiRequestError } from '../../api/client';
import { describeError } from '../errors/error-messages';
import { Button } from './Button';

export function ErrorState({ error, onRetry, title = 'Không tải được dữ liệu' }: {
  error: unknown;
  onRetry?: () => void;
  title?: string;
}) {
  const requestId = error instanceof ApiRequestError ? error.body.requestId : null;
  return (
    <div role="alert" className='flex max-w-prose flex-col items-start gap-3 py-6'>
      <h2 className='text-lg font-semibold'>{title}</h2>
      <p className='text-gray-500'>{describeError(error)}</p>
      {requestId && <p className='text-xs text-gray-500'>Mã yêu cầu: {requestId}</p>}
      {onRetry && <Button variant='secondary' onClick={onRetry}>Thử lại</Button>}
    </div>
  );
}
