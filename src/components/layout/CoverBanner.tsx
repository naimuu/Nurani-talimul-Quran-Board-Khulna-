"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { fetchBoardSettings } from "@/lib/settingsClient";

interface Settings {
  coverUrl?: string;
  showCoverAboveNavbar?: boolean;
  showCoverInPageHeader?: boolean;
}

// ─── Shared hook ─────────────────────────────────────────────────────────────
function useSettings() {
  const [settings, setSettings] = useState<Settings | null>(null);

  useEffect(() => {
    fetchBoardSettings()
      .then((data) => { if (data) setSettings(data); })
      .catch(() => {});

    const handler = (e: Event) => {
      const detail = (e as CustomEvent<Settings>).detail;
      if (detail) setSettings((prev) => ({ ...prev, ...detail }));
    };
    window.addEventListener("settingsUpdated", handler);
    return () => window.removeEventListener("settingsUpdated", handler);
  }, []);

  return settings;
}

// ─── Cover height ─────────────────────────────────────────────────────────────
const COVER_H = 100; // px

// ─── 1. Cover bar — disabled as requested ────────────────────────────────
export function CoverTopBar() {
  return null;
}

// ─── 2. Horizontally scrolling sliding banner for page headers ───────────────
export function PageCoverHeader() {
  const pathname = usePathname();
  const settings = useSettings();

  if (pathname?.startsWith('/admin') || pathname?.startsWith('/visitor') || pathname === '/store') return null;
  if (!settings?.coverUrl || !settings?.showCoverInPageHeader) return null;

  return (
    <div className="w-full overflow-hidden bg-green-900 relative" style={{ height: "80px" }}>
      <div className="flex h-full" style={{ animation: "slideLoop 25s linear infinite" }}>
        <img
          src={settings.coverUrl}
          alt="Board Cover"
          className="h-full object-cover flex-shrink-0"
          style={{ minWidth: "100vw", objectPosition: "50% -20px" }}
        />
        <img
          src={settings.coverUrl}
          alt="Board Cover"
          aria-hidden
          className="h-full object-cover flex-shrink-0"
          style={{ minWidth: "100vw", objectPosition: "50% -20px" }}
        />
      </div>
      <div className="absolute inset-0 bg-gradient-to-r from-black/30 via-transparent to-black/30 pointer-events-none" />
      <style>{`
        @keyframes slideLoop {
          0%   { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
      `}</style>
    </div>
  );
}
