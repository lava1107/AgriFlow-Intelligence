import React, { createContext, useContext, useEffect, useState } from "react";
import { api } from "../services/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const token = localStorage.getItem("agriflow_token");
      const saved = localStorage.getItem("agriflow_user");
      if (!token || !saved) return null;
      return JSON.parse(saved);
    } catch {
      return null;
    }
  });
  const [authLoading, setAuthLoading] = useState(() => Boolean(localStorage.getItem("agriflow_token")));

  useEffect(() => {
    const token = localStorage.getItem("agriflow_token");
    if (!token) {
      setUser(null);
      setAuthLoading(false);
      return;
    }
    let active = true;
    api
      .getMe()
      .then((u) => {
        if (!active) return;
        setUser(u);
        localStorage.setItem("agriflow_user", JSON.stringify(u));
      })
      .catch(() => {
        if (!active) return;
        localStorage.removeItem("agriflow_token");
        localStorage.removeItem("agriflow_user");
        setUser(null);
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const handleUnauthorized = () => {
      localStorage.removeItem("agriflow_token");
      localStorage.removeItem("agriflow_user");
      setUser(null);
      setAuthLoading(false);
    };
    window.addEventListener("agriflow:unauthorized", handleUnauthorized);
    return () => window.removeEventListener("agriflow:unauthorized", handleUnauthorized);
  }, []);

  const signIn = async (username, password) => {
    const res = await api.login({ username, password });
    localStorage.setItem("agriflow_token", res.access_token);
    localStorage.setItem("agriflow_user", JSON.stringify(res.user));
    setUser(res.user);
    setAuthLoading(false);
    return res.user;
  };

  const registerAccount = async (payload) => {
    const res = await api.register(payload);
    localStorage.setItem("agriflow_token", res.access_token);
    localStorage.setItem("agriflow_user", JSON.stringify(res.user));
    setUser(res.user);
    setAuthLoading(false);
    return res.user;
  };

  const signOut = () => {
    localStorage.removeItem("agriflow_token");
    localStorage.removeItem("agriflow_user");
    setUser(null);
    setAuthLoading(false);
  };

  return (
    <AuthContext.Provider value={{ user, authLoading, signIn, registerAccount, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
