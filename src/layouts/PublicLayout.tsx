import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getRoleHomePath } from '../routes/RouteGuards';

export function PublicLayout({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8FA] dark:bg-[#090E17] text-[#111827] dark:text-slate-100">
      <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4">
          {/* Zone 1: Single-line brand wordmark */}
          <Link
            to="/"
            className="font-display text-xl font-bold tracking-tight text-[#0F2A4A] dark:text-white whitespace-nowrap shrink-0"
          >
            PropSlice
          </Link>

          {/* Zone 2: Clean text navigation links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <Link to="/properties" className="hover:text-[#0F2A4A] dark:hover:text-white hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Marketplace
            </Link>
            <Link to="/secondary" className="hover:text-[#0F2A4A] dark:hover:text-white hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Secondary Market
            </Link>
            <a href="/#how-it-works" className="hover:text-[#0F2A4A] dark:hover:text-white hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              How It Works
            </a>
            <Link to="/api-docs" className="hover:text-[#0F2A4A] dark:hover:text-white hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              API Docs
            </Link>
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="flex items-center shrink-0">
            {user ? (
              <Link
                to={getRoleHomePath(user.role)}
                className="rounded-lg bg-[#0F2A4A] dark:bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-[#173d6b] dark:hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0"
              >
                Open Dashboard
              </Link>
            ) : (
              <Link
                to="/login"
                className="rounded-lg bg-[#0F2A4A] dark:bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-[#173d6b] dark:hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0"
              >
                Sign In
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="mx-auto max-w-7xl px-6 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <span className="font-display text-base font-bold text-[#0F2A4A] dark:text-white">PropSlice</span>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              This is an academic project. No real money or securities are involved.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs text-slate-600 dark:text-slate-400">
            <Link to="/properties" className="hover:text-[#0F2A4A] dark:hover:text-white">Marketplace</Link>
            <Link to="/secondary" className="hover:text-[#0F2A4A] dark:hover:text-white">Secondary Market</Link>
            <Link to="/api-docs" className="hover:text-[#0F2A4A] dark:hover:text-white">API Reference</Link>
            <Link to="/signup" className="hover:text-[#0F2A4A] dark:hover:text-white">Create Account</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
