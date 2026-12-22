"use client";

import React, { useState, useEffect } from "react";
import { Printer, Save, CheckCircle2, Loader2, Lock } from "lucide-react";
import toast from "react-hot-toast";
import {
  REEVALUATION_SUBJECTS,
  ReevaluationMarksMap,
  calculateMarksSummary,
} from "@/lib/reevaluationSubjects";

export interface ReevaluationSheetItem {
  id: string;
  trackingId: string;
  studentName: string;
  rollNo: string;
  madrasaName: string;
  phone: string;
  className: string;
  subjects: string[];
  totalAmount: number;
  status: "PENDING" | "ACCEPTED" | "COMPLETED";
  marks?: ReevaluationMarksMap;
  createdAt: string;
}

function escapeHtml(str: string): string {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const bnToEn = (s: string) =>
  s.replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)));

export default function ReevaluationSheet({
  mode,
  items: externalItems,
  searchQuery = "",
  onSaved,
}: {
  mode: "admin" | "madrasa";
  items?: ReevaluationSheetItem[];
  searchQuery?: string;
  onSaved?: (updatedItems: ReevaluationSheetItem[]) => void;
}) {
  const isAdmin = mode === "admin";
  const [items, setItems] = useState<ReevaluationSheetItem[]>(externalItems || []);
  const [loading, setLoading] = useState(!externalItems);
  const [authError, setAuthError] = useState(false);
  const [draftMarks, setDraftMarks] = useState<Record<string, ReevaluationMarksMap>>({});
  const [saving, setSaving] = useState(false);

  // Sync when admin passes items from parent without wiping unsaved edits
  useEffect(() => {
    if (externalItems) {
      setItems(externalItems);
      setDraftMarks((prev) => {
        const next = { ...prev };
        for (const item of externalItems) {
          if (!(item.id in next)) {
            next[item.id] = item.marks ? { ...item.marks } : {};
          }
        }
        return next;
      });
      setLoading(false);
    }
  }, [externalItems]);

  // Self-fetch for madrasa read-only mode
  useEffect(() => {
    if (externalItems) return;
    const load = async () => {
      setLoading(true);
      setAuthError(false);
      try {
        const res = await fetch(`/api/reevaluation?mode=madrasa&t=${Date.now()}`, {
          cache: "no-store",
        });
        if (res.status === 401) {
          setAuthError(true);
          setItems([]);
          return;
        }
        if (res.ok) {
          const data = await res.json();
          const list: ReevaluationSheetItem[] = Array.isArray(data.requests) ? data.requests : [];
          setItems(list);
        }
      } catch {
        setItems([]);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [externalItems]);

  // Block Ctrl+P / Cmd+P on Madrasa view
  useEffect(() => {
    if (isAdmin) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "p") {
        e.preventDefault();
        toast.error("মাদরাসা কর্তৃপক্ষের জন্য প্রিন্ট অনুমোদিত নয়");
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isAdmin]);

  const handleMarkChange = (
    rowId: string,
    subject: string,
    field: "prev" | "revised",
    value: string
  ) => {
    if (!isAdmin) return;
    const cleanVal = bnToEn(value).replace(/[^0-9.]/g, "").slice(0, 5);
    setDraftMarks((prev) => ({
      ...prev,
      [rowId]: {
        ...(prev[rowId] || {}),
        [subject]: {
          ...(prev[rowId]?.[subject] || {}),
          [field]: cleanVal,
        },
      },
    }));
  };

  const visibleItems = searchQuery.trim()
    ? items.filter((item) => {
        const q = searchQuery.trim().toLowerCase();
        return (
          item.rollNo.toLowerCase().includes(q) ||
          item.studentName.toLowerCase().includes(q) ||
          item.madrasaName.toLowerCase().includes(q) ||
          item.trackingId.toLowerCase().includes(q)
        );
      })
    : items;

  const handleSaveAll = async (markCompleted = false) => {
    if (!isAdmin || items.length === 0) return;
    setSaving(true);
    try {
      const updates = items.map((item) => {
        const rowMarks = draftMarks[item.id] || {};
        const hasAnyMarks = Object.values(rowMarks).some(
          (m) => (m?.prev && m.prev.trim() !== "") || (m?.revised && m.revised.trim() !== "")
        );
        return {
          id: item.id,
          marks: rowMarks,
          markCompleted: markCompleted && hasAnyMarks,
        };
      });

      const res = await fetch("/api/reevaluation", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "bulk_update_marks", updates }),
      });

      if (res.ok) {
        const data = await res.json();
        toast.success(markCompleted ? "নম্বর সেভ ও সম্পন্ন করা হয়েছে" : "নম্বর শীট সেভ হয়েছে");
        if (onSaved && Array.isArray(data.requests)) {
          onSaved(data.requests);
        }
      } else {
        toast.error("সেভ করতে ব্যর্থ হয়েছে");
      }
    } catch {
      toast.error("নেটওয়ার্ক ত্রুটি");
    } finally {
      setSaving(false);
    }
  };

  const handlePrintSheet = () => {
    if (!isAdmin) return;
    const sourceItems = visibleItems;
    const minRows = Math.max(sourceItems.length, 25);

    const rowsHtml = Array.from({ length: minRows })
      .map((_, idx) => {
        const item = sourceItems[idx];
        const rowMarks = item ? draftMarks[item.id] || item.marks || {} : undefined;
        const summary = item ? calculateMarksSummary(rowMarks, REEVALUATION_SUBJECTS) : null;

        const subjectCells = REEVALUATION_SUBJECTS.map((sub) => {
          const prevVal = escapeHtml(rowMarks?.[sub]?.prev || "");
          const revVal = escapeHtml(rowMarks?.[sub]?.revised || "");
          return `<td>${prevVal}</td><td>${revVal}</td>`;
        }).join("");

        return `
          <tr>
            <td class="col-sl">${idx + 1}</td>
            <td class="col-roll">${item ? escapeHtml(item.rollNo) : ""}</td>
            ${subjectCells}
            <td class="col-total">${summary && summary.totalPrev !== null ? summary.totalPrev : ""}</td>
            <td class="col-total">${summary && summary.totalRevised !== null ? summary.totalRevised : ""}</td>
            <td class="col-diff">${summary && summary.diff !== null ? summary.diffLabel : ""}</td>
          </tr>
        `;
      })
      .join("");

    const subjectHeaders = REEVALUATION_SUBJECTS.map(
      (sub) => `<th colspan="2">${sub}</th>`
    ).join("");

    const subSubHeaders = REEVALUATION_SUBJECTS.map(
      () => `<th class="sub-th">পূর্বের নম্বর</th><th class="sub-th">সংশোধিত নম্বর</th>`
    ).join("");

    const html = `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="utf-8" />
  <title>পুনঃমূল্যায়ন তালিকা – ৩য় শ্রেণি</title>
  <link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;600;700&display=swap" rel="stylesheet">
  <style>
    @page { size: A4 landscape; margin: 8mm; }
    * { box-sizing: border-box; font-family: 'Hind Siliguri', 'SolaimanLipi', sans-serif; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { margin: 0; padding: 0; color: #000; background: #fff; }
    .sheet-title { text-align: center; font-size: 16px; font-weight: 700; margin: 0 0 8px 0; }
    table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 10px; page-break-inside: auto; break-inside: auto; }
    thead { display: table-header-group; }
    tr { page-break-inside: avoid; break-inside: avoid; }
    th, td { border: 1px solid #334155; text-align: center; padding: 3px 2px; height: 22px; word-wrap: break-word; }
    thead tr:first-child th { background: #333333; color: #ffffff; font-weight: 700; font-size: 10px; }
    thead tr:nth-child(2) th.sub-th { background: #e2e8f0; color: #0f172a; font-weight: 700; font-size: 8px; line-height: 1.15; }
    .col-sl { width: 30px; font-weight: 700; }
    .col-roll { width: 50px; font-weight: 700; }
    .col-total { width: 44px; font-weight: 700; background: #f8fafc; }
    .col-diff { width: 42px; font-weight: 700; background: #f8fafc; }
  </style>
</head>
<body>
  <h2 class="sheet-title">পুনঃমূল্যায়ন তালিকা – ৩য় শ্রেণি</h2>
  <table>
    <thead>
      <tr>
        <th rowspan="2" class="col-sl">ক্রমিক</th>
        <th rowspan="2" class="col-roll">রোল নং</th>
        ${subjectHeaders}
        <th rowspan="2" class="col-total">মোট প্রাপ্ত</th>
        <th rowspan="2" class="col-total">মোট সংশোধিত</th>
        <th rowspan="2" class="col-diff">পরিবর্তন</th>
      </tr>
      <tr>
        ${subSubHeaders}
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
  </table>
</body>
</html>`;

    // Use hidden iframe so popup blockers never interfere and Save-as-PDF works cleanly
    const existing = document.getElementById("reeval-print-iframe");
    if (existing) existing.remove();

    const iframe = document.createElement("iframe");
    iframe.id = "reeval-print-iframe";
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) {
      iframe.remove();
      toast.error("প্রিন্ট প্রস্তুত করা যায়নি");
      return;
    }

    doc.open();
    doc.write(html);
    doc.close();

    const triggerPrint = () => {
      const win = iframe.contentWindow;
      if (!win) return;
      win.focus();
      win.print();
      setTimeout(() => {
        if (document.body.contains(iframe)) iframe.remove();
      }, 2000);
    };

    iframe.onload = () => {
      const fonts = (iframe.contentWindow?.document as any)?.fonts;
      if (fonts?.ready) {
        Promise.race([
          fonts.ready,
          new Promise((resolve) => setTimeout(resolve, 1200)),
        ]).then(triggerPrint);
      } else {
        setTimeout(triggerPrint, 350);
      }
    };
  };

  if (loading) {
    return (
      <div className="py-16 flex justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-[#095738]" />
      </div>
    );
  }

  return (
    <div
      className={`space-y-3 ${!isAdmin ? "madrasa-no-print-sheet select-none" : ""}`}
      onContextMenu={!isAdmin ? (e) => e.preventDefault() : undefined}
    >
      {/* Hide sheet on print if Madrasa user tries to print */}
      {!isAdmin && (
        <style>{`@media print { .madrasa-no-print-sheet { display: none !important; } }`}</style>
      )}

      {/* Sheet Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-2.5 shadow-2xs">
        <div>
          <h2 className="font-black text-slate-900 text-sm sm:text-base">
            পুনঃমূল্যায়ন তালিকা – ৩য় শ্রেণি
          </h2>
          {!isAdmin && (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 mt-0.5">
              <Lock className="w-3 h-3 text-amber-600" />
              শুধুমাত্র দেখার জন্য (প্রিন্ট বা ডাউনলোড বন্ধ)
            </span>
          )}
        </div>

        {isAdmin && (
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              disabled={saving || items.length === 0}
              onClick={() => handleSaveAll(false)}
              className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>সেভ করুন</span>
            </button>
            <button
              type="button"
              disabled={saving || items.length === 0}
              onClick={() => handleSaveAll(true)}
              className="px-3 py-1.5 rounded-xl bg-[#095738] hover:bg-[#07472e] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-xs"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>সেভ ও সম্পন্ন</span>
            </button>
            <button
              type="button"
              onClick={handlePrintSheet}
              className="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>প্রিন্ট / PDF</span>
            </button>
          </div>
        )}
      </div>

      {/* Sheet Table */}
      {authError ? (
        <div className="bg-white rounded-2xl border border-amber-200 py-14 text-center text-xs font-bold text-amber-800">
          পুনঃমূল্যায়ন শীট দেখতে অনুগ্রহ করে মাদরাসা অ্যাকাউন্টে লগইন করুন
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 py-14 text-center text-xs font-bold text-slate-400">
          {searchQuery.trim()
            ? "অনুসন্ধানের সাথে কোনো রোল বা শিক্ষার্থী মেলেনি"
            : isAdmin
              ? "এখনো কোনো পুনঃমূল্যায়ন আবেদন আসেনি"
              : "অ্যাডমিন কর্তৃক পূরণকৃত কোনো পুনঃমূল্যায়ন শীট এখনো প্রকাশিত হয়নি"}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-x-auto">
          <table className="w-full border-collapse text-center min-w-[1180px]">
            <thead>
              <tr className="bg-slate-800 text-white text-xs">
                <th rowSpan={2} className="border border-slate-600 px-2 py-2.5 w-12 font-bold">
                  ক্রমিক
                </th>
                <th rowSpan={2} className="border border-slate-600 px-2 py-2.5 w-20 font-bold">
                  রোল নং
                </th>
                {REEVALUATION_SUBJECTS.map((sub) => (
                  <th
                    key={sub}
                    colSpan={2}
                    className="border border-slate-600 px-1.5 py-2 font-bold"
                  >
                    {sub}
                  </th>
                ))}
                <th rowSpan={2} className="border border-slate-600 px-2 py-2.5 w-16 font-bold bg-slate-900">
                  মোট প্রাপ্ত
                </th>
                <th rowSpan={2} className="border border-slate-600 px-2 py-2.5 w-16 font-bold bg-slate-900">
                  মোট সংশোধিত
                </th>
                <th rowSpan={2} className="border border-slate-600 px-2 py-2.5 w-16 font-bold bg-slate-900">
                  পরিবর্তন
                </th>
              </tr>
              <tr className="bg-slate-100 text-slate-700 text-[10.5px]">
                {REEVALUATION_SUBJECTS.map((sub) => (
                  <React.Fragment key={`${sub}-sub`}>
                    <th className="border border-slate-300 px-1 py-1.5 font-bold w-14">
                      পূর্বের নম্বর
                    </th>
                    <th className="border border-slate-300 px-1 py-1.5 font-bold w-14">
                      সংশোধিত নম্বর
                    </th>
                  </React.Fragment>
                ))}
              </tr>
            </thead>
            <tbody className="text-xs">
              {visibleItems.map((item, idx) => {
                const rowMarks = isAdmin ? draftMarks[item.id] || {} : item.marks || {};
                const summary = calculateMarksSummary(rowMarks, REEVALUATION_SUBJECTS);

                return (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="border border-slate-200 py-2 px-1.5 font-mono font-bold text-slate-600">
                      {idx + 1}
                    </td>
                    <td
                      className="border border-slate-200 py-2 px-1.5 font-mono font-black text-slate-900"
                      title={`${item.studentName} • ${item.madrasaName}`}
                    >
                      {item.rollNo}
                    </td>

                    {REEVALUATION_SUBJECTS.map((sub) => {
                      const isRequested = item.subjects?.includes(sub);
                      const prevVal = rowMarks?.[sub]?.prev ?? "";
                      const revVal = rowMarks?.[sub]?.revised ?? "";

                      return (
                        <React.Fragment key={`${item.id}-${sub}`}>
                          <td
                            className={`border border-slate-200 p-1 ${
                              isRequested ? "bg-emerald-50/40" : ""
                            }`}
                          >
                            {isAdmin ? (
                              <input
                                type="text"
                                inputMode="decimal"
                                value={prevVal}
                                onChange={(e) =>
                                  handleMarkChange(item.id, sub, "prev", e.target.value)
                                }
                                placeholder="—"
                                className="w-full text-center font-mono text-xs py-1 rounded border border-transparent hover:border-slate-300 focus:border-[#095738] focus:bg-white focus:outline-none bg-transparent"
                              />
                            ) : (
                              <span className="font-mono font-semibold text-slate-700">
                                {prevVal || "—"}
                              </span>
                            )}
                          </td>
                          <td
                            className={`border border-slate-200 p-1 ${
                              isRequested ? "bg-emerald-50/40" : ""
                            }`}
                          >
                            {isAdmin ? (
                              <input
                                type="text"
                                inputMode="decimal"
                                value={revVal}
                                onChange={(e) =>
                                  handleMarkChange(item.id, sub, "revised", e.target.value)
                                }
                                placeholder="—"
                                className="w-full text-center font-mono text-xs font-bold text-[#095738] py-1 rounded border border-transparent hover:border-slate-300 focus:border-[#095738] focus:bg-white focus:outline-none bg-transparent"
                              />
                            ) : (
                              <span className="font-mono font-bold text-[#095738]">
                                {revVal || "—"}
                              </span>
                            )}
                          </td>
                        </React.Fragment>
                      );
                    })}

                    <td className="border border-slate-200 py-2 px-1.5 font-mono font-bold bg-slate-50 text-slate-800">
                      {summary.totalPrev !== null ? summary.totalPrev : "—"}
                    </td>
                    <td className="border border-slate-200 py-2 px-1.5 font-mono font-black bg-slate-50 text-[#095738]">
                      {summary.totalRevised !== null ? summary.totalRevised : "—"}
                    </td>
                    <td
                      className={`border border-slate-200 py-2 px-1.5 font-mono font-black bg-slate-50 ${
                        summary.diff && summary.diff > 0
                          ? "text-emerald-700"
                          : summary.diff && summary.diff < 0
                            ? "text-red-600"
                            : "text-slate-500"
                      }`}
                    >
                      {summary.diffLabel}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
