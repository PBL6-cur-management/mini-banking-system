import { Link } from 'react-router';
import { PATHS } from './paths';

export function NotFoundPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 bg-surface px-4 text-center">
      <p className="text-5xl font-bold text-brand-600">404</p>
      <h1 className="text-xl font-semibold text-ink">Không tìm thấy trang</h1>
      <Link to={PATHS.home} className="text-brand-600 hover:underline">
        Về trang chủ
      </Link>
    </main>
  );
}
