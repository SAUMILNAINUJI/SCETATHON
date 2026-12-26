import React, { createContext, useContext, useState } from 'react';
import { dataService } from '../services/dataService';

const AUTH_KEY = 'iswachh_auth_user';

export const ROLE_HOME = {
  Admin: '/admin',
  Supervisor: '/supervisor',
  Contractor: '/contractor',
  Worker: '/worker',
  Campus: '/campus',
};

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem(AUTH_KEY);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const login = (email, password) => {
    if (!email || !password || password.length < 4) {
      return { ok: false, error: 'Please enter a valid email and password (min 4 chars).' };
    }
    const users = dataService.getUsers();
    const found = users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
    if (!found) {
      return { ok: false, error: 'No account found with that email. Try a Demo login below.' };
    }
    localStorage.setItem(AUTH_KEY, JSON.stringify(found));
    setUser(found);
    return { ok: true, user: found };
  };

  const loginAsDemo = (role) => {
    const users = dataService.getUsers();
    const found = users.find((u) => u.role === role);
    if (!found) return null;
    localStorage.setItem(AUTH_KEY, JSON.stringify(found));
    setUser(found);
    return found;
  };

  const logout = () => {
    localStorage.removeItem(AUTH_KEY);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, loginAsDemo, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
