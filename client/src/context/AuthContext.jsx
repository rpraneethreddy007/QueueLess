import { useCallback, useEffect, useState } from "react";

import AuthContext from "./auth-context.js";

import {
  initializeCsrf,
  loginUser,
  getCurrentUser,
  logoutUser,
} from "../lib/api.js";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [memberships, setMemberships] = useState([]);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);

  const refreshUser = useCallback(async () => {
    const result = await getCurrentUser();

    setUser(result.user);
    setMemberships(result.memberships);

    return result.user;
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function restoreSession() {
      try {
        await initializeCsrf();

        const result = await getCurrentUser();

        if (isMounted) {
          setUser(result.user);
          setMemberships(result.memberships);
          setAuthError(null);
        }
      } catch (error) {
        if (isMounted) {
          if (error.status === 401) {
            setUser(null);
            setMemberships([]);
            setAuthError(null);
          } else {
            setAuthError(error.message);
            setUser(null);
            setMemberships([]);
          }
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    restoreSession();

    return () => {
      isMounted = false;
    };
  }, []);

  const login = useCallback(async (email, password) => {
    await loginUser(email, password);

    const result = await getCurrentUser();

    setUser(result.user);
    setMemberships(result.memberships);
    setAuthError(null);

    return result.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutUser();
    } catch (error) {
      // If logout fails, restore a usable CSRF token.
      try {
        await initializeCsrf();
      } catch {
        // Backend may be unavailable.
      }

      throw error;
    }

    setUser(null);
    setMemberships([]);
    setAuthError(null);

    // Logout destroyed the previous session.
    // Establish a fresh anonymous session for future login.
    try {
      await initializeCsrf();
    } catch (error) {
      setAuthError(error.message);
    }
  }, []);

  const value = {
    user,
    memberships,
    loading,
    authError,
    isAuthenticated: Boolean(user),
    login,
    logout,
    refreshUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
