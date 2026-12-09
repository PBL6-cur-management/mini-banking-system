import { StaffSoaOpsPage } from '../features/staff-ops/StaffSoaOpsPage';
import { Navigate, createBrowserRouter } from 'react-router';
import { RequireRole } from '../auth/RequireRole';
import { LoginPage } from '../features/auth/LoginPage';
import { RegisterPage } from '../features/auth/RegisterPage';
import { DashboardPage } from '../features/dashboard/DashboardPage';
import { ProfilePage } from '../features/profile/ProfilePage';
import { CustomerSearchPage } from '../features/staff-customers/CustomerSearchPage';
import { StaffCustomerPage } from '../features/staff-customers/StaffCustomerPage';
import { AuthLayout } from './layouts/AuthLayout';
import { CustomerLayout } from './layouts/CustomerLayout';
import { StaffLayout } from './layouts/StaffLayout';
import { NotFoundPage } from './NotFoundPage';
import { PATHS } from './paths';
import { AccountsPage } from '../features/accounts/AccountsPage';
import { AccountDetailPage } from '../features/accounts/AccountDetailPage';
import { BeneficiariesPage } from '../features/beneficiaries/BeneficiariesPage';
import { CounterPage } from '../features/staff-counter/CounterPage';
import { StaffAccountPage } from '../features/staff-accounts/StaffAccountPage';
import { TransferPage } from '../features/transfer/TransferPage';
import { TransactionsPage } from '../features/transactions/TransactionsPage';
import { TransactionDetailPage } from '../features/transactions/TransactionDetailPage';
import { TransactionResultPage } from '../features/transactions/TransactionResultPage';
import { ReceiptPage } from '../features/transactions/ReceiptPage';
import { TransactionMonitorPage } from '../features/staff-transactions/TransactionMonitorPage';
import { StaffTransactionPage } from '../features/staff-transactions/StaffTransactionPage';
import { BillsPage } from '../features/payments/BillsPage';
import { ReportsPage } from '../features/reports/ReportsPage';
import { StaffReportsPage } from '../features/reports/StaffReportsPage';

export const router = createBrowserRouter([
  {
    element: <AuthLayout />,
    children: [
      { path: PATHS.login, element: <LoginPage /> },
      { path: PATHS.register, element: <RegisterPage /> },
    ],
  },
  {
    element: <RequireRole role="CUSTOMER" />,
    children: [
      {
        element: <CustomerLayout />,
        children: [
          { path: PATHS.home, element: <DashboardPage /> },
          { path: PATHS.accounts, element: <AccountsPage /> },
          { path: PATHS.beneficiaries, element: <BeneficiariesPage /> },
          { path: '/accounts/:id', element: <AccountDetailPage /> },
          { path: PATHS.transfer, element: <TransferPage /> },
          { path: PATHS.bills, element: <BillsPage /> },
          { path: PATHS.reports, element: <ReportsPage /> },
          { path: PATHS.transactions, element: <TransactionsPage /> },
          { path: '/transactions/:id', element: <TransactionDetailPage /> },
          { path: '/transactions/:id/result', element: <TransactionResultPage /> },
          { path: PATHS.profile, element: <ProfilePage /> },
        ],
      },
      { path: '/transactions/:id/receipt', element: <ReceiptPage /> },
    ],
  },
  {
    element: <RequireRole role="STAFF" />,
    children: [
      {
        element: <StaffLayout />,
        children: [
          { path: PATHS.staff.root, element: <Navigate to={PATHS.staff.customers} replace /> },
          { path: PATHS.staff.customers, element: <CustomerSearchPage /> },
          { path: PATHS.staff.counter, element: <CounterPage /> },
          { path: '/staff/accounts/:id', element: <StaffAccountPage /> },
          { path: PATHS.staff.customerPattern, element: <StaffCustomerPage /> },
          { path: PATHS.staff.soaOps, element: <StaffSoaOpsPage /> },
          { path: PATHS.staff.transactions, element: <TransactionMonitorPage /> },
          { path: PATHS.staff.reports, element: <StaffReportsPage /> },
          { path: '/staff/transactions/:id', element: <StaffTransactionPage /> },
          { path: PATHS.staff.profile, element: <ProfilePage /> },
        ],
      },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
]);
