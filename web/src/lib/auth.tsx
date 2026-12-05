import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api, ApiError, tokenStore } from "./api";

export type Role = "seller" | "maker" | "ngo" | "collector" | "processor" | "admin";

export interface User {
  id: string;
  username: string;
  display_name: string;
  status: string;
  roles: Role[];
  organisation_id: string | null;
  organisation_name: string | null;
  organisation_status: string | null;
  is_demo: boolean;
}

interface AuthState {
  user: User | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<User>;
  acceptToken: (token: string, user: User) => void;
  logout: () => void;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);
const ORG_ROLES: Role[] = ["ngo", "collector", "processor"];

export function hasRole(user: User | null, ...roles: Role[]) {
  if (!user) return false;
  return user.roles.includes("admin") || roles.some((r) => user.roles.includes(r));
}

export function isPendingOrg(user: User) {
  const onlyOrgRoles = user.roles.every((r) => ORG_ROLES.includes(r));
  return onlyOrgRoles && user.organisation_status !== "approved";
}

/** Where a user lands after login. */
export function homePath(user: User): string {
  const r = user.roles;
  if (r.includes("admin")) return "/admin";
  if (isPendingOrg(user)) return "/pending";
  if (r.includes("ngo")) return "/ngo";
  if (r.includes("collector")) return "/collector";
  if (r.includes("processor")) return "/processor";
  if (r.includes("maker")) return "/maker";
  if (r.includes("seller")) return "/seller";
  return "/";
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(!!tokenStore.get());
  const qc = useQueryClient();

  const refresh = useCallback(async () => {
    if (!tokenStore.get()) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const me = await api.get<{ user: User }>("/api/auth/me");
      setUser(me.user);
    } catch (e) {
      // Only an auth failure ends the session; a network blip or API restart must not log the user out.
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
        tokenStore.clear();
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    // Expired token: drop cached private data (addresses, phone numbers) along with the user.
    const onLogout = () => {
      qc.clear();
      setUser(null);
    };
    window.addEventListener("rethread:logout", onLogout);
    return () => window.removeEventListener("rethread:logout", onLogout);
  }, [refresh, qc]);

  const acceptToken = (token: string, u: User) => {
    tokenStore.set(token);
    qc.clear();
    setUser(u);
  };

  const login = async (username: string, password: string) => {
    const res = await api.post<{ access_token: string; user: User }>("/api/auth/login", { username, password });
    acceptToken(res.access_token, res.user);
    return res.user;
  };

  const logout = () => {
    tokenStore.clear();
    qc.clear();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, acceptToken, logout, refresh }}>{children}</AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
