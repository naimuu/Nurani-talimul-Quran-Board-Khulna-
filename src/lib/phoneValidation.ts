/**
 * Strict Bangladeshi mobile number sanitizer & validator.
 * - Allows ONLY English ASCII digits (0-9) — blocks Bengali/Unicode digits & other characters.
 * - Must start with "01" and be exactly 11 digits long (e.g., 01712345678).
 */

export const BD_MOBILE_REGEX = /^01[0-9]{9}$/;

export const BD_MOBILE_ERROR_MSG =
  "মোবাইল নম্বর অবশ্যই ইংরেজিতে 01 দিয়ে শুরু করে ১১ ডিজিটের হতে হবে (যেমন: 01712345678)";

export const BD_MOBILE_HINT =
  "ইংরেজিতে 01 দিয়ে শুরু ১১ ডিজিট (যেমন: 01712345678)";

/**
 * Removes everything except ASCII English digits (0-9) and caps at 11 digits.
 * Prevents Bengali digits (০-৯) and any other Unicode/non-numeric characters from being entered.
 */
export function sanitizeBdMobileInput(raw: string): string {
  return String(raw || "").replace(/[^0-9]/g, "").slice(0, 11);
}

/**
 * Checks whether the input contains Bengali or non-English characters.
 */
export function hasNonEnglishMobileChars(raw: string): boolean {
  return /[^0-9]/.test(String(raw || ""));
}

/**
 * Returns true if the phone string is strictly English 01 + 9 digits (11 digits total).
 */
export function isValidBdMobile(phone: string): boolean {
  return BD_MOBILE_REGEX.test(String(phone || "").trim());
}

/**
 * Returns a specific Bengali validation error message, or null if valid.
 */
export function getBdMobileValidationError(phone: string): string | null {
  const val = String(phone || "").trim();
  if (!val) {
    return "মোবাইল নম্বর প্রদান করা আবশ্যক।";
  }
  if (/[^0-9]/.test(val)) {
    return "মোবাইল নম্বরে শুধুমাত্র ইংরেজি সংখ্যা (0-9) টাইপ করুন, বাংলা বা অন্য ফন্ট গ্রহণযোগ্য নয়।";
  }
  if (!val.startsWith("01")) {
    return "মোবাইল নম্বর অবশ্যই ইংরেজিতে 01 দিয়ে শুরু হতে হবে।";
  }
  if (val.length !== 11) {
    return "মোবাইল নম্বর অবশ্যই ১১ ডিজিটের হতে হবে (যেমন: 01712345678)।";
  }
  return null;
}
