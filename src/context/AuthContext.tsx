import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, registerUnauthorizedHandler, setAccessToken } from '../api/client';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: 'ADMIN' | 'BROKER' | 'INVESTOR';
  isActive: boolean;
  brokerApproved: boolean;
  kycStatus: 'NOT_SUBMITTED' | 'PENDING' | 'APPROVED' | 'REJECTED';
  kycDocs: Array<{ url: string; publicId?: string; name?: string; idType?: string; idLabel?: string }>;
  kycReason: string | null;
  createdAt: string;
}

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<UserProfile>;
  register: (payload: {
    name: string;
    email: string;
    phone: string;
    password: string;
    role: 'INVESTOR' | 'BROKER';
  }) => Promise<UserProfile>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const clearAuth = useCallback(() => {
    setAccessToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    registerUnauthorizedHandler(clearAuth);
    let mounted = true;

    (async () => {
      try {
        const data = await apiRequest<{ accessToken: string; user: UserProfile }>('/auth/refresh', {
          method: 'POST',
          skipAuthRefresh: true,
        });
        if (mounted) {
          setAccessToken(data.accessToken);
          setUser(data.user);
        }
      } catch {
        if (mounted) {
          setAccessToken(null);
          setUser(null);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [clearAuth]);

  const login = useCallback(async (email: string, password: string) => {
    const data = await apiRequest<{ accessToken: string; user: UserProfile }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
      skipAuthRefresh: true,
    });
    setAccessToken(data.accessToken);
    setUser(data.user);
    return data.user;
  }, []);

  const register = useCallback(
    async (payload: {
      name: string;
      email: string;
      phone: string;
      password: string;
      role: 'INVESTOR' | 'BROKER';
    }) => {
      const data = await apiRequest<{ accessToken: string; user: UserProfile }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
        skipAuthRefresh: true,
      });
      setAccessToken(data.accessToken);
      setUser(data.user);
      return data.user;
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST', skipAuthRefresh: true });
    } catch {
      // Ignore logout error
    } finally {
      clearAuth();
    }
  }, [clearAuth]);

  const refreshUser = useCallback(async () => {
    const me = await apiRequest<UserProfile>('/auth/me');
    setUser(me);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
