/**
 * Single source of truth for classifying Products & Orders between:
 *  - Question Paper Orders ("প্রশ্নপত্র অর্ডার")
 *  - Book & Stationery Orders ("বই ও স্টেশনারি অর্ডার")
 */

/**
 * Normalizes Bengali Unicode variations (e.g. composed য় vs decomposed য+়)
 * so keyword matching is consistent across all devices and keyboards.
 */
export function normalizeBengaliText(str: string | null | undefined): string {
  return String(str || "")
    .normalize("NFC")
    .replace(/\u09AF\u09BC/g, "\u09DF") // য + ় -> য়
    .replace(/\u09A1\u09BC/g, "\u09DC") // ড + ় -> ড়
    .replace(/\u09A2\u09BC/g, "\u09DD") // ঢ + ় -> ঢ়
    .trim()
    .toLowerCase();
}

const BOOK_EXPLICIT_CATEGORIES = [
  "বই",
  "বই সেট",
  "বই ও সিলেবাস সেট",
  "সিলেবাস",
  "গাইড",
  "খাতা",
  "স্টেশনারি",
  "স্টেশনারী",
  "book",
  "stationery",
  "stationary",
];

/**
 * Determines whether a StoreProduct (or line item) is a Question Paper product.
 * NEVER matches bare "সেট" because Book Sets ("বই সেট", "বই ও সিলেবাস সেট") are books!
 */
export function isQuestionProduct(p: { name?: string | null; category?: string | null } | any): boolean {
  if (!p) return false;
  const cat = normalizeBengaliText(p.category);
  const name = normalizeBengaliText(p.name);

  // 1. Explicit question indicators in category or name
  if (
    cat.includes("প্রশ্ন") ||
    cat.includes("question") ||
    name.includes("প্রশ্ন") ||
    name.includes("question")
  ) {
    return true;
  }

  // 2. If explicitly categorized as a book/stationery product, it is NOT a question product
  if (cat && BOOK_EXPLICIT_CATEGORIES.some((bCat) => cat === bCat || cat.includes(bCat))) {
    return false;
  }

  // 3. Exam-specific product naming patterns (normalized for both য় and য+়)
  return (
    name.includes("সাময়িক পরীক্ষা") ||
    name.includes("বার্ষিক পরীক্ষা") ||
    name.includes("মডেল টেস্ট") ||
    name.includes("পরীক্ষা –") ||
    name.includes("পরীক্ষা -")
  );
}

/**
 * Determines whether a StoreSale / Order is a Question Paper Order.
 * Strict priority:
 *  1. Explicit orderType field
 *  2. Explicit system tag in notes ([প্রশ্নের অর্ডার] vs [বইয়ের অর্ডার])
 *  3. Order items checked via isQuestionProduct (no bare "সেট" matching!)
 *  4. Legacy notes fallback (only explicit question terms, never bare "সেট]")
 */
export function isQuestionOrder(sale: any): boolean {
  if (!sale) return false;

  // 1. Explicit orderType takes highest priority
  const orderType = String(sale.orderType || "").trim().toUpperCase();
  if (orderType === "QUESTION" || orderType === "EXAM_QUESTION") return true;
  if (orderType === "BOOK" || orderType === "STATIONARY" || orderType === "STORE") return false;

  // 2. Explicit system tags in notes
  const rawNotes = normalizeBengaliText(sale.notes);
  if (rawNotes.includes("[প্রশ্নের অর্ডার]")) return true;
  if (rawNotes.includes("[বইয়ের অর্ডার]")) return false;

  // 3. Check actual order items
  if (Array.isArray(sale.items) && sale.items.length > 0) {
    const hasQuestionItem = sale.items.some((item: any) =>
      isQuestionProduct({
        name: item.product?.name || item.name,
        category: item.product?.category || item.category,
      })
    );
    if (hasQuestionItem) return true;

    // If all items are explicitly known non-question items (e.g., books / book sets), return false
    const hasAnyKnownItem = sale.items.some((item: any) =>
      Boolean(item.product?.name || item.name || item.product?.category || item.category)
    );
    if (hasAnyKnownItem) {
      // Only treat as question if legacy notes explicitly say প্রশ্নপত্র / প্রশ্ন অর্ডার
      return (
        rawNotes.includes("প্রশ্নপত্র") ||
        rawNotes.includes("প্রশ্ন অর্ডার")
      );
    }
  }

  // 4. Legacy notes fallback (when items aren't loaded)
  if (
    rawNotes.includes("প্রশ্নপত্র") ||
    rawNotes.includes("প্রশ্ন অর্ডার") ||
    rawNotes.includes("প্রশ্নপত্র সেট")
  ) {
    return true;
  }

  return false;
}
