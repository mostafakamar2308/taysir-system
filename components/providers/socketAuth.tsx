"use client";
import { useEffect, useState } from "react";
import { SocketProvider } from "./socketProvider";
import { usePushNotifications } from "@/hooks/use-push-notifications";

export function SocketAuthProvider({
  children,
  initialToken,
}: {
  children: React.ReactNode;
  initialToken?: string | null;
}) {
  usePushNotifications();
  const [token, setToken] = useState<string | null>(initialToken ?? null);

  useEffect(() => {
    if (initialToken !== undefined) return;

    let active = true;
    fetch("/api/auth/token")
      .then((res) => {
        if (!res.ok) return null;
        return res.json();
      })
      .then((data) => {
        if (active) setToken(data?.token ?? null);
      })
      .catch(() => {
        if (active) setToken(null);
      });

    return () => {
      active = false;
    };
  }, [initialToken]);

  return (
    <SocketProvider
      token={token}
      url={process.env.NEXT_PUBLIC_WS_URL || "http://localhost:3001"}
    >
      {children}
    </SocketProvider>
  );
}
