import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import api from '../lib/api';
import usePolling from '../hooks/usePolling';
import { resetCache } from '../lib/cache';

const AuthContext = createContext(null);
// only remembers that someone was signed in here, so the page can start in the right shape
const HINT = 'dc-signed-in';
const wasSignedIn = () => {
  try {
    return localStorage.getItem(HINT) === '1';
  } catch {
    return false;
  }
};

const NO_BADGES = { notifications: 0, requests: 0, messages: 0, reports: 0 };

export function AuthProvider({ children }) {
  const [user, setUserState] = useState(null);
  const userId = useRef(null);
  const [loading, setLoading] = useState(true);
  const [badges, setBadges] = useState(NO_BADGES);
  const [badgesReady, setBadgesReady] = useState(false);

  // nothing one person loaded may be shown to the next
  const setUser = useCallback((next) => {
    const id = next?._id || null;
    if (userId.current !== id) {
      if (userId.current) resetCache();
      setBadges(NO_BADGES);
      setBadgesReady(false);
    }
    userId.current = id;
    setUserState(next);
    try {
      if (id) localStorage.setItem(HINT, '1');
      else localStorage.removeItem(HINT);
    } catch {
      // storage blocked
    }
  }, []);

  useEffect(() => {
    api
      .get('/auth/me')
      .then((r) => setUser(r.data.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, [setUser]);

  const refreshBadges = useCallback(async () => {
    if (!user) return;
    try {
      const { data } = await api.get('/notifications/badges');
      setBadges(data);
    } catch (e) {
      if (e.status === 401) setUser(null); // cookie expired or account banned
    }
    setBadgesReady(true);
  }, [user, setUser]);

  // red dots in the nav refresh every 15 seconds
  usePolling(refreshBadges, user ? 15000 : null);

  const login = async (body) => {
    const { data } = await api.post('/auth/login', body);
    resetCache(); // drop what was loaded as a visitor
    setUser(data.user);
    return data.user;
  };

  const register = async (body) => {
    const { data } = await api.post('/auth/register', body);
    resetCache();
    setUser(data.user);
    return data.user;
  };

  const logout = async () => {
    await api.post('/auth/logout').catch(() => {});
    resetCache();
    setUser(null);
  };

  // still checking, but someone was signed in here last time
  const pending = loading && wasSignedIn();

  return (
    <AuthContext.Provider value={{ user, setUser, loading, pending, badgesReady, login, register, logout, badges, refreshBadges }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
