"use client";

import { useEffect, useState, type ComponentType } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Users,
  CreditCard,
  Lock,
  Menu,
  X,
  ShieldAlert,
  MessageSquare,
  Settings,
  LogOut,
  FileText,
  Receipt,
  ShieldCheck,
  UserCircle,
} from "lucide-react";
import { TbLayoutDashboard } from "react-icons/tb";
import { FcServices } from "react-icons/fc";
import { GoProjectSymlink } from "react-icons/go";
import { LiaFileInvoiceSolid } from "react-icons/lia";
import { MdWorkHistory } from "react-icons/md";
import { IoNotificationsCircleOutline } from "react-icons/io5";
import { CgWebsite } from "react-icons/cg";
import { HiOutlineHome, HiOutlineUserGroup, HiOutlineSparkles, HiOutlineShoppingBag, HiOutlineCog6Tooth, HiOutlineSquares2X2, HiOutlineNewspaper, HiOutlineBriefcase, HiOutlineMagnifyingGlass, HiOutlinePhoto, HiOutlineInboxStack, HiOutlineScale } from "react-icons/hi2";
import NotificationBell from "@/components/notifications/NotificationBell";
import { canAccessKey } from "@/lib/access";
import "./../globals.css";

// Nav items with role-based access control
interface NavItem {
  label: string;
  href: string;
  icon: ComponentType<{ size?: number; className?: string }>;
  roles?: string[]; // undefined = all roles can see
  managerOnly?: boolean;
  accountantOnly?: boolean;
}

const navItems: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: TbLayoutDashboard },
  {
    label: "Clients",
    href: "/dashboard/clients",
    icon: Users,
    roles: ["owner", "manager", "designer"],
  },
  {
    label: "Services",
    href: "/dashboard/services",
    icon: FcServices,
    roles: ["owner", "manager", "designer"],
  },
  {
    label: "Projects",
    href: "/dashboard/projects",
    icon: GoProjectSymlink,
    roles: ["owner", "manager", "designer"],
  },
  {
    label: "Proposals",
    href: "/dashboard/proposals",
    icon: FileText,
    roles: ["owner", "manager", "designer"],
  },
  {
    label: "Quotations",
    href: "/dashboard/quotations",
    icon: Receipt,
    roles: ["owner", "manager"],
  },
  {
    label: "Invoices",
    href: "/dashboard/invoices",
    icon: LiaFileInvoiceSolid,
    roles: ["owner", "manager", "accountant"],
  },
  {
    label: "Portfolio",
    href: "/dashboard/portfolio",
    icon: CgWebsite,
    roles: ["owner", "manager"],
  },
  {
    label: "Payments",
    href: "/dashboard/payments",
    icon: CreditCard,
    roles: ["owner", "manager", "accountant"],
  },
  {
    label: "Pending Users",
    href: "/dashboard/pending-users",
    icon: ShieldAlert,
    roles: ["owner", "manager"],
  },
  { label: "Enquiries", href: "/dashboard/enquiry", icon: MessageSquare },
  { label: "History", href: "/dashboard/history", icon: MdWorkHistory },
  { label: "Notifications", href: "/dashboard/notifications", icon: IoNotificationsCircleOutline },
];

// "Website Interactive CMS" — separate section, manager/owner only, powering
// the public thedesignspace.in site. Kept as its own array (not merged into
// navItems) so it can render under its own divider in the sidebar.
const websiteCmsItems: NavItem[] = [
  { label: "Overview", href: "/dashboard/web-cms", icon: HiOutlineSquares2X2, roles: ["owner", "manager"] },
  { label: "Home", href: "/dashboard/web-cms/home", icon: HiOutlineHome, roles: ["owner", "manager"] },
  { label: "About", href: "/dashboard/web-cms/about", icon: HiOutlineUserGroup, roles: ["owner", "manager"] },
  { label: "Services", href: "/dashboard/web-cms/services", icon: HiOutlineSparkles, roles: ["owner", "manager"] },
  { label: "Products", href: "/dashboard/web-cms/products", icon: HiOutlineShoppingBag, roles: ["owner", "manager"] },
  { label: "Portfolio", href: "/dashboard/web-cms/portfolio", icon: CgWebsite, roles: ["owner", "manager"] },
  { label: "Blog", href: "/dashboard/web-cms/blog", icon: HiOutlineNewspaper, roles: ["owner", "manager"] },
  { label: "Careers", href: "/dashboard/web-cms/careers", icon: HiOutlineBriefcase, roles: ["owner", "manager"] },
  { label: "Leads", href: "/dashboard/web-cms/leads", icon: HiOutlineInboxStack, roles: ["owner", "manager"] },
  { label: "SEO Manager", href: "/dashboard/web-cms/seo", icon: HiOutlineMagnifyingGlass, roles: ["owner", "manager"] },
  { label: "Media Library", href: "/dashboard/web-cms/media", icon: HiOutlinePhoto, roles: ["owner", "manager"] },
  { label: "Legal", href: "/dashboard/web-cms/legal", icon: HiOutlineScale, roles: ["owner", "manager"] },
  { label: "Site Settings", href: "/dashboard/web-cms/settings", icon: HiOutlineCog6Tooth, roles: ["owner", "manager"] },
];

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [userRole, setUserRole] = useState<string | null>(null);
  const [userName, setUserName] = useState<string>("");
  const [userAvatar, setUserAvatar] = useState<string | null>(null);
  const [pageAccess, setPageAccess] = useState<string[]>([]);
  const [accessSet, setAccessSet] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  // Secure Role Verification
  const isOwner = userRole === "owner";

  // Page visibility — owner always sees all; others use page_access array
  // page_access keys map to nav hrefs (see PAGE_KEY_MAP below)
  const PAGE_KEY_MAP: Record<string, string> = {
    dashboard: "/dashboard",
    clients: "/dashboard/clients",
    services: "/dashboard/services",
    projects: "/dashboard/projects",
    proposals: "/dashboard/proposals",
    quotations: "/dashboard/quotations",
    invoices: "/dashboard/invoices",
    portfolio: "/dashboard/portfolio",
    payments: "/dashboard/payments",
    pending_users: "/dashboard/pending-users",
    enquiries: "/dashboard/enquiry",
    history: "/dashboard/history",
    notifications: "/dashboard/notifications",
    web_cms_overview: "/dashboard/web-cms",
    web_cms_home: "/dashboard/web-cms/home",
    web_cms_about: "/dashboard/web-cms/about",
    web_cms_services: "/dashboard/web-cms/services",
    web_cms_products: "/dashboard/web-cms/products",
    web_cms_portfolio: "/dashboard/web-cms/portfolio",
    web_cms_blog: "/dashboard/web-cms/blog",
    web_cms_careers: "/dashboard/web-cms/careers",
    web_cms_leads: "/dashboard/web-cms/leads",
    web_cms_seo: "/dashboard/web-cms/seo",
    web_cms_media: "/dashboard/web-cms/media",
    web_cms_legal: "/dashboard/web-cms/legal",
    web_cms_settings: "/dashboard/web-cms/settings",
    settings: "/dashboard/settings",
    access_control: "/dashboard/access-control",
  };
  const HREF_TO_KEY: Record<string, string> = Object.fromEntries(
    Object.entries(PAGE_KEY_MAP).map(([k, v]) => [v, k])
  );

  const accessUser = { role: userRole, page_access: pageAccess, page_access_set: accessSet };
  // Single rule for sidebar + URL gate: owner = all; configured user = only ticked
  // pages (even none); legacy user = role defaults. See lib/access.ts
  function canSee(href: string): boolean {
    if (isOwner) return true;
    const key = HREF_TO_KEY[href];
    return key ? canAccessKey(accessUser, key) : true;
  }
  // First page this user may open (used when /dashboard itself is not allowed)
  function firstAllowedHref(): string | null {
    const all = [...navItems, ...websiteCmsItems];
    return all.find((i) => canSee(i.href))?.href ?? null;
  }
  // Is the current URL allowed? Longest matching page wins (/dashboard/clients is "clients").
  // "dashboard" only covers /dashboard itself, so /dashboard/profile is never blocked by it.
  function pathAllowed(): boolean {
    if (isOwner) return true;
    const matchedKey = Object.entries(PAGE_KEY_MAP)
      .filter(([k, href]) => pathname === href || (k !== "dashboard" && pathname.startsWith(href + "/")))
      .sort((a, b) => b[1].length - a[1].length)[0]?.[0];
    return matchedKey ? canAccessKey(accessUser, matchedKey) : true;
  }

  useEffect(() => {
    const token =
      localStorage.getItem("access") || localStorage.getItem("token");
    if (!token) {
      localStorage.clear(); // Clear any corrupted/stale data
      router.replace("/login");
      return;
    }

    try {
      const userStr = localStorage.getItem("user");
      if (userStr) {
        const user = JSON.parse(userStr);

        // Basic sanitization: Ensure role is lowercase and valid string
        const role =
          typeof user.role === "string"
            ? user.role.toLowerCase().trim()
            : "designer";

        setUserRole(role);
        setUserName(user.full_name || "User");

        // Load page_access from stored user
        if (Array.isArray(user.page_access)) {
          setPageAccess(user.page_access);
        }
        setAccessSet(!!user.page_access_set);

        // Load avatar from stored user
        if (user.profile_image) {
          const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:5000/api/v1";
          const origin = apiBase.replace(/\/api\/v1\/?$/, "");
          setUserAvatar(`${origin}/${user.profile_image.replace(/^\//, "")}`);
        } else {
          setUserAvatar(null);
        }
      } else {
        setUserRole("designer");
        setUserName("User");
      }
    } catch (error) {
      // If JSON parsing fails, log out to be safe
      localStorage.clear();
      router.replace("/login");
      return;
    }

    setAuthChecked(true);
  }, [router, pathname]); // Added pathname to re-verify token state on page navigation

  // Close sidebar on mobile route change
  useEffect(() => {
    setIsSidebarOpen(false);
  }, [pathname]);

  // Listen for profile updates from ProfileSection
  useEffect(() => {
    const handleProfileUpdated = (e: Event) => {
      const user = (e as CustomEvent).detail;
      if (!user) return;
      setUserName(user.full_name || "User");
      if (user.profile_image) {
        const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:5000/api/v1";
        const origin = apiBase.replace(/\/api\/v1\/?$/, "");
        setUserAvatar(`${origin}/${user.profile_image.replace(/^\//, "")}`);
      } else {
        setUserAvatar(null);
      }
      // Update page_access if present
      if (Array.isArray(user.page_access)) {
        setPageAccess(user.page_access);
        if (typeof user.page_access_set === "boolean") setAccessSet(user.page_access_set);
        try {
          const stored = JSON.parse(localStorage.getItem("user") || "{}");
          localStorage.setItem("user", JSON.stringify({ ...stored, ...user }));
        } catch { /* ignore */ }
      }
    };
    window.addEventListener("profile-updated", handleProfileUpdated);
    return () => window.removeEventListener("profile-updated", handleProfileUpdated);
  }, []);

  // Real-time revocation: poll /rbac/my-access/ on mount + every route change
  // If the server returns 401 (revoked) → clear storage → redirect to login
  useEffect(() => {
    if (!authChecked) return;
    const token = localStorage.getItem("access") || localStorage.getItem("token");
    if (!token) return;

    const API = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:5000/api/v1";

    async function checkAccess() {
      try {
        const res = await fetch(`${API}/rbac/my-access/`, {
          headers: { Authorization: `Bearer ${localStorage.getItem("access") || localStorage.getItem("token")}` },
        });
        if (res.status === 401) {
          localStorage.clear();
          router.replace("/login");
          return;
        }
        if (!res.ok) return; // network hiccup — don't log out
        const data = await res.json();
        // Sync page_access if it changed
        if (Array.isArray(data.page_access)) {
          const stored = localStorage.getItem("user");
          const storedUser = stored ? JSON.parse(stored) : {};
          const storedAccess = JSON.stringify(storedUser.page_access ?? []);
          const freshAccess = JSON.stringify(data.page_access);
          const freshSet = !!data.page_access_set;
          const roleChanged = typeof data.role === "string" && storedUser.role !== data.role;
          if (storedAccess !== freshAccess || !!storedUser.page_access_set !== freshSet || roleChanged) {
            const updated = {
              ...storedUser,
              page_access: data.page_access,
              page_access_set: freshSet,
              ...(typeof data.role === "string" ? { role: data.role } : {}),
            };
            localStorage.setItem("user", JSON.stringify(updated));
            window.dispatchEvent(new Event("access-updated")); // let the dashboard page refresh itself
            setPageAccess(data.page_access);
            setAccessSet(freshSet);
            if (typeof data.role === "string") setUserRole(data.role.toLowerCase().trim());
          }
        }
        // If user was revoked server-side (is_active false)
        if (data.is_active === false) {
          localStorage.clear();
          router.replace("/login");
        }
      } catch { /* network error — do nothing */ }
    }

    checkAccess();
    // Check every 4 seconds, and the moment the tab is opened again, so a removed
    // permission (or a revoked / deleted user) takes effect almost instantly.
    const interval = setInterval(checkAccess, 4000);
    const onVisible = () => { if (document.visibilityState === "visible") checkAccess(); };
    window.addEventListener("focus", checkAccess);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", checkAccess);
      document.removeEventListener("visibilitychange", onVisible);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, authChecked]);

  // The moment this page stops being allowed (access removed, or the URL was typed by hand),
  // move the user to the first page they can still use.
  useEffect(() => {
    if (!authChecked || isOwner) return;
    if (!pathAllowed()) router.replace(firstAllowedHref() || "/dashboard/profile");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authChecked, pathname, pageAccess, accessSet, userRole]);

  const handleLogout = () => {
    localStorage.clear();
    router.replace("/login");
  };

  // 1. Loading State Screen
  if (!authChecked) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#FAF8F5]">
        <div className="animate-spin w-8 h-8 border-4 border-[#C8922A] border-t-transparent rounded-full" />
      </div>
    );
  }

  // 2. Strict URL Security Check (Pre-render Gate) - Role-based path access
  const checkPathAccess = pathAllowed;
  if (!checkPathAccess()) {
    return (
      <div className="flex flex-col items-center justify-center h-screen w-full text-center bg-[#FAF8F5] p-6">
        <Lock size={50} className="text-[#D04040] mb-4 animate-bounce" />
        <h2 className="text-2xl font-bold text-[#1C1C1C] mb-2">
          Access Denied (403)
        </h2>
        <p className="text-[#6B6259] max-w-sm mb-6">
          You don&apos;t have permission to access this secure zone. Your
          attempt has been logged.
        </p>
        <button
          onClick={() => router.replace(firstAllowedHref() || "/dashboard/profile")}
          className="px-5 py-2.5 bg-[#C8922A] text-white rounded-lg font-medium text-sm hover:bg-[#b07f22] transition-colors"
        >
          {firstAllowedHref() ? "Go to my pages" : "Go to my profile"}
        </button>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-[#FAF8F5] font-sans overflow-hidden relative">
      {/* Mobile Sidebar Overlay */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-40 md:hidden transition-opacity"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`
        fixed inset-y-0 left-0 z-50 w-[220px] bg-white border-r border-[#EDE8DF] flex flex-col shrink-0
        transform transition-transform duration-300 ease-in-out
        md:relative md:transform-none
        ${isSidebarOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"}
      `}
      >
        {/* Logo */}
        <div className="px-5 py-5 border-b border-[#EDE8DF] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <img
              src="/logo2.png"
              alt="Logo"
              className="rounded-lg object-contain"
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = "none";
              }}
            />
          </div>
          <button
            onClick={() => setIsSidebarOpen(false)}
            className="p-1 text-[#6B6259] hover:bg-[#FAF8F5] rounded-md md:hidden"
          >
            <X size={20} />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 py-4 px-3 overflow-y-auto">
          {navItems.map((item) => {
            if (!canSee(item.href)) return null;
            const Icon = item.icon;
            const active = pathname === item.href;

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg mb-0.5 text-[13px] font-medium transition-all ${
                  active
                    ? "bg-[#FDF3E3] text-[#C8922A] font-semibold"
                    : "text-[#6B6259] hover:bg-[#FAF8F5] hover:text-[#1C1C1C]"
                }`}
              >
                <Icon
                  size={16}
                  className={active ? "text-[#C8922A]" : "text-[#9A8F82]"}
                />
                {item.label}
              </Link>
            );
          })}

          {/* Website CMS — show if owner/manager, OR if page_access includes any CMS item */}
          {(() => {
            const cmsItemsToShow = websiteCmsItems.filter((item) => canSee(item.href));
            if (cmsItemsToShow.length === 0) return null;
            return (
              <>
                <div className="mt-5 mb-2 px-3 flex items-center gap-2">
                  <span className="text-[10px] font-bold tracking-[0.12em] text-[#B0A69A] uppercase whitespace-nowrap">
                    Website Interactive CMS
                  </span>
                  <span className="h-px flex-1 bg-[#EDE8DF]" />
                </div>
                {cmsItemsToShow.map((item) => {
                  const Icon = item.icon;
                  const active = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`flex items-center gap-3 px-3 py-2.5 rounded-lg mb-0.5 text-[13px] font-medium transition-all ${
                        active
                          ? "bg-[#FDF3E3] text-[#C8922A] font-semibold"
                          : "text-[#6B6259] hover:bg-[#FAF8F5] hover:text-[#1C1C1C]"
                      }`}
                    >
                      <Icon size={16} className={active ? "text-[#C8922A]" : "text-[#9A8F82]"} />
                      {item.label}
                    </Link>
                  );
                })}
              </>
            );
          })()}
        </nav>

        {/* Bottom Section */}
        <div className="px-3 pb-5 border-t border-[#EDE8DF] pt-4 space-y-0.5">
          {/* My Profile — all authenticated users */}
          <Link
            href="/dashboard/profile"
            className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] font-medium transition-all ${
              pathname === "/dashboard/profile"
                ? "bg-[#FDF3E3] text-[#C8922A]"
                : "text-[#6B6259] hover:bg-[#FAF8F5]"
            }`}
          >
            <UserCircle size={16} className={pathname === "/dashboard/profile" ? "text-[#C8922A]" : "text-[#9A8F82]"} />
            My Profile
          </Link>

          {/* Access Control — owner + manager */}
          {canAccessKey(accessUser, "access_control") && (
            <Link
              href="/dashboard/access-control"
              className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] font-medium transition-all ${
                pathname === "/dashboard/access-control"
                  ? "bg-[#FDF3E3] text-[#C8922A]"
                  : "text-[#6B6259] hover:bg-[#FAF8F5]"
              }`}
            >
              <ShieldCheck size={16} className={pathname === "/dashboard/access-control" ? "text-[#C8922A]" : "text-[#9A8F82]"} />
              Access Control
            </Link>
          )}

          {canAccessKey(accessUser, "settings") && (
            <Link
              href="/dashboard/settings"
              className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] font-medium transition-all ${
                pathname === "/dashboard/settings"
                  ? "bg-[#FDF3E3] text-[#C8922A]"
                  : "text-[#6B6259] hover:bg-[#FAF8F5]"
              }`}
            >
              <Settings size={16} className="text-[#9A8F82]" />
              Settings
            </Link>
          )}

          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] font-medium text-[#D04040] hover:bg-[#FFF0F0]"
          >
            <LogOut size={16} />
            Log Out
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col overflow-hidden w-full">
        {/* Header */}
        <header className="h-[60px] bg-white border-b border-[#EDE8DF] flex items-center px-4 md:px-6 gap-4 shrink-0 justify-between md:justify-end">
          <button
            onClick={() => setIsSidebarOpen(true)}
            className="p-2 text-[#6B6259] hover:bg-[#FAF8F5] rounded-lg md:hidden"
          >
            <Menu size={22} />
          </button>

          <div className="flex items-center gap-3 ml-auto">
            <NotificationBell isReady={authChecked} />

            <Link
              href="/dashboard/profile"
              className="flex items-center gap-2 px-2.5 py-1.5 md:px-3 md:py-2 rounded-lg bg-[#FAF8F5] border border-[#EDE8DF] hover:border-[#C8922A] transition-colors"
              title="My Profile"
            >
              <div className="w-7 h-7 rounded-full bg-[#C8922A] flex items-center justify-center text-white text-xs font-bold shrink-0 overflow-hidden">
                {userAvatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={userAvatar}
                    alt={userName}
                    className="w-full h-full object-cover"
                    onError={() => setUserAvatar(null)}
                  />
                ) : (
                  userName?.charAt(0).toUpperCase() || "U"
                )}
              </div>
              <div className="flex flex-col max-w-[100px] sm:max-w-none overflow-hidden">
                <span className="text-[12px] font-bold text-[#1C1C1C] leading-none truncate">
                  {userName}
                </span>
                <span className="text-[10px] text-[#9A8F82] capitalize truncate">
                  {userRole}
                </span>
              </div>
            </Link>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 overflow-y-auto p-4 md:p-6 bg-[#FAF8F5]">
          {children}
        </main>
      </div>
    </div>
  );
}
