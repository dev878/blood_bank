import { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { setTokenGetter, setUnauthorizedHandler } from '../api/client';
import * as authAPI from '../api/auth';

const TOKEN_KEY = 'bloodbridge.token';
const USER_KEY = 'bloodbridge.user';

const AuthContext = createContext(null);

function readStoredToken() {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function readStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => {
    const initial = readStoredToken();
    setTokenGetter(() => initial);
    return initial;
  });
  const [user, setUser] = useState(() => readStoredUser());
  const [checkingSession, setCheckingSession] = useState(false);

  const persistSession = useCallback((userData, jwtToken) => {
    try {
      if (jwtToken) localStorage.setItem(TOKEN_KEY, jwtToken);
      if (userData) localStorage.setItem(USER_KEY, JSON.stringify(userData));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const clearSession = useCallback(() => {
    try {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const login = useCallback(
    (userData, jwtToken) => {
      setTokenGetter(() => jwtToken);
      setUser(userData);
      setToken(jwtToken);
      persistSession(userData, jwtToken);
    },
    [persistSession]
  );

  const logout = useCallback(() => {
    setTokenGetter(() => null);
    setUser(null);
    setToken(null);
    clearSession();
  }, [clearSession]);

  const register = useCallback(
    (userData, jwtToken) => {
      setTokenGetter(() => jwtToken);
      setUser(userData);
      setToken(jwtToken);
      persistSession(userData, jwtToken);
    },
    [persistSession]
  );

  const refreshUser = useCallback(async () => {
    try {
      const res = await authAPI.me();
      if (res?.user) {
        setUser(res.user);
        const currentToken = readStoredToken();
        persistSession(res.user, currentToken);
        return res.user;
      }
    } catch {
      // ignore transient failures
    }
    return null;
  }, [persistSession]);

  const updateUserPatch = useCallback(
    (patch) => {
      setUser((prev) => {
        if (!prev) return prev;
        const next = { ...prev, ...patch };
        persistSession(next, readStoredToken());
        return next;
      });
    },
    [persistSession]
  );

  useEffect(() => {
    setTokenGetter(() => token);
  }, [token]);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  // Verify persisted token on initial mount
  useEffect(() => {
    let active = true;
    const storedToken = readStoredToken();
    if (!storedToken) return undefined;

    setCheckingSession(true);
    authAPI
      .me()
      .then((res) => {
        if (!active) return;
        if (res?.user) {
          setUser(res.user);
          persistSession(res.user, storedToken);
        }
      })
      .catch(() => {
        // 401 handled by interceptor; ignore transient network error
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });

    return () => {
      active = false;
    };
  }, [persistSession]);

  const isAuthenticated = Boolean(token && user);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated,
        checkingSession,
        login,
        logout,
        register,
        refreshUser,
        updateUserPatch,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}
