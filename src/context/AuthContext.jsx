import React, { createContext, useContext, useState, useEffect } from 'react';
import { apiClient } from '../services/apiClient';

export const ROLE_HOME = {
  Admin: '/admin',
  Supervisor: '/supervisor',
  Contractor: '/contractor',
  Worker: '/worker',
  Campus: '/campus',
};

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiClient
      .get('/auth/me')
      .then((res) => setUser(res.data.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  const login = async (email, password) => {
    try {
      const res = await apiClient.post('/auth/login', { email, password });
      setUser(res.data.user);
      return { ok: true, user: res.data.user };
    } catch (err) {
      return {
        ok: false,
        error: err?.response?.data?.error || 'Invalid email or password.',
      };
    }
  };

  const loginAsDemo = async (role) => {
    try {
      const res = await apiClient.post('/auth/demo', { role });
      setUser(res.data.user);
      return { ok: true, user: res.data.user };
    } catch (err) {
      return {
        ok: false,
        error: err?.response?.data?.error || 'Demo login is disabled.',
      };
    }
  };

  const logout = async () => {
    try {
      await apiClient.post('/auth/logout');
    } finally {
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, loginAsDemo, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
