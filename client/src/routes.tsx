import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import { RedirectIfAuthenticated, RequireAuth, RequirePermission, RequireRole } from './auth/guards';
import { PageLoader } from './components/ui/Spinner';
import { PublicLayout } from './layouts/PublicLayout';
import { HomePage } from './pages/public/HomePage';
import { NotFoundPage } from './pages/public/NotFoundPage';

// The signed-in area is loaded on demand so the public site stays light.
const AppLayout = lazy(() => import('./layouts/AppLayout').then((m) => ({ default: m.AppLayout })));
const OverviewPage = lazy(() => import('./pages/app/OverviewPage').then((m) => ({ default: m.OverviewPage })));
const AccountPage = lazy(() => import('./pages/app/AccountPage').then((m) => ({ default: m.AccountPage })));
const UsersPage = lazy(() => import('./pages/app/UsersPage').then((m) => ({ default: m.UsersPage })));
const UserDetailPage = lazy(() => import('./pages/app/UserDetailPage').then((m) => ({ default: m.UserDetailPage })));
const AgendaPage = lazy(() => import('./pages/app/AgendaPage').then((m) => ({ default: m.AgendaPage })));
const SchedulePage = lazy(() => import('./pages/app/SchedulePage').then((m) => ({ default: m.SchedulePage })));
const BookPage = lazy(() => import('./pages/app/BookPage').then((m) => ({ default: m.BookPage })));
const MyAppointmentsPage = lazy(() => import('./pages/app/MyAppointmentsPage').then((m) => ({ default: m.MyAppointmentsPage })));
const MyTreatmentPage = lazy(() => import('./pages/app/MyTreatmentPage').then((m) => ({ default: m.MyTreatmentPage })));
const MyBillsPage = lazy(() => import('./pages/app/MyBillsPage').then((m) => ({ default: m.MyBillsPage })));
const MyInvoicePage = lazy(() => import('./pages/app/MyInvoicePage').then((m) => ({ default: m.MyInvoicePage })));
const BillingPage = lazy(() => import('./pages/app/BillingPage').then((m) => ({ default: m.BillingPage })));
const InvoicePage = lazy(() => import('./pages/app/InvoicePage').then((m) => ({ default: m.InvoicePage })));
const LoginPage = lazy(() => import('./pages/auth/LoginPage').then((m) => ({ default: m.LoginPage })));
const ChangePasswordPage = lazy(() => import('./pages/auth/ChangePasswordPage').then((m) => ({ default: m.ChangePasswordPage })));

export function AppRoutes() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<HomePage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
        <Route
          path="/login"
          element={
            <RedirectIfAuthenticated>
              <LoginPage />
            </RedirectIfAuthenticated>
          }
        />
        <Route
          path="/change-password"
          element={
            <RequireAuth>
              <ChangePasswordPage />
            </RequireAuth>
          }
        />
        <Route path="/app" element={<RequireAuth />}>
          <Route element={<AppLayout />}>
            <Route index element={<OverviewPage />} />
            <Route path="account" element={<AccountPage />} />
            <Route element={<RequireRole roles={['client']} />}>
              <Route path="appointments" element={<MyAppointmentsPage />} />
              <Route path="book" element={<BookPage />} />
              <Route path="treatment" element={<MyTreatmentPage />} />
              <Route path="bills" element={<MyBillsPage />} />
              <Route path="bills/:id" element={<MyInvoicePage />} />
            </Route>
            <Route path="billing" element={<RequirePermission permission="billing.read" />}>
              <Route index element={<BillingPage />} />
              <Route path=":id" element={<InvoicePage />} />
            </Route>
            <Route path="agenda" element={<RequirePermission permission="appointments.read" />}>
              <Route index element={<AgendaPage />} />
            </Route>
            <Route path="schedule" element={<RequirePermission permission="schedule.read" />}>
              <Route index element={<SchedulePage />} />
            </Route>
            <Route path="clients" element={<RequirePermission permission="patients.read" />}>
              <Route index element={<UsersPage role="client" />} />
              <Route path=":id" element={<UserDetailPage role="client" />} />
            </Route>
            <Route path="team" element={<RequireRole roles={['admin']} />}>
              <Route index element={<UsersPage role="staff" />} />
              <Route path=":id" element={<UserDetailPage role="staff" />} />
            </Route>
            <Route path="*" element={<Navigate to="/app" replace />} />
          </Route>
        </Route>
      </Routes>
    </Suspense>
  );
}
