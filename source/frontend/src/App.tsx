import { useEffect, useState } from 'react';
import { getHealth } from './api/client';

export function App() {
  const [status, setStatus] = useState('...');

  useEffect(() => {
    getHealth().then(
      (health) => setStatus(health.status),
      () => setStatus('unreachable'),
    );
  }, []);

  return (
    <main>
      <h1>MiniBank</h1>
      <p>API Gateway: {status}</p>
    </main>
  );
}
