import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function getRoleHomePath(role: string): string {
  if (role === 'ADMIN') return '/admin';
  if (role === 'BROKER') return '/broker';
  return '/investor';
}

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F8FA] dark:bg-[#090E17]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#0F2A4A] border-t-transparent dark:border-emerald-400 dark:border-t-transparent" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  return <>{children}</>;
}

export function RoleRoute({
  allowed,
  children,
}: {
  allowed: Array<'ADMIN' | 'BROKER' | 'INVESTOR'>;
  children: React.ReactNode;
}) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F8FA] dark:bg-[#090E17]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#0F2A4A] border-t-transparent dark:border-emerald-400 dark:border-t-transparent" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (!allowed.includes(user.role)) {
    return <Navigate to="/403" replace />;
  }

  return <>{children}</>;
}
