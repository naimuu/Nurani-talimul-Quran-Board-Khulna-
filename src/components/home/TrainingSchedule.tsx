"use client";

import { useState, useEffect } from "react";
import {
  MapPin,
  Calendar,
  Phone,
  GraduationCap,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
} from "lucide-react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import AdmissionModal from "@/components/training/AdmissionModal";

export interface BatchData {
  id?: string;
  _id?: string;
  medium: "bangla" | "arabic";
  title: string;
  subtitle: string;
  badge?: string;
  durationDays: string;
  durationText?: string;
  price: string;
  location: string;
  date: string;
  batch: string;
  phone: string;
  link?: string;
  regLink?: string;
  coverImage?: string;
  isActive?: boolean;
}

const fallbackBanglaBatches: BatchData[] = [
  {
    id: "default-bangla-1",
    medium: "bangla",
    title: "মুয়াল্লিম প্রশিক্ষণ (বাংলা)",
    subtitle: "৩০ দিন ব্যাপী বিশেষ শিক্ষক প্রশিক্ষণ কোর্স",
    badge: "বাংলা",
    durationDays: "৩০",
    durationText: "দিন",
    price: "৳ ৫,৫০০",
    location: "খুলনা বিভাগীয় কার্যালয় ও জেলা কেন্দ্র",
    date: "চলমান / নতুন সেশন",
    batch: "ব্যাচ নং: ১২৪ (বাংলা)",
    phone: "01966-935832, 01988-977209",
    link: "/training/moallem-bangla",
    regLink: "/register",
    isActive: true,
  },
];

const fallbackArabicBatches: BatchData[] = [
  {
    id: "default-arabic-1",
    medium: "arabic",
    title: "মুয়াল্লিম প্রশিক্ষণ (আরবী)",
    subtitle: "৫০ দিন ব্যাপী উচ্চতর আরবী শিক্ষক প্রশিক্ষণ",
    badge: "আরবি",
    durationDays: "৫০",
    durationText: "দিন",
    price: "৳ ৭,৫০০",
    location: "খুলনা কেন্দ্রীয় কেন্দ্র ও সারাদেশের শাখাসমূহ",
    date: "চলমান / কেন্দ্রীয় ব্যাচ",
    batch: "ব্যাচ নং: ৮৫৪ (আরবী)",
    phone: "01966-935832, 01939-895290",
    link: "/training/moallem-arabic",
    regLink: "/register",
    isActive: true,
  },
];

function CleanTrainingCard({
  batches,
  medium,
  autoSlideInterval = 6000,
  onApply,
}: {
  batches: BatchData[];
  medium: "bangla" | "arabic";
  autoSlideInterval?: number;
  onApply?: (batchId: string, medium: string) => void;
}) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [direction, setDirection] = useState<"next" | "prev">("next");
  const [isPaused, setIsPaused] = useState(false);

  const isBangla = medium === "bangla";
  const validBatches =
    batches.length > 0
      ? batches
      : isBangla
        ? fallbackBanglaBatches
        : fallbackArabicBatches;

  useEffect(() => {
    if (validBatches.length <= 1 || isPaused) return;
    const timer = setInterval(() => {
      setDirection("next");
      setCurrentIndex((prev) => (prev + 1) % validBatches.length);
    }, autoSlideInterval);
    return () => clearInterval(timer);
  }, [validBatches.length, isPaused, autoSlideInterval]);

  const handleNext = () => {
    setDirection("next");
    setCurrentIndex((prev) => (prev + 1) % validBatches.length);
  };

  const handlePrev = () => {
    setDirection("prev");
    setCurrentIndex((prev) => (prev - 1 + validBatches.length) % validBatches.length);
  };

  const activeBatch = validBatches[currentIndex] || validBatches[0];

  const accent = isBangla
    ? {
        badge: "bg-emerald-50 text-emerald-800 border-emerald-200",
        duration: "bg-emerald-50 text-emerald-800 border-emerald-200/80",
        price: "text-[#095738]",
        btnPrimary: "bg-[#095738] hover:bg-[#07472e] text-white",
        dotActive: "bg-[#095738] w-4",
      }
    : {
        badge: "bg-amber-50 text-amber-800 border-amber-200",
        duration: "bg-amber-50 text-amber-800 border-amber-200/80",
        price: "text-slate-900",
        btnPrimary: "bg-slate-900 hover:bg-slate-800 text-white",
        dotActive: "bg-amber-600 w-4",
      };

  const detailHref =
    activeBatch.link || (isBangla ? "/training/moallem-bangla" : "/training/moallem-arabic");

  return (
    <div
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className="bg-white rounded-2xl border border-slate-200/90 hover:border-slate-300 p-4 flex flex-col justify-between gap-3.5 transition-all duration-200 shadow-2xs hover:shadow-md min-w-0"
    >
      {/* Top Row: Medium Pill + Clean Inline Stepper + Fee */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${accent.badge}`}>
            {activeBatch.badge &&
            activeBatch.badge !== "বাংলা মাধ্যম" &&
            activeBatch.badge !== "আরবি মাধ্যম"
              ? activeBatch.badge
              : isBangla
                ? "বাংলা"
                : "আরবি"}
          </span>

          <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border inline-flex items-center gap-1 ${accent.duration}`}>
            <Clock className="w-3 h-3" />
            {activeBatch.durationDays} দিন
          </span>

          {validBatches.length > 1 && (
            <div className="inline-flex items-center gap-0.5 ml-0.5 bg-slate-100 rounded-full p-0.5 border border-slate-200/70">
              <button
                type="button"
                onClick={handlePrev}
                className="w-5 h-5 rounded-full hover:bg-white flex items-center justify-center text-slate-600 cursor-pointer"
                title="পূর্ববর্তী ব্যাচ"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="text-[10px] font-bold text-slate-600 px-1 font-mono">
                {currentIndex + 1}/{validBatches.length}
              </span>
              <button
                type="button"
                onClick={handleNext}
                className="w-5 h-5 rounded-full hover:bg-white flex items-center justify-center text-slate-600 cursor-pointer"
                title="পরবর্তী ব্যাচ"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        <span className={`text-sm font-black font-mono shrink-0 ${accent.price}`}>
          {activeBatch.price}
        </span>
      </div>

      {/* Animated Course Content */}
      <div className="flex-1 overflow-hidden">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeBatch.id || activeBatch._id || currentIndex}
            initial={{ opacity: 0, x: direction === "next" ? 16 : -16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: direction === "next" ? -16 : 16 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            className="space-y-3"
          >
            {/* Title */}
            <Link href={detailHref} className="block group">
              <h4 className="font-bold text-base text-slate-900 group-hover:text-[#095738] transition-colors leading-snug line-clamp-1">
                {activeBatch.title}
              </h4>
              <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                {activeBatch.subtitle}
              </p>
            </Link>

            {/* Clean Info Block */}
            <div className="bg-slate-50/80 rounded-xl p-3 border border-slate-100 space-y-2 text-xs text-slate-600">
              <div className="flex items-center gap-2 min-w-0">
                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="font-medium text-slate-700 truncate">{activeBatch.location}</span>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/60">
                <span className="flex items-center gap-1.5 truncate">
                  <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="truncate">{activeBatch.date}</span>
                </span>
                <span className="text-[11px] font-bold text-slate-700 bg-white px-2 py-0.5 rounded-md border border-slate-200/80 shrink-0">
                  {activeBatch.batch}
                </span>
              </div>

              <div className="flex items-center gap-1.5 pt-2 border-t border-slate-200/60 flex-wrap">
                <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                {activeBatch.phone.split(",").map((ph, idx) => {
                  const cleanPhone = ph.trim().replace(/[^0-9+]/g, "");
                  return (
                    <a
                      key={idx}
                      href={`tel:${cleanPhone}`}
                      className="px-2 py-0.5 rounded-md bg-white hover:bg-emerald-50 text-slate-700 hover:text-[#095738] border border-slate-200/80 text-[11px] font-mono font-semibold transition-colors"
                    >
                      {ph.trim()}
                    </a>
                  );
                })}
              </div>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Dots (if multiple batches) */}
      {validBatches.length > 1 && (
        <div className="flex items-center justify-center gap-1.5">
          {validBatches.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                setDirection(idx > currentIndex ? "next" : "prev");
                setCurrentIndex(idx);
              }}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                idx === currentIndex ? accent.dotActive : "bg-slate-200 hover:bg-slate-300 w-1.5"
              }`}
            />
          ))}
        </div>
      )}

      {/* Actions */}
      <div className="flex items-center gap-2 pt-1">
        <button
          type="button"
          onClick={() => onApply?.(activeBatch._id || activeBatch.id || "", activeBatch.medium || medium)}
          className={`flex-1 py-2 px-3 rounded-xl text-xs sm:text-sm font-bold transition active:scale-[0.98] cursor-pointer ${accent.btnPrimary}`}
        >
          আবেদন করুন
        </button>
        <Link
          href={detailHref}
          className="py-2 px-3.5 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs sm:text-sm font-bold transition active:scale-[0.98]"
        >
          বিস্তারিত
        </Link>
      </div>
    </div>
  );
}

export default function TrainingSchedule() {
  const [banglaBatches, setBanglaBatches] = useState<BatchData[]>(fallbackBanglaBatches);
  const [arabicBatches, setArabicBatches] = useState<BatchData[]>(fallbackArabicBatches);
  const [admissionModal, setAdmissionModal] = useState<{
    isOpen: boolean;
    batchId?: string;
    medium?: string;
  }>({ isOpen: false });

  const handleOpenAdmission = (batchId: string, med: string) => {
    setAdmissionModal({ isOpen: true, batchId, medium: med });
  };

  useEffect(() => {
    async function loadBatches() {
      try {
        const res = await fetch("/api/training/batches");
        if (res.ok) {
          const data = await res.json();
          if (data.batches && Array.isArray(data.batches) && data.batches.length > 0) {
            const bangla = data.batches.filter((b: BatchData) => b.medium === "bangla");
            const arabic = data.batches.filter((b: BatchData) => b.medium === "arabic");
            if (bangla.length > 0) setBanglaBatches(bangla);
            if (arabic.length > 0) setArabicBatches(arabic);
          }
        }
      } catch (e) {
        console.error("Could not fetch dynamic training batches:", e);
      }
    }
    loadBatches();
  }, []);

  return (
    <div className="space-y-3 w-full">
      {/* Clean Minimal Section Header */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-emerald-50 text-[#095738] border border-emerald-200/70 flex items-center justify-center shrink-0">
            <GraduationCap className="w-4 h-4" />
          </div>
          <h3 className="font-bold text-sm sm:text-base text-slate-900 truncate">
            মুয়াল্লিম প্রশিক্ষণ
          </h3>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Link
            href="/training/permanent-center-list"
            className="text-xs font-semibold text-slate-600 hover:text-[#095738] px-2.5 py-1 rounded-lg bg-white border border-slate-200 transition-colors"
          >
            কেন্দ্র তালিকা
          </Link>
          <Link
            href="/training/rules"
            className="text-xs font-bold text-[#095738] hover:underline inline-flex items-center gap-1"
          >
            <span>নিয়মাবলী</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* Clean 2-Column Course Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <CleanTrainingCard
          batches={banglaBatches}
          medium="bangla"
          autoSlideInterval={6000}
          onApply={handleOpenAdmission}
        />
        <CleanTrainingCard
          batches={arabicBatches}
          medium="arabic"
          autoSlideInterval={7000}
          onApply={handleOpenAdmission}
        />
      </div>

      {admissionModal.isOpen && (
        <AdmissionModal
          isOpen={admissionModal.isOpen}
          onClose={() => setAdmissionModal((prev) => ({ ...prev, isOpen: false }))}
          batchId={admissionModal.batchId}
          medium={admissionModal.medium}
        />
      )}
    </div>
  );
}
