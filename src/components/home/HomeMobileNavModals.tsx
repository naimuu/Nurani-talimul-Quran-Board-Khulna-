"use client";

import { useState } from "react";
import Link from "next/link";
import { Pin, ArrowRight, Bell, ChevronRight, X } from "lucide-react";

interface NoticeItem {
  id: string;
  title: string;
  createdAt: string | Date;
}

export default function HomeMobileNavModals({ notices = [] }: { notices?: NoticeItem[] }) {
  const [open, setOpen] = useState(false);
  const latest = notices[0];

  return (
    <>
      {/* Clean Single Notice Bar on Mobile */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="lg:hidden w-full bg-white hover:bg-slate-50 active:scale-[0.99] transition rounded-2xl border border-slate-200/90 shadow-2xs px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-left cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <Bell className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-slate-900">নোটিশ বোর্ড</span>
              <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/70">
                {notices.length}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 truncate mt-0.5">
              {latest ? latest.title : "সাম্প্রতিক নোটিশ দেখুন"}
            </p>
          </div>
        </div>
        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
      </button>

      {/* Notice Bottom Sheet / Modal */}
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4 animate-in fade-in duration-150"
          onClick={() => setOpen(false)}
        >
          <div
            className="bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl max-w-md w-full max-h-[82vh] flex flex-col overflow-hidden animate-in slide-in-from-bottom sm:zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-3.5 border-b border-slate-100 bg-slate-50 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center">
                  <Pin className="w-3.5 h-3.5" />
                </div>
                <h3 className="font-bold text-slate-800 text-sm">নোটিশ বোর্ড</h3>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto p-2 space-y-0.5 overscroll-contain max-h-[60vh]">
              {notices.length === 0 ? (
                <div className="text-center text-slate-400 py-10 px-4 text-xs flex flex-col items-center">
                  <Bell className="w-7 h-7 text-slate-300 mb-2" />
                  <p>কোনো নোটিশ নেই</p>
                </div>
              ) : (
                notices.map((notice) => {
                  const dateStr = new Date(notice.createdAt).toLocaleDateString("bn-BD", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  });

                  return (
                    <Link
                      href={`/notices/${notice.id}`}
                      key={notice.id}
                      onClick={() => setOpen(false)}
                      className="flex items-start gap-2.5 px-3 py-2.5 rounded-xl text-slate-700 hover:text-emerald-800 hover:bg-emerald-50 transition"
                    >
                      <Pin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-slate-800 line-clamp-2 leading-snug">
                          {notice.title}
                        </p>
                        <span className="text-[10px] text-slate-400 block mt-0.5">{dateStr}</span>
                      </div>
                      <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0 mt-0.5" />
                    </Link>
                  );
                })
              )}
            </div>

            <div className="p-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between shrink-0">
              <Link
                href="/notices"
                onClick={() => setOpen(false)}
                className="text-emerald-700 font-bold inline-flex items-center gap-1 hover:underline text-xs"
              >
                সকল নোটিশ
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="px-3 py-1 rounded-full bg-slate-200 text-slate-700 font-bold text-xs hover:bg-slate-300 cursor-pointer"
              >
                বন্ধ করুন
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
