"use client";

import { useEffect, useState } from "react";
import { API_BASE_URL } from "@/lib/api";

type Check = { name: string; path: string; result?: string; ok?: boolean };

const CHECKS: Check[] = [
  { name: "Hotels list", path: "/properties/public?limit=1" },
  { name: "Staging demo sign-ins", path: "/demo/roles" },
];

/**
 * Connection check for testers: calls the API from this browser, the same way
 * the booking pages do, and shows what came back. Nothing here signs in or
 * changes data.
 */
export default function StatusPage() {
  const [checks, setChecks] = useState<Check[]>(CHECKS);

  useEffect(() => {
    let cancelled = false;
    Promise.all(
      CHECKS.map(async (c): Promise<Check> => {
        try {
          const res = await fetch(`${API_BASE_URL}${c.path}`, { headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(15_000) });
          return { ...c, ok: res.ok, result: `HTTP ${res.status}` };
        } catch (err) {
          const why = err instanceof Error ? err.message : String(err);
          return { ...c, ok: false, result: `Blocked or unreachable (${why}). Often this means the API does not allow this site's address (CORS).` };
        }
      }),
    ).then((done) => {
      if (!cancelled) setChecks(done);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="mx-auto max-w-xl p-6">
      <h1 className="text-xl font-bold text-gray-900">Connection check</h1>
      <p className="mt-1 text-sm text-gray-600">
        This site talks to <span data-testid="api-base" className="font-mono">{API_BASE_URL}</span>
      </p>
      <ul className="mt-4 space-y-2">
        {checks.map((c) => (
          <li key={c.path} className="rounded-xl border border-gray-200 p-3 text-sm" data-testid={`check-${c.path}`}>
            <p className="font-semibold text-gray-800">{c.name}</p>
            <p className={c.ok === undefined ? "text-gray-500" : c.ok ? "text-green-700" : "text-red-600"}>
              {c.result ?? "Checking…"}
            </p>
          </li>
        ))}
      </ul>
    </main>
  );
}
