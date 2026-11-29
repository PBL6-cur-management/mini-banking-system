import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';
import { registerErrorMessages } from './shared/errors/error-messages';
import { ACCOUNT_ERROR_MESSAGES } from './api/account/error-messages';

registerErrorMessages(ACCOUNT_ERROR_MESSAGES);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
