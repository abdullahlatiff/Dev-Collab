import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from '../lib/api';
import usePolling from '../hooks/usePolling';

const AuthContext = createContext(null);
const NO_BADGES = { notifications: 0, requests: 0, messages: 0, reports: 0 };

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [badges, setBadges] = useState(NO_BADGES);

  useEffect(() => {
    api
      .get('/auth/me')
      .then((r) => setUser(r.data.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  const refreshBadges = useCallback(async () => {
    if (!user) return;
    try {
      const { data } = await api.get('/notifications/badges');
      setBadges(data);
    } catch (e) {
      if (e.status === 401) setUser(null); // cookie expired or account banned
    }
  }, [user]);

  // red dots in the nav refresh every 15 seconds
  usePolling(refreshBadges, user ? 15000 : null);

  const login = async (body) => {
    const { data } = await api.post('/auth/login', body);
    setUser(data.user);
    return data.user;
  };

  const register = async (body) => {
    const { data } = await api.post('/auth/register', body);
    setUser(data.user);
    return data.user;
  };

  const logout = async () => {
    await api.post('/auth/logout').catch(() => {});
    setUser(null);
    setBadges(NO_BADGES);
  };

  return (
    <AuthContext.Provider value={{ user, setUser, loading, login, register, logout, badges, refreshBadges }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
