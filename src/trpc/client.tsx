"use client";

import type { QueryClient } from "@tanstack/react-query";
import { QueryClientProvider } from "@tanstack/react-query";
import { createTRPCClient, httpBatchLink, splitLink, httpSubscriptionLink } from "@trpc/client";
import { createTRPCContext } from "@trpc/tanstack-react-query";
import { EventSource } from "eventsource";
import { useState } from "react";
import { makeQueryClient } from "@/trpc/query-client";
import type { AppRouter } from "@/trpc/routers/_app";
import { pb } from "@/lib/db";

export const { TRPCProvider, useTRPC, useTRPCClient } =
  createTRPCContext<AppRouter>();

let browserQueryClient: QueryClient | undefined;

function getQueryClient() {
  if (typeof window === "undefined") {
    return makeQueryClient();
  }
  if (!browserQueryClient) {
    browserQueryClient = makeQueryClient();
  }
  return browserQueryClient;
}

function getUrl() {
  const base = typeof window !== "undefined" ? "" : (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000");
  return `${base}/api/trpc`;
}

function authHeaders(): Record<string, string> {
  const token = pb.authStore.token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function TRPCReactProvider({ children }: { children: React.ReactNode }) {
  const queryClient = getQueryClient();
  const [trpcClient] = useState(() =>
    createTRPCClient<AppRouter>({
      links: [
        splitLink({
          condition: (op) => op.type === "subscription",
          true: httpSubscriptionLink({
            url: getUrl(),
            // The browser's own EventSource can't send headers, and a token in the
            // URL would end up in access logs. Headers are read on every (re)connect.
            EventSource,
            eventSourceOptions: {
              fetch: (url, init) =>
                fetch(url, { ...init, headers: { ...init.headers, ...authHeaders() } }),
            },
          }),
          false: httpBatchLink({
            url: getUrl(),
            headers: authHeaders,
          }),
        }),
      ],
    }),
  );

  return (
    <TRPCProvider trpcClient={trpcClient} queryClient={queryClient}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </TRPCProvider>
  );
}
