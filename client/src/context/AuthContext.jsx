import { createContext, useContext, useEffect, useState } from 'react';
import http from '../services/api';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    http.get('/auth/me').then(setUser).catch(() => {}).finally(() => setReady(true));
  }, []);

  const signIn = async (url, body) => {
    const data = await http.post(url, body);
    setUser(data.user);
    return data.user;
  };
  const value = {
    user, setUser,
    isStaff: user?.role === 'admin' || user?.role === 'librarian',
    isAdmin: user?.role === 'admin',
    login: (body) => signIn('/auth/login', body),
    register: (body) => signIn('/auth/register', body),
    logout: async () => { await http.post('/auth/logout'); setUser(null); },
  };
  if (!ready) return <p className="p-10 text-center text-slate-500">Loading…</p>;
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
