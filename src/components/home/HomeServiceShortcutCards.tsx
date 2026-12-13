"use client";
import React, { useState } from "react";
import Link from "next/link";
import {
  ShoppingBag,
  FileCheck,
  Building2,
  GraduationCap,
  FileSearch,
  Award,
  Search,
  Bell,
} from "lucide-react";
import ReevaluationModal from "./ReevaluationModal";

interface QuickServiceItem {
  id: string;
  label: string;
  href?: string;
  action?: "reevaluation";
  icon: React.ElementType;
  iconBg: string;
  iconColor: string;
  hoverBorder: string;
  dot?: boolean;
}

const QUICK_SERVICES: QuickServiceItem[] = [
  {
    id: "books",
    label: "বই অর্ডার",
    href: "/store",
    icon: ShoppingBag,
    iconBg: "bg-emerald-50 group-hover:bg-emerald-100",
    iconColor: "text-emerald-700",
    hoverBorder: "hover:border-emerald-300",
  },
  {
    id: "questions",
    label: "প্রশ্ন অর্ডার",
    href: "/academic/question-order",
    icon: FileCheck,
    iconBg: "bg-sky-50 group-hover:bg-sky-100",
    iconColor: "text-sky-700",
    hoverBorder: "hover:border-sky-300",
  },
  {
    id: "reevaluation",
    label: "পুনঃমূল্যায়ন",
    action: "reevaluation",
    icon: FileSearch,
    iconBg: "bg-rose-50 group-hover:bg-rose-100",
    iconColor: "text-rose-600",
    hoverBorder: "hover:border-rose-300",
    dot: true,
  },
  {
    id: "results",
    label: "রেজাল্ট",
    href: "/results?type=student",
    icon: Award,
    iconBg: "bg-amber-50 group-hover:bg-amber-100",
    iconColor: "text-amber-600",
    hoverBorder: "hover:border-amber-300",
  },
  {
    id: "madrasa",
    label: "ইলহাক",
    href: "/register",
    icon: Building2,
    iconBg: "bg-orange-50 group-hover:bg-orange-100",
    iconColor: "text-orange-600",
    hoverBorder: "hover:border-orange-300",
  },
  {
    id: "track",
    label: "ট্র্যাকিং",
    href: "/track",
    icon: Search,
    iconBg: "bg-teal-50 group-hover:bg-teal-100",
    iconColor: "text-teal-700",
    hoverBorder: "hover:border-teal-300",
  },
  {
    id: "moallem",
    label: "প্রশিক্ষণ",
    href: "/training/moallem-arabic",
    icon: GraduationCap,
    iconBg: "bg-purple-50 group-hover:bg-purple-100",
    iconColor: "text-purple-700",
    hoverBorder: "hover:border-purple-300",
  },
  {
    id: "notices",
    label: "নোটিশ",
    href: "/notices",
    icon: Bell,
    iconBg: "bg-indigo-50 group-hover:bg-indigo-100",
    iconColor: "text-indigo-600",
    hoverBorder: "hover:border-indigo-300",
  },
];

export default function HomeServiceShortcutCards() {
  const [reevalOpen, setReevalOpen] = useState(false);

  return (
    <>
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-2.5 sm:p-3.5 w-full">
        <div className="grid grid-cols-4 xl:grid-cols-8 gap-2 sm:gap-2.5">
          {QUICK_SERVICES.map((item) => {
            const Icon = item.icon;
            const tileContent = (
              <>
                <div
                  className={`relative w-11 h-11 sm:w-12 sm:h-12 rounded-2xl ${item.iconBg} flex items-center justify-center transition-all duration-200 group-hover:scale-105 shadow-2xs`}
                >
                  <Icon className={`w-5 h-5 sm:w-[22px] sm:h-[22px] ${item.iconColor}`} />
                  {item.dot && (
                    <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-white" />
                  )}
                </div>
                <span className="text-[11px] sm:text-xs font-bold text-slate-700 group-hover:text-slate-950 text-center leading-tight line-clamp-1 mt-1.5">
                  {item.label}
                </span>
              </>
            );

            const tileClass = `group flex flex-col items-center justify-center py-2 px-1 rounded-xl border border-transparent ${item.hoverBorder} hover:bg-slate-50/80 transition-all duration-150 active:scale-95 cursor-pointer`;

            if (item.action === "reevaluation") {
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setReevalOpen(true)}
                  className={tileClass}
                >
                  {tileContent}
                </button>
              );
            }

            return (
              <Link key={item.id} href={item.href || "/"} className={tileClass}>
                {tileContent}
              </Link>
            );
          })}
        </div>
      </div>

      <ReevaluationModal isOpen={reevalOpen} onClose={() => setReevalOpen(false)} />
    </>
  );
}
