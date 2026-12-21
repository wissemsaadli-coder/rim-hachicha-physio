import type { ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';
import { PageLoader } from '../components/ui/Spinner';
import type { Permission, Role } from '../lib/types';
import { useAuth } from './AuthContext';

/** Requires a signed-in user. Users with a temporary password are sent to change it first. */
export function RequireAuth({ children }: { children?: ReactNode }) {
  const { user, isLoading } = useAuth();
  const location = useLocation();
  if (isLoading) return <PageLoader />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (user.mustChangePassword && location.pathname !== '/change-password') {
    return <Navigate to="/change-password" replace />;
  }
  return children ?? <Outlet />;
}

export function RequireRole({ roles, children }: { roles: Role[]; children?: ReactNode }) {
  const { user } = useAuth();
  if (!user || !roles.includes(user.role)) return <Navigate to="/app" replace />;
  return children ?? <Outlet />;
}

export function RequirePermission({ permission, children }: { permission: Permission; children?: ReactNode }) {
  const { can } = useAuth();
  if (!can(permission)) return <Navigate to="/app" replace />;
  return children ?? <Outlet />;
}

/** For the login and sign-up pages: signed-in users go where they were heading, or to `fallback`. */
export function RedirectIfAuthenticated({ children, fallback = '/app' }: { children: ReactNode; fallback?: string }) {
  const { user, isLoading } = useAuth();
  const location = useLocation();
  if (isLoading) return <PageLoader />;
  if (user) {
    const from = (location.state as { from?: string } | null)?.from;
    return <Navigate to={from && from.startsWith('/app') ? from : fallback} replace />;
  }
  return children;
}
