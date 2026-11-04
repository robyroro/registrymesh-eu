"use client";

import { useQuery } from "@tanstack/react-query";
import { Activity, Bell, BookOpenCheck, Boxes, ChevronDown, CircleGauge, DatabaseZap, FileClock, Fingerprint, GitCompareArrows, Menu, Moon, Network, Search, Settings, ShieldCheck, Sun, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useI18n } from "@/app/providers";
import { ApiError, api } from "@/lib/api";

type Me = { id: string; display_name: string; email: string; role: string; workspace_name: string };

export function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { t, locale, setLocale } = useI18n();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const me = useQuery({ queryKey: ["me"], queryFn: () => api<Me>("/api/v1/auth/me"), retry: false });
  useEffect(() => { if (me.error instanceof ApiError && me.error.status === 401) router.replace("/login"); }, [me.error, router]);
  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  const nav = [
    { href: "/dashboard", label: t("dashboard"), icon: CircleGauge },
    { href: "/investigations", label: t("investigations"), icon: BookOpenCheck },
    { href: "/search", label: t("search"), icon: Search },
    { href: "/graph", label: t("graph"), icon: Network },
    { href: "/resolution", label: t("resolution"), icon: GitCompareArrows, count: 2 },
    { href: "/imports", label: t("imports"), icon: DatabaseZap },
    { href: "/timeline", label: t("timeline"), icon: FileClock },
    { href: "/evidence", label: t("evidence"), icon: ShieldCheck },
    { href: "/quality", label: t("quality"), icon: Activity },
    { href: "/settings", label: t("settings"), icon: Settings },
  ];
  return <div className="workspace-shell">
    <a className="skip-link" href="#main-content">Skip to main content</a>
    <aside className={`sidebar ${mobileOpen ? "sidebar-open" : ""}`}>
      <div className="sidebar-brand"><Link href="/dashboard" className="brand"><span className="brand-mark"><Fingerprint /></span><span>RegistryMesh <b>EU</b></span></Link><button className="icon-button mobile-only" aria-label="Close menu" onClick={() => setMobileOpen(false)}><X /></button></div>
      <div className="workspace-picker"><span className="workspace-avatar">RM</span><span><small>WORKSPACE</small><b>{me.data?.workspace_name || "Loading workspace"}</b></span><ChevronDown /></div>
      <nav aria-label="Primary navigation">
        <p className="nav-label">RESEARCH</p>
        {nav.slice(0, 4).map(item => <NavLink key={item.href} {...item} active={pathname.startsWith(item.href)} onClick={() => setMobileOpen(false)} />)}
        <p className="nav-label">DATA & REVIEW</p>
        {nav.slice(4, 8).map(item => <NavLink key={item.href} {...item} active={pathname.startsWith(item.href)} onClick={() => setMobileOpen(false)} />)}
        <p className="nav-label">ADMINISTRATION</p>
        {nav.slice(8).map(item => <NavLink key={item.href} {...item} active={pathname.startsWith(item.href)} onClick={() => setMobileOpen(false)} />)}
      </nav>
      <div className="sidebar-disclaimer"><ShieldCheck /><p>{t("disclaimer")}</p></div>
      <div className="profile-chip"><span className="user-avatar">AR</span><span><b>{me.data?.display_name || "Alex Researcher"}</b><small>{me.data?.role || "owner"}</small></span><ChevronDown /></div>
    </aside>
    {mobileOpen && <button className="sidebar-scrim" aria-label="Close menu" onClick={() => setMobileOpen(false)} />}
    <div className="workspace-main">
      <header className="topbar">
        <button className="icon-button mobile-menu" aria-label="Open menu" onClick={() => setMobileOpen(true)}><Menu /></button>
        <Link href="/search" className="global-search"><Search /><span>Search companies, people, identifiers, sources…</span><kbd>⌘ K</kbd></Link>
        <div className="topbar-actions">
          <button className="icon-button" aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`} onClick={() => setTheme(theme === "light" ? "dark" : "light")}>{theme === "light" ? <Moon /> : <Sun />}</button>
          <button className="locale-button" aria-label="Switch language" onClick={() => setLocale(locale === "en" ? "ro" : "en")}>{locale.toUpperCase()}</button>
          <button className="icon-button notification-button" aria-label="Notifications"><Bell /><span /></button>
        </div>
      </header>
      <main id="main-content" tabIndex={-1}>{children}</main>
    </div>
  </div>;
}

function NavLink({ href, label, icon: Icon, count, active, onClick }: { href: string; label: string; icon: typeof Boxes; count?: number; active: boolean; onClick: () => void }) {
  return <Link href={href} className={`nav-link ${active ? "active" : ""}`} onClick={onClick}><Icon /><span>{label}</span>{count ? <em>{count}</em> : null}</Link>;
}
