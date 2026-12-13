"use client";

import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { X, Check, Loader2, CheckCircle2, Copy, FileSearch } from "lucide-react";
import {
  sanitizeBdMobileInput,
  getBdMobileValidationError,
  isValidBdMobile,
} from "@/lib/phoneValidation";

interface ClassConfig {
  id: string;
  name: string;
  subjects: string[];
}

interface ReevaluationConfig {
  feePerSubject: number;
  classes: ClassConfig[];
}

const FALLBACK_CONFIG: ReevaluationConfig = {
  feePerSubject: 100,
  classes: [
    {
      id: "class-3",
      name: "তৃতীয় শ্রেণি",
      subjects: [
        "কুরআন ও তাজভীদ",
        "আরবী ও দ্বীনিয়াত",
        "বাংলা",
        "ইংরেজি",
        "গণিত",
        "সাধারণ জ্ঞান",
      ],
    },
  ],
};

const PAYMENT_METHODS = ["বিকাশ", "নগদ", "রকেট", "অফিস নগদ"];

export default function ReevaluationModal({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [config, setConfig] = useState<ReevaluationConfig>(FALLBACK_CONFIG);
  const [selectedClassId, setSelectedClassId] = useState<string>("class-3");
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([]);

  const [studentName, setStudentName] = useState("");
  const [rollNo, setRollNo] = useState("");
  const [madrasaName, setMadrasaName] = useState("");
  const [phone, setPhone] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("বিকাশ");
  const [senderNumber, setSenderNumber] = useState("");
  const [trxId, setTrxId] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [submittedItem, setSubmittedItem] = useState<any>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    fetch("/api/reevaluation?mode=config")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.config?.classes?.length) {
          setConfig(data.config);
          setSelectedClassId(data.config.classes[0].id);
        }
      })
      .catch(() => {});
  }, [isOpen]);

  const activeClass =
    config.classes.find((c) => c.id === selectedClassId) || config.classes[0];

  const toggleSubject = (sub: string) => {
    setSelectedSubjects((prev) =>
      prev.includes(sub) ? prev.filter((s) => s !== sub) : [...prev, sub]
    );
  };

  const totalAmount = selectedSubjects.length * config.feePerSubject;

  const resetForm = () => {
    setSelectedSubjects([]);
    setStudentName("");
    setRollNo("");
    setMadrasaName("");
    setPhone("");
    setPaymentMethod("বিকাশ");
    setSenderNumber("");
    setTrxId("");
    setErrorMsg("");
    setSubmittedItem(null);
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (selectedSubjects.length === 0) {
      setErrorMsg("অন্তত ১টি বিষয় নির্বাচন করুন");
      return;
    }
    if (!studentName.trim() || !rollNo.trim() || !madrasaName.trim()) {
      setErrorMsg("নাম, রোল ও মাদরাসার নাম পূরণ করুন");
      return;
    }
    const phoneErr = getBdMobileValidationError(phone);
    if (phoneErr) {
      setErrorMsg(phoneErr);
      return;
    }
    if (paymentMethod !== "অফিস নগদ") {
      const sErr = getBdMobileValidationError(senderNumber);
      if (sErr) {
        setErrorMsg(`প্রেরক নম্বর: ${sErr}`);
        return;
      }
      if (!trxId.trim()) {
        setErrorMsg("TrxID লিখুন");
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/reevaluation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentName: studentName.trim(),
          rollNo: rollNo.trim(),
          madrasaName: madrasaName.trim(),
          phone: phone.trim(),
          className: activeClass.name,
          subjects: selectedSubjects,
          paymentMethod,
          senderNumber: paymentMethod !== "অফিস নগদ" ? senderNumber.trim() : undefined,
          trxId: paymentMethod !== "অফিস নগদ" ? trxId.trim() : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "আবেদন জমা হয়নি");
        return;
      }
      setSubmittedItem(data.item);
    } catch {
      setErrorMsg("নেটওয়ার্ক ত্রুটি, আবার চেষ্টা করুন");
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen || !mounted) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-4 animate-in fade-in duration-150"
      onClick={handleClose}
    >
      <div
        className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3.5 bg-gradient-to-r from-[#095738] to-[#0d734b] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <FileSearch className="w-4 h-4 text-amber-300" />
            <h3 className="font-bold text-sm sm:text-base">পুনঃমূল্যায়ন আবেদন</h3>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        {submittedItem ? (
          <div className="p-6 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto border border-emerald-200">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div>
              <h4 className="font-black text-slate-900 text-lg">আবেদন গৃহীত হয়েছে</h4>
              <div className="mt-2 inline-flex items-center gap-2 bg-slate-100 px-3.5 py-1.5 rounded-xl border border-slate-200">
                <span className="font-mono font-black text-sm text-[#095738]">
                  {submittedItem.trackingId}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(submittedItem.trackingId);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1800);
                  }}
                  className="text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="bg-slate-50 rounded-xl p-3 text-xs text-slate-700 space-y-1 text-left border border-slate-200">
              <div className="flex justify-between">
                <span className="text-slate-500">শিক্ষার্থী</span>
                <span className="font-bold">{submittedItem.studentName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">রোল / শ্রেণি</span>
                <span className="font-bold">{submittedItem.rollNo} • {submittedItem.className}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">বিষয় ({submittedItem.subjects.length}টি)</span>
                <span className="font-bold text-right max-w-[65%]">{submittedItem.subjects.join(", ")}</span>
              </div>
              <div className="flex justify-between pt-1 border-t border-slate-200">
                <span className="text-slate-500">মোট ফি</span>
                <span className="font-black text-[#095738]">৳{submittedItem.totalAmount}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleClose}
              className="w-full py-2.5 bg-[#095738] hover:bg-[#07472e] text-white font-bold rounded-xl text-sm transition cursor-pointer"
            >
              সম্পন্ন
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-4 space-y-3.5 overflow-y-auto flex-1">
            {errorMsg && (
              <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold">
                {errorMsg}
              </div>
            )}

            {/* Class Selector */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">শ্রেণি</label>
              <div className="flex flex-wrap gap-1.5">
                {config.classes.map((cls) => {
                  const active = cls.id === activeClass?.id;
                  return (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() => {
                        setSelectedClassId(cls.id);
                        setSelectedSubjects([]);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                        active
                          ? "bg-[#095738] text-white border-[#095738] shadow-xs"
                          : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {cls.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Subjects Multi-select */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-slate-700">বিষয় নির্বাচন</label>
                <span className="text-[11px] font-bold text-emerald-700">
                  প্রতি বিষয় ৳{config.feePerSubject}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(activeClass?.subjects || []).map((sub) => {
                  const isSelected = selectedSubjects.includes(sub);
                  return (
                    <button
                      key={sub}
                      type="button"
                      onClick={() => toggleSubject(sub)}
                      className={`px-2.5 py-2 rounded-xl text-xs font-bold border text-left flex items-center justify-between gap-1.5 transition cursor-pointer ${
                        isSelected
                          ? "bg-emerald-50 border-emerald-500 text-emerald-900"
                          : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <span className="truncate">{sub}</span>
                      <span
                        className={`w-4 h-4 rounded-md flex items-center justify-center shrink-0 border ${
                          isSelected
                            ? "bg-[#095738] border-[#095738] text-white"
                            : "border-slate-300 bg-white"
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live Total Strip */}
            <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
              <span className="text-xs font-bold text-emerald-900">
                মোট প্রদেয় ({selectedSubjects.length} টি বিষয়)
              </span>
              <span className="text-base font-black text-[#095738] font-mono">
                ৳{totalAmount}
              </span>
            </div>

            {/* Student Info */}
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">শিক্ষার্থীর নাম *</label>
                <input
                  type="text"
                  required
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  placeholder="পূর্ণ নাম"
                  className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 focus:outline-none focus:border-[#095738]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">রোল নম্বর *</label>
                <input
                  type="text"
                  required
                  value={rollNo}
                  onChange={(e) => setRollNo(e.target.value)}
                  placeholder="রোল"
                  className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 focus:outline-none focus:border-[#095738] font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">মাদরাসার নাম *</label>
                <input
                  type="text"
                  required
                  value={madrasaName}
                  onChange={(e) => setMadrasaName(e.target.value)}
                  placeholder="মাদরাসা"
                  className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 focus:outline-none focus:border-[#095738]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">মোবাইল *</label>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={11}
                  pattern="01[0-9]{9}"
                  lang="en"
                  dir="ltr"
                  required
                  value={phone}
                  onChange={(e) => setPhone(sanitizeBdMobileInput(e.target.value))}
                  placeholder="01XXXXXXXXX"
                  className={`w-full px-3 py-2 text-xs font-semibold rounded-xl border font-mono focus:outline-none ${
                    phone && !isValidBdMobile(phone)
                      ? "border-red-400 bg-red-50/40"
                      : "border-slate-200 focus:border-[#095738]"
                  }`}
                />
              </div>
            </div>

            {/* Payment */}
            <div className="space-y-2 pt-1 border-t border-slate-100">
              <div className="flex items-center gap-1.5 flex-wrap">
                {PAYMENT_METHODS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPaymentMethod(m)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                      paymentMethod === m
                        ? "bg-slate-900 text-white border-slate-900"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              {paymentMethod !== "অফিস নগদ" && (
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={11}
                    pattern="01[0-9]{9}"
                    lang="en"
                    dir="ltr"
                    value={senderNumber}
                    onChange={(e) => setSenderNumber(sanitizeBdMobileInput(e.target.value))}
                    placeholder="প্রেরক নম্বর (01...)"
                    className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 focus:outline-none focus:border-[#095738] font-mono"
                  />
                  <input
                    type="text"
                    value={trxId}
                    onChange={(e) => setTrxId(e.target.value)}
                    placeholder="TrxID *"
                    className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 focus:outline-none focus:border-[#095738] font-mono"
                  />
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting || selectedSubjects.length === 0}
              className="w-full py-2.5 bg-[#095738] hover:bg-[#07472e] text-white font-bold rounded-xl text-sm flex items-center justify-center gap-2 transition disabled:opacity-50 cursor-pointer shadow-sm"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>আবেদন জমা দিন {totalAmount > 0 ? `(৳${totalAmount})` : ""}</span>
            </button>
          </form>
        )}
      </div>
    </div>,
    document.body
  );
}
