import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../../../app/providers/AuthProvider';
import { AppLoading } from '../../../shared/components/AppLoading';
import { Button } from '../../../shared/components/Button';
import { accessRole, canAccessView, effectiveHome } from '../../../shared/utils/accessPolicy';

interface ProtectedRouteProps {
  children: React.ReactNode;
  roles?: string[];
}

function NoAccess({ onLogout }: { onLogout: () => void }) {
  return (
    <div role="alert" className="grid min-h-[60vh] place-items-center p-6">
      <div className="w-full max-w-md space-y-4 rounded-2xl border border-gray-200 bg-white p-6 text-center shadow-sm">
        <ShieldAlert size={36} className="mx-auto text-amber-500" aria-hidden="true" />
        <h1 className="text-xl font-bold text-gray-900">Tu perfil no tiene pantallas habilitadas</h1>
        <p className="text-sm leading-6 text-gray-600">Pide a un administrador que revise tu rol o tus sucursales asignadas.</p>
        <Button variant="secondary" fullWidth onClick={onLogout}>Cerrar sesión</Button>
      </div>
    </div>
  );
}

export function ProtectedRoute({ children, roles }: ProtectedRouteProps) {
  const { user, isLoading, selectedBranch, logout } = useAuth();
  const location = useLocation();
  if (isLoading) return <div className="min-h-screen grid place-items-center bg-[#f7f7ef]"><AppLoading /></div>;
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  const role = accessRole(user, selectedBranch?.id);
  if (!canAccessView(role, location.pathname, user) || (roles && !roles.includes(user.role))) {
    const home = effectiveHome(user, selectedBranch?.id);
    // Never redirect to a view the account cannot open either (unknown role, per-branch read-only profile).
    if (home === location.pathname || !canAccessView(role, home, user)) return <NoAccess onLogout={logout} />;
    return <Navigate to={home} replace />;
  }
  return <>{children}</>;
}
