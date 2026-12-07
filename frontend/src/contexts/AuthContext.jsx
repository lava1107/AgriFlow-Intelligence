import React, { createContext, useContext, useEffect, useState } from "react";
import { api } from "../services/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem("agriflow_user");
      return saved ? JSON.parse(saved) : { username: "admin", full_name: "Dr. Arjun Veerappan (Demo Admin)", role: "admin" };
    } catch {
      return { username: "admin", full_name: "Demo Administrator", role: "admin" };
    }
  });

  useEffect(() => {
    const token = localStorage.getItem("agriflow_token");
    if (token) {
      api.getMe().then((u) => {
        setUser(u);
        localStorage.setItem("agriflow_user", JSON.stringify(u));
      }).catch(() => {});
    }
  }, []);

  const signIn = async (username, password) => {
    const res = await api.login({ username, password });
    localStorage.setItem("agriflow_token", res.access_token);
    localStorage.setItem("agriflow_user", JSON.stringify(res.user));
    setUser(res.user);
    return res.user;
  };

  const signOut = () => {
    localStorage.removeItem("agriflow_token");
    localStorage.removeItem("agriflow_user");
    setUser({ username: "guest", full_name: "Hackathon Judge View", role: "admin" });
  };

  return (
    <AuthContext.Provider value={{ user, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
