"use client";

import { useEffect } from "react";
import Link from "next/link";
import { PORTAL_URL } from "@/lib/portal";
import { formatPhone } from "@/lib/phone";
import {
  User,
  Mail,
  Phone,
  CalendarDays,
  Building2,
  LogOut,
  ShieldCheck,
} from "lucide-react";
import { useAppSelector } from "@/store/hooks";
import { selectUser, selectIsAuthenticated } from "@/store/selectors/authSelectors";
import { useHydrated } from "@/modules/auth/hooks/useHydrated";
import { useAuthState } from "@/modules/auth/hooks/useAuthState";

export default function ProfilePage() {
  const hydrated = useHydrated();
  const isAuthenticated = useAppSelector(selectIsAuthenticated);
  const user = useAppSelector(selectUser);
  const { logout } = useAuthState();

  useEffect(() => {
    if (!isAuthenticated) window.location.href = "/login";
  }, [isAuthenticated]);

  if (!hydrated || !user) return null;

  const displayName = user.name?.trim() || user.email?.split("@")[0] || "User";
  const initial = displayName.charAt(0).toUpperCase();

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-2xl mx-auto px-4 py-10 space-y-6">

        {/* Avatar + name */}
        <div className="bg-white rounded-2xl shadow-sm p-6 flex items-center gap-5">
          <div className="w-16 h-16 rounded-full bg-orange-500 text-white flex items-center justify-center text-2xl font-bold shadow">
            {initial}
          </div>
          <div>
            <h1 className="text-xl font-bold text-gray-900">{displayName}</h1>
            <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full mt-1 bg-blue-100 text-blue-700">
              <User className="w-3 h-3" />
              Customer
            </span>
          </div>
        </div>

        {/* Account details */}
        <div className="bg-white rounded-2xl shadow-sm p-6 space-y-4">
          <h2 className="text-sm font-bold text-gray-500 uppercase tracking-wider">Account Details</h2>

          <div className="flex items-center gap-3 text-sm text-gray-700">
            <Mail className="w-4 h-4 text-orange-500 shrink-0" />
            <span>{user.email || "No email added"}</span>
          </div>

          <div className="flex items-center gap-3 text-sm text-gray-700">
            <Phone className="w-4 h-4 text-orange-500 shrink-0" />
            <span>{user.phone ? formatPhone(user.phone) : "Signed in with a code"}</span>
          </div>

          <div className="flex items-center gap-3 text-sm">
            <ShieldCheck className="w-4 h-4 text-green-500 shrink-0" />
            <span className="text-green-600 font-medium">Phone verified</span>
          </div>
        </div>

        {/* Quick links */}
        <div className="bg-white rounded-2xl shadow-sm divide-y divide-gray-100">
          <Link
            href="/my-bookings"
            className="flex items-center justify-between px-6 py-4 hover:bg-orange-50 transition-colors rounded-t-2xl"
          >
            <div className="flex items-center gap-3 text-sm font-medium text-gray-700">
              <CalendarDays className="w-4 h-4 text-orange-500" />
              My Bookings
            </div>
            <span className="text-gray-400 text-xs">→</span>
          </Link>

          <a
            href={`${PORTAL_URL}/list-property`}
            className="flex items-center justify-between px-6 py-4 hover:bg-orange-50 transition-colors"
          >
            <div className="flex items-center gap-3 text-sm font-medium text-gray-700">
              <Building2 className="w-4 h-4 text-orange-500" />
              List your property
            </div>
            <span className="text-gray-400 text-xs">↗ Partner portal</span>
          </a>

          <button
            onClick={logout}
            className="w-full flex items-center gap-3 px-6 py-4 text-sm font-medium text-red-600 hover:bg-red-50 transition-colors rounded-b-2xl"
          >
            <LogOut className="w-4 h-4" />
            Logout
          </button>
        </div>

      </div>
    </div>
  );
}
