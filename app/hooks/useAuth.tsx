// app/hooks/useAuth.ts
"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

type User = {
  id: string;
  email: string;
  name?: string | null;
  /** Unique name other players see; null until picked. */
  username?: string | null;
  emailVerified?: boolean;
  isAdmin?: boolean;
  /** Owners decide who is an admin or an owner. */
  isOwner?: boolean;
  isFounder?: boolean;
  subscriptionTier?: string | null;
  subscriptionEnds?: string | null;
  /** Account icon ({ glyph, bg, fg }); see topicDraft/avatar.ts. */
  avatar?: unknown;
};

type AuthContextValue = {
  user: User | null;
  token: string | null;
  /** False until the saved sign-in has been read and checked, so pages don't show the signed-out view by mistake. */
  ready: boolean;
  setAuth: (token: string | null, user: User | null) => void;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);
const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  function setAuth(t: string | null, u: User | null) {
    setReady(true);
    setToken(t);
    setUser(u);
    if (!t || !u) {
      localStorage.removeItem("authToken");
      localStorage.removeItem("authUser");
    } else {
      localStorage.setItem("authToken", t);
      localStorage.setItem("authUser", JSON.stringify(u));
    }
  }

  useEffect(() => {
    const storedToken = localStorage.getItem("authToken");
    const storedUser = localStorage.getItem("authUser");
    // The saved sign-in lives in localStorage, which only exists after mount.
    if (!storedToken) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setReady(true);
      return;
    }
    setToken(storedToken);
    if (storedUser) {
      setUser(JSON.parse(storedUser));
    }

    fetch(`${API_URL}/auth/me`, {
      headers: {
        Authorization: `Bearer ${storedToken}`,
      },
    })
      .then((res) => res.json())
      .then((data) => {
        if (data?.user) {
          setAuth(storedToken, data.user);
        } else {
          setAuth(null, null);
        }
      })
      .catch(() => setAuth(null, null));
  }, []);

  return (
    <AuthContext.Provider value={{ user, token, ready, setAuth }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
