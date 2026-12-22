import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { cookies } from "next/headers";
import * as jose from "jose";
import { getBdMobileValidationError } from "@/lib/phoneValidation";
import { REEVALUATION_SUBJECTS, ReevaluationMarksMap } from "@/lib/reevaluationSubjects";

export const dynamic = "force-dynamic";

const REQUESTS_SLUG = "reevaluation-requests-v1";
const CONFIG_SLUG = "reevaluation-config-v1";

const JWT_SECRET = new TextEncoder().encode(
  process.env.JWT_SECRET || "nurani_board_khulna_secret_key_2024"
);

export type ReevaluationStatus = "PENDING" | "ACCEPTED" | "COMPLETED";

export interface ReevaluationClassConfig {
  id: string;
  name: string;
  subjects: string[];
}

export interface ReevaluationConfig {
  feePerSubject: number;
  classes: ReevaluationClassConfig[];
}

export interface ReevaluationRequestItem {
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
  updatedAt: string;
}

const DEFAULT_REEVALUATION_CONFIG: ReevaluationConfig = {
  feePerSubject: 100,
  classes: [
    {
      id: "class-3",
      name: "তৃতীয় শ্রেণি",
      subjects: [...REEVALUATION_SUBJECTS],
    },
  ],
};

async function getAuthPayload(): Promise<any | null> {
  try {
    const token = cookies().get("auth_token")?.value;
    if (!token) return null;
    const { payload } = await jose.jwtVerify(token, JWT_SECRET);
    return payload;
  } catch {
    return null;
  }
}

async function isAdminAuthenticated(): Promise<boolean> {
  const payload = await getAuthPayload();
  if (!payload) return false;
  const role = String(payload.role || "").toUpperCase();
  return role === "ADMIN" || role === "SUPER_ADMIN";
}

async function getConfig(): Promise<ReevaluationConfig> {
  try {
    const record = await prisma.pageContent.findUnique({ where: { slug: CONFIG_SLUG } });
    if (!record) return DEFAULT_REEVALUATION_CONFIG;
    const parsed = JSON.parse(record.content);
    if (parsed && Array.isArray(parsed.classes) && parsed.classes.length > 0) {
      return {
        feePerSubject: Number(parsed.feePerSubject) > 0 ? Number(parsed.feePerSubject) : 100,
        classes: parsed.classes,
      };
    }
    return DEFAULT_REEVALUATION_CONFIG;
  } catch {
    return DEFAULT_REEVALUATION_CONFIG;
  }
}

async function saveConfig(config: ReevaluationConfig): Promise<void> {
  await prisma.pageContent.upsert({
    where: { slug: CONFIG_SLUG },
    update: { content: JSON.stringify(config) },
    create: { slug: CONFIG_SLUG, content: JSON.stringify(config) },
  });
}

async function getRequests(): Promise<ReevaluationRequestItem[]> {
  try {
    const record = await prisma.pageContent.findUnique({ where: { slug: REQUESTS_SLUG } });
    if (!record) return [];
    const parsed = JSON.parse(record.content);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function saveRequests(items: ReevaluationRequestItem[]): Promise<void> {
  await prisma.pageContent.upsert({
    where: { slug: REQUESTS_SLUG },
    update: { content: JSON.stringify(items) },
    create: { slug: REQUESTS_SLUG, content: JSON.stringify(items) },
  });
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const mode = searchParams.get("mode");
    const config = await getConfig();

    if (mode === "config") {
      return NextResponse.json({ config });
    }

    if (mode === "madrasa") {
      const payload = await getAuthPayload();
      if (!payload) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      const requests = await getRequests();
      // Madrasa authorities only see the sheet after Admin completes it
      const completed = requests.filter((r) => r.status === "COMPLETED");
      return NextResponse.json({ requests: completed, config });
    }

    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const requests = await getRequests();
    const summary = {
      total: requests.length,
      pending: requests.filter((r) => r.status === "PENDING").length,
      accepted: requests.filter((r) => r.status === "ACCEPTED").length,
      completed: requests.filter((r) => r.status === "COMPLETED").length,
      totalAmount: requests.reduce((sum, r) => sum + (Number(r.totalAmount) || 0), 0),
    };

    return NextResponse.json({ requests, config, summary });
  } catch (error: any) {
    console.error("Reevaluation GET error:", error);
    return NextResponse.json({ error: "সার্ভার ত্রুটি" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      studentName,
      rollNo,
      madrasaName,
      phone,
      className,
      subjects,
      paymentMethod = "বিকাশ",
      senderNumber,
      trxId,
    } = body;

    if (!studentName?.trim()) {
      return NextResponse.json({ error: "শিক্ষার্থীর নাম দিন" }, { status: 400 });
    }
    if (!rollNo?.trim()) {
      return NextResponse.json({ error: "রোল নম্বর দিন" }, { status: 400 });
    }
    if (!madrasaName?.trim()) {
      return NextResponse.json({ error: "মাদরাসার নাম দিন" }, { status: 400 });
    }

    const phoneErr = getBdMobileValidationError(String(phone || ""));
    if (phoneErr) {
      return NextResponse.json({ error: phoneErr }, { status: 400 });
    }

    if (!className?.trim()) {
      return NextResponse.json({ error: "শ্রেণি নির্বাচন করুন" }, { status: 400 });
    }

    const selectedSubjects = Array.isArray(subjects)
      ? subjects.map((s: any) => String(s).trim()).filter(Boolean)
      : [];
    if (selectedSubjects.length === 0) {
      return NextResponse.json({ error: "অন্তত ১টি বিষয় নির্বাচন করুন" }, { status: 400 });
    }

    const cleanMethod = String(paymentMethod || "বিকাশ").trim();
    if (cleanMethod !== "অফিস নগদ") {
      if (senderNumber) {
        const sErr = getBdMobileValidationError(String(senderNumber));
        if (sErr) {
          return NextResponse.json({ error: `প্রেরক নম্বর: ${sErr}` }, { status: 400 });
        }
      }
      if (!trxId?.trim()) {
        return NextResponse.json({ error: "TrxID প্রদান করুন" }, { status: 400 });
      }
    }

    const config = await getConfig();
    const feePerSubject = config.feePerSubject;
    const totalAmount = selectedSubjects.length * feePerSubject;

    const existing = await getRequests();
    const year = new Date().getFullYear();
    const seq = String(existing.length + 1).padStart(4, "0");
    const now = new Date().toISOString();

    const newItem: ReevaluationRequestItem = {
      id: `rev_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      trackingId: `REV-${year}-${seq}`,
      studentName: studentName.trim(),
      rollNo: rollNo.trim(),
      madrasaName: madrasaName.trim(),
      phone: String(phone).trim(),
      className: className.trim(),
      subjects: selectedSubjects,
      feePerSubject,
      totalAmount,
      paymentMethod: cleanMethod,
      senderNumber: senderNumber ? String(senderNumber).trim() : undefined,
      trxId: trxId ? String(trxId).trim() : undefined,
      status: "PENDING",
      createdAt: now,
      updatedAt: now,
    };

    existing.unshift(newItem);
    await saveRequests(existing);

    return NextResponse.json({ success: true, item: newItem }, { status: 201 });
  } catch (error: any) {
    console.error("Reevaluation POST error:", error);
    return NextResponse.json({ error: "আবেদন সংরক্ষণ করা যায়নি" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();

    if (body.action === "update_config") {
      const feePerSubject = Number(body.feePerSubject);
      const classes = Array.isArray(body.classes) ? body.classes : [];
      if (!feePerSubject || feePerSubject <= 0 || classes.length === 0) {
        return NextResponse.json({ error: "সঠিক ফি এবং শ্রেণি/বিষয় দিন" }, { status: 400 });
      }
      const nextConfig: ReevaluationConfig = {
        feePerSubject,
        classes: classes.map((c: any, idx: number) => ({
          id: c.id || `class-${idx + 1}`,
          name: String(c.name || "").trim(),
          subjects: Array.isArray(c.subjects)
            ? c.subjects.map((s: any) => String(s).trim()).filter(Boolean)
            : [],
        })),
      };
      await saveConfig(nextConfig);
      return NextResponse.json({ success: true, config: nextConfig });
    }

    if (body.action === "bulk_update_marks") {
      const updates: Array<{ id: string; marks: ReevaluationMarksMap; markCompleted?: boolean }> =
        Array.isArray(body.updates) ? body.updates : [];
      if (updates.length === 0) {
        return NextResponse.json({ error: "কোনো তথ্য পাওয়া যায়নি" }, { status: 400 });
      }
      const items = await getRequests();
      const now = new Date().toISOString();
      const updateMap = new Map(updates.map((u) => [u.id, u]));
      const nextItems = items.map((item) => {
        const upd = updateMap.get(item.id);
        if (!upd) return item;
        return {
          ...item,
          marks: upd.marks || {},
          status: upd.markCompleted ? ("COMPLETED" as ReevaluationStatus) : item.status,
          updatedAt: now,
        };
      });
      await saveRequests(nextItems);
      return NextResponse.json({ success: true, requests: nextItems });
    }

    if (body.action === "update_marks") {
      const { id, marks, markCompleted } = body;
      if (!id) {
        return NextResponse.json({ error: "ID প্রয়োজন" }, { status: 400 });
      }
      const items = await getRequests();
      const idx = items.findIndex((i) => i.id === id);
      if (idx === -1) {
        return NextResponse.json({ error: "আবেদন পাওয়া যায়নি" }, { status: 404 });
      }
      items[idx] = {
        ...items[idx],
        marks: marks || {},
        status: markCompleted ? "COMPLETED" : items[idx].status,
        updatedAt: new Date().toISOString(),
      };
      await saveRequests(items);
      return NextResponse.json({ success: true, item: items[idx] });
    }

    const { id, status } = body;
    if (!id || !["PENDING", "ACCEPTED", "COMPLETED"].includes(status)) {
      return NextResponse.json({ error: "অবৈধ তথ্য" }, { status: 400 });
    }

    const items = await getRequests();
    const idx = items.findIndex((i) => i.id === id);
    if (idx === -1) {
      return NextResponse.json({ error: "আবেদন পাওয়া যায়নি" }, { status: 404 });
    }

    items[idx] = {
      ...items[idx],
      status,
      updatedAt: new Date().toISOString(),
    };
    await saveRequests(items);

    return NextResponse.json({ success: true, item: items[idx] });
  } catch (error: any) {
    console.error("Reevaluation PATCH error:", error);
    return NextResponse.json({ error: "আপডেট ব্যর্থ হয়েছে" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "ID প্রয়োজন" }, { status: 400 });
    }

    const items = await getRequests();
    const filtered = items.filter((i) => i.id !== id);
    await saveRequests(filtered);

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("Reevaluation DELETE error:", error);
    return NextResponse.json({ error: "মুছে ফেলা যায়নি" }, { status: 500 });
  }
}
