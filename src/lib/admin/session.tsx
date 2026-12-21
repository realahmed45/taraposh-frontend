"use client";

import { createContext, useContext } from "react";
import { setCsrfToken } from "@/lib/client";

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: "owner" | "staff";
}

let token = "";

/** Remember the CSRF token for `call()` and for uploads that use XMLHttpRequest (progress bars). */
export function rememberCsrf(t: string | undefined | null) {
  token = t ?? "";
  setCsrfToken(token);
}

export function csrf() {
  return token;
}

export const AdminContext = createContext<AdminUser | null>(null);

/** The signed-in admin. Only used inside the admin shell, where it is always set. */
export function useAdmin(): AdminUser {
  const u = useContext(AdminContext);
  if (!u) throw new Error("useAdmin outside AdminShell");
  return u;
}
