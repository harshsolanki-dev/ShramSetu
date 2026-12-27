import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest } from '@/lib/api';

const AuthContext = createContext(null);

export const ROLE_LABELS = {
  company_admin: 'Company Admin',
  site_manager: 'Site Manager',
  worker: 'Worker',
};

export function getDashboardPath(role) {
  if (role === 'company_admin') return '/admin';
  if (role === 'site_manager') return '/manager';
  if (role === 'worker') return '/worker';
  return '/login';
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [company, setCompany] = useState(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const data = await apiRequest('/auth/me');
      setUser(data.user);
      setCompany(data.company);
      return data;
    } catch {
      setUser(null);
      setCompany(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = useCallback(async (credentials) => {
    const data = await apiRequest('/auth/login', {
      method: 'POST',
      body: credentials,
    });
    setUser(data.user);
    setCompany(data.company);
    return data;
  }, []);

  const register = useCallback(async (payload) => {
    const data = await apiRequest('/auth/register', {
      method: 'POST',
      body: payload,
    });
    setUser(data.user);
    setCompany(data.company);
    return data;
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } finally {
      setUser(null);
      setCompany(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        company,
        loading,
        isAuthenticated: Boolean(user),
        login,
        register,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
