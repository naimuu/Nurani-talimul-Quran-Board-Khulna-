"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  FileSearch,
  MoreVertical,
  Search,
  RefreshCw,
  CheckCircle2,
  Check,
  Clock,
  Trash2,
  Eye,
  Settings,
  X,
  Phone,
  Building2,
  Loader2,
  LayoutGrid,
  Table2,
} from "lucide-react";
import toast from "react-hot-toast";
import ReevaluationSheet from "@/components/reevaluation/ReevaluationSheet";
import { REEVALUATION_SUBJECTS, ReevaluationMarksMap } from "@/lib/reevaluationSubjects";

type ReevaluationStatus = "PENDING" | "ACCEPTED" | "COMPLETED";

interface ReevaluationItem {
  id: string;
  trackingId: string;
  studentName: string;
  rollNo: string;
  madrasaName: string;
  phone: string;
  className: string;
  subjects: string[];
  feePerSubject: number;
  totalAmount: number;
  paymentMethod: string;
  senderNumber?: string;
  trxId?: string;
  marks?: ReevaluationMarksMap;
  status: ReevaluationStatus;
  createdAt: string;
}

interface ClassConfig {
  id: string;
  name: string;
  subjects: string[];
}

interface ReevaluationConfig {
  feePerSubject: number;
  classes: ClassConfig[];
}

const STATUS_META: Record<
  ReevaluationStatus,
  { label: string; pill: string }
> = {
  PENDING: {
    label: "অপেক্ষমান",
    pill: "bg-amber-50 text-amber-800 border-amber-200",
  },
  ACCEPTED: {
    label: "গৃহীত",
    pill: "bg-blue-50 text-blue-800 border-blue-200",
  },
  COMPLETED: {
    label: "সম্পন্ন",
    pill: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
};

export default function ReevaluationManagementView() {
  const [items, setItems] = useState<ReevaluationItem[]>([]);
  const [config, setConfig] = useState<ReevaluationConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<"cards" | "sheet">("cards");
  const [filterTab, setFilterTab] = useState<"ALL" | ReevaluationStatus>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [detailItem, setDetailItem] = useState<ReevaluationItem | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Settings form state
  const [feeInput, setFeeInput] = useState("100");
  const [classNameInput, setClassNameInput] = useState("তৃতীয় শ্রেণি");
  const [subjectsInput, setSubjectsInput] = useState("");
  const [savingSettings, setSavingSettings] = useState(false);

  const fetchAll = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/reevaluation?t=${Date.now()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setItems(Array.isArray(data.requests) ? data.requests : []);
        if (data.config) {
          setConfig(data.config);
          setFeeInput(String(data.config.feePerSubject || 100));
          const firstClass = data.config.classes?.[0];
          if (firstClass) {
            setClassNameInput(firstClass.name || "তৃতীয় শ্রেণি");
            setSubjectsInput((firstClass.subjects || []).join(", "));
          }
        }
      }
    } catch {
      toast.error("তথ্য লোড করা যায়নি");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  // Close 3-dot dropdown on outside click
  useEffect(() => {
    const close = () => setOpenMenuId(null);
    if (openMenuId) {
      window.addEventListener("click", close);
      return () => window.removeEventListener("click", close);
    }
  }, [openMenuId]);

  const summary = useMemo(() => {
    return {
      total: items.length,
      pending: items.filter((i) => i.status === "PENDING").length,
      accepted: items.filter((i) => i.status === "ACCEPTED").length,
      completed: items.filter((i) => i.status === "COMPLETED").length,
      totalAmount: items.reduce((s, i) => s + (Number(i.totalAmount) || 0), 0),
    };
  }, [items]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (filterTab !== "ALL" && item.status !== filterTab) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        item.studentName.toLowerCase().includes(q) ||
        item.rollNo.toLowerCase().includes(q) ||
        item.madrasaName.toLowerCase().includes(q) ||
        item.phone.includes(q) ||
        item.trackingId.toLowerCase().includes(q) ||
        (item.trxId || "").toLowerCase().includes(q)
      );
    });
  }, [items, filterTab, searchQuery]);

  const updateStatus = async (id: string, status: ReevaluationStatus) => {
    setOpenMenuId(null);
    try {
      const res = await fetch("/api/reevaluation", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      if (res.ok) {
        setItems((prev) =>
          prev.map((i) => (i.id === id ? { ...i, status } : i))
        );
        if (detailItem?.id === id) {
          setDetailItem((prev) => (prev ? { ...prev, status } : null));
        }
        toast.success(STATUS_META[status].label);
      } else {
        toast.error("আপডেট ব্যর্থ");
      }
    } catch {
      toast.error("নেটওয়ার্ক ত্রুটি");
    }
  };

  const deleteItem = async (id: string) => {
    setOpenMenuId(null);
    if (!confirm("আবেদনটি মুছে ফেলবেন?")) return;
    try {
      const res = await fetch(`/api/reevaluation?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setItems((prev) => prev.filter((i) => i.id !== id));
        if (detailItem?.id === id) setDetailItem(null);
        toast.success("মুছে ফেলা হয়েছে");
      } else {
        toast.error("মুছতে ব্যর্থ");
      }
    } catch {
      toast.error("নেটওয়ার্ক ত্রুটি");
    }
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const fee = Number(feeInput);
    const subjects = subjectsInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!fee || fee <= 0 || subjects.length === 0) {
      toast.error("সঠিক ফি ও বিষয় দিন");
      return;
    }

    setSavingSettings(true);
    try {
      const res = await fetch("/api/reevaluation", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_config",
          feePerSubject: fee,
          classes: [
            {
              id: config?.classes?.[0]?.id || "class-3",
              name: classNameInput.trim() || "তৃতীয় শ্রেণি",
              subjects,
            },
          ],
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setConfig(data.config);
        setSettingsOpen(false);
        toast.success("সেটিংস সেভ হয়েছে");
      } else {
        toast.error("সেভ ব্যর্থ");
      }
    } catch {
      toast.error("নেটওয়ার্ক ত্রুটি");
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#095738] text-white flex items-center justify-center shadow-xs">
            <FileSearch className="w-5 h-5" />
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900">
            পুনঃমূল্যায়ন
          </h1>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex p-0.5 bg-slate-100 rounded-xl border border-slate-200">
            <button
              type="button"
              onClick={() => setViewMode("cards")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                viewMode === "cards"
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>কার্ড</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("sheet")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                viewMode === "sheet"
                  ? "bg-[#095738] text-white shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              <span>নম্বর শীট</span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>ফি ও বিষয়</span>
          </button>
          <button
            type="button"
            onClick={fetchAll}
            disabled={loading}
            className="p-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer shadow-2xs"
            title="রিফ্রেশ"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs">
          <span className="text-[11px] font-bold text-slate-500">মোট আবেদন</span>
          <div className="text-xl font-black text-slate-900 mt-0.5">{summary.total}</div>
        </div>
        <div className="bg-white p-3.5 rounded-2xl border border-amber-200/80 shadow-2xs">
          <span className="text-[11px] font-bold text-amber-700">অপেক্ষমান</span>
          <div className="text-xl font-black text-amber-700 mt-0.5">{summary.pending}</div>
        </div>
        <div className="bg-white p-3.5 rounded-2xl border border-blue-200/80 shadow-2xs">
          <span className="text-[11px] font-bold text-blue-700">গৃহীত</span>
          <div className="text-xl font-black text-blue-700 mt-0.5">{summary.accepted}</div>
        </div>
        <div className="bg-white p-3.5 rounded-2xl border border-emerald-200/80 shadow-2xs">
          <span className="text-[11px] font-bold text-emerald-700">সম্পন্ন</span>
          <div className="text-xl font-black text-emerald-700 mt-0.5">{summary.completed}</div>
        </div>
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs col-span-2 sm:col-span-1">
          <span className="text-[11px] font-bold text-slate-500">মোট ফি</span>
          <div className="text-xl font-black text-[#095738] font-mono mt-0.5">
            ৳{summary.totalAmount}
          </div>
        </div>
      </div>

      {/* Filter Tabs & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {(
            [
              { id: "ALL", label: "সকল", count: summary.total },
              { id: "PENDING", label: "অপেক্ষমান", count: summary.pending },
              { id: "ACCEPTED", label: "গৃহীত", count: summary.accepted },
              { id: "COMPLETED", label: "সম্পন্ন", count: summary.completed },
            ] as const
          ).map((tab) => {
            const active = filterTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterTab(tab.id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition cursor-pointer ${
                  active
                    ? "bg-[#095738] text-white shadow-xs"
                    : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full font-black ${
                    active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="নাম, রোল, মোবাইল, ID..."
            className="w-full pl-8 pr-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-[#095738]"
          />
        </div>
      </div>

      {/* Sheet View or Cards Grid */}
      {viewMode === "sheet" ? (
        <ReevaluationSheet
          mode="admin"
          items={filteredItems}
          onSaved={(updated) => setItems(updated as ReevaluationItem[])}
        />
      ) : loading ? (
        <div className="py-16 flex justify-center">
          <Loader2 className="w-7 h-7 animate-spin text-[#095738]" />
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 py-14 text-center text-slate-400 text-xs font-bold">
          কোনো আবেদন নেই
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {filteredItems.map((item) => {
            const statusMeta = STATUS_META[item.status] || STATUS_META.PENDING;
            const isMenuOpen = openMenuId === item.id;

            return (
              <div
                key={item.id}
                className="bg-white rounded-2xl border border-slate-200/90 p-3.5 shadow-2xs hover:shadow-md transition-all flex flex-col justify-between gap-2.5 relative"
              >
                {/* Top Row: ID + Status + 3-dot Menu */}
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-black text-slate-700 bg-slate-100 px-2 py-0.5 rounded-lg">
                    {item.trackingId}
                  </span>

                  <div className="flex items-center gap-1.5">
                    <span
                      className={`text-[10.5px] font-bold px-2 py-0.5 rounded-full border ${statusMeta.pill}`}
                    >
                      {statusMeta.label}
                    </span>

                    <div className="relative">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenMenuId(isMenuOpen ? null : item.id);
                        }}
                        className="w-7 h-7 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </button>

                      {isMenuOpen && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="absolute right-0 top-8 z-30 w-40 bg-white rounded-xl shadow-xl border border-slate-200 py-1 text-xs font-bold"
                        >
                          {item.status !== "ACCEPTED" && (
                            <button
                              type="button"
                              onClick={() => updateStatus(item.id, "ACCEPTED")}
                              className="w-full px-3 py-2 text-left text-blue-700 hover:bg-blue-50 flex items-center gap-2 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>গ্রহণ করুন</span>
                            </button>
                          )}
                          {item.status !== "COMPLETED" && (
                            <button
                              type="button"
                              onClick={() => updateStatus(item.id, "COMPLETED")}
                              className="w-full px-3 py-2 text-left text-emerald-700 hover:bg-emerald-50 flex items-center gap-2 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>সম্পন্ন করুন</span>
                            </button>
                          )}
                          {item.status !== "PENDING" && (
                            <button
                              type="button"
                              onClick={() => updateStatus(item.id, "PENDING")}
                              className="w-full px-3 py-2 text-left text-amber-700 hover:bg-amber-50 flex items-center gap-2 cursor-pointer"
                            >
                              <Clock className="w-3.5 h-3.5" />
                              <span>অপেক্ষমান</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              setDetailItem(item);
                            }}
                            className="w-full px-3 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>বিস্তারিত</span>
                          </button>
                          <div className="my-1 border-t border-slate-100" />
                          <button
                            type="button"
                            onClick={() => deleteItem(item.id)}
                            className="w-full px-3 py-2 text-left text-red-600 hover:bg-red-50 flex items-center gap-2 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>মুছে ফেলুন</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Student & Madrasa */}
                <div className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="font-bold text-sm text-slate-900 truncate">
                      {item.studentName}
                    </h3>
                    <span className="text-[11px] font-mono font-bold text-slate-500 shrink-0">
                      রোল: {item.rollNo}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500 truncate">
                    <Building2 className="w-3 h-3 shrink-0 text-slate-400" />
                    <span className="truncate">{item.madrasaName}</span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span className="flex items-center gap-1 font-mono">
                      <Phone className="w-3 h-3 text-slate-400" />
                      {item.phone}
                    </span>
                    <span className="font-semibold text-slate-600">{item.className}</span>
                  </div>
                </div>

                {/* Subjects Chips */}
                <div className="flex flex-wrap gap-1">
                  {item.subjects.map((sub) => (
                    <span
                      key={sub}
                      className="text-[10.5px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200/70 px-2 py-0.5 rounded-md"
                    >
                      {sub}
                    </span>
                  ))}
                </div>

                {/* Bottom Row: Amount + Payment */}
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                  <div className="text-[11px] text-slate-500 truncate">
                    <span className="font-bold text-slate-700">{item.paymentMethod}</span>
                    {item.trxId && (
                      <span className="ml-1.5 font-mono text-slate-500">{item.trxId}</span>
                    )}
                  </div>
                  <span className="font-mono font-black text-sm text-[#095738] shrink-0">
                    ৳{item.totalAmount}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Details Modal */}
      {detailItem && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setDetailItem(null)}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <span className="font-mono font-black text-sm text-slate-800">
                {detailItem.trackingId}
              </span>
              <button
                type="button"
                onClick={() => setDetailItem(null)}
                className="w-7 h-7 rounded-full hover:bg-slate-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-2.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">শিক্ষার্থী</span>
                <span className="font-bold text-slate-900">{detailItem.studentName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">রোল / শ্রেণি</span>
                <span className="font-bold text-slate-900">
                  {detailItem.rollNo} • {detailItem.className}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">মাদরাসা</span>
                <span className="font-bold text-slate-900">{detailItem.madrasaName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">মোবাইল</span>
                <span className="font-mono font-bold text-slate-900">{detailItem.phone}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">বিষয় ({detailItem.subjects.length}টি)</span>
                <span className="font-bold text-slate-900 text-right max-w-[65%]">
                  {detailItem.subjects.join(", ")}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">পেমেন্ট</span>
                <span className="font-bold text-slate-900">
                  {detailItem.paymentMethod}
                  {detailItem.senderNumber ? ` (${detailItem.senderNumber})` : ""}
                </span>
              </div>
              {detailItem.trxId && (
                <div className="flex justify-between">
                  <span className="text-slate-500">TrxID</span>
                  <span className="font-mono font-bold text-slate-900">{detailItem.trxId}</span>
                </div>
              )}
              <div className="flex justify-between pt-2 border-t border-slate-100">
                <span className="text-slate-500 font-bold">মোট ফি</span>
                <span className="font-mono font-black text-base text-[#095738]">
                  ৳{detailItem.totalAmount}
                </span>
              </div>

              <div className="pt-3 flex gap-2">
                {detailItem.status !== "ACCEPTED" && (
                  <button
                    type="button"
                    onClick={() => updateStatus(detailItem.id, "ACCEPTED")}
                    className="flex-1 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
                  >
                    গ্রহণ করুন
                  </button>
                )}
                {detailItem.status !== "COMPLETED" && (
                  <button
                    type="button"
                    onClick={() => updateStatus(detailItem.id, "COMPLETED")}
                    className="flex-1 py-2 rounded-xl bg-[#095738] hover:bg-[#07472e] text-white font-bold cursor-pointer"
                  >
                    সম্পন্ন করুন
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Fee & Subject Settings Modal */}
      {settingsOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSettingsOpen(false)}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <span className="font-bold text-sm text-slate-800">ফি ও বিষয় সেটিংস</span>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="w-7 h-7 rounded-full hover:bg-slate-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={saveSettings} className="p-4 space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">শ্রেণির নাম</label>
                <input
                  type="text"
                  value={classNameInput}
                  onChange={(e) => setClassNameInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-semibold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">প্রতি বিষয় ফি (৳)</label>
                <input
                  type="number"
                  min={1}
                  value={feeInput}
                  onChange={(e) => setFeeInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono font-bold"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-slate-700">বিষয়সমূহ (কমা দিয়ে)</label>
                  <button
                    type="button"
                    onClick={() => setSubjectsInput(REEVALUATION_SUBJECTS.join(", "))}
                    className="text-[11px] font-bold text-[#095738] hover:underline cursor-pointer"
                  >
                    ডিফল্ট ৭টি বিষয়
                  </button>
                </div>
                <textarea
                  rows={3}
                  value={subjectsInput}
                  onChange={(e) => setSubjectsInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-semibold"
                />
              </div>
              <button
                type="submit"
                disabled={savingSettings}
                className="w-full py-2.5 rounded-xl bg-[#095738] hover:bg-[#07472e] text-white font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                {savingSettings && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>সেভ করুন</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
