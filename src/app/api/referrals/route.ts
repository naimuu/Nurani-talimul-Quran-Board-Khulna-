import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCommissionSettings, parseReferralInfo } from "@/lib/commissions";
import { isQuestionOrder } from "@/lib/orderClassification";
import { cookies } from "next/headers";
import * as jose from "jose";
import connectDB from "@/lib/mongodb";
import User from "@/lib/models/User";
import Madrasa from "@/lib/models/Madrasa";

export const dynamic = "force-dynamic";

const JWT_SECRET = new TextEncoder().encode(
  process.env.JWT_SECRET || "nurani_board_khulna_secret_key_2024"
);

const PAYOUTS_LEDGER_SLUG = "referral-payouts-ledger-v1";

export interface PayoutRecord {
  id: string;
  jimmadarPhone: string;
  jimmadarName: string;
  amount: number;
  paymentMethod: string;
  trxId?: string;
  notes?: string;
  date: string;
  recordedBy?: string;
}

export interface ReferredOrder {
  invoiceId: string;
  date: string;
  customerName: string;
  customerPhone?: string | null;
  instituteId?: string | null;
  totalAmount: number;
  paidAmount: number;
  status: string;
  commission: number;
  commissionPercent: number;
  type: "book" | "question" | "general";
  notes?: string;
}

export interface JimmadarReferralProfile {
  id: string;
  name: string;
  phone: string;
  code?: string;
  category?: "zimadar" | "agent" | string;
  bookCommissionPercent: number;
  questionCommissionPercent: number;
  totalOrders: number;
  totalSales: number;
  totalEarned: number;
  totalPaid: number;
  currentBalance: number;
  referredOrders: ReferredOrder[];
  payouts: PayoutRecord[];
}

async function getPayoutsLedger(): Promise<PayoutRecord[]> {
  try {
    const record = await prisma.pageContent.findUnique({
      where: { slug: PAYOUTS_LEDGER_SLUG },
    });
    if (!record) return [];
    const parsed = JSON.parse(record.content);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error("Error reading payouts ledger:", err);
    return [];
  }
}

async function savePayoutsLedger(ledger: PayoutRecord[]): Promise<void> {
  await prisma.pageContent.upsert({
    where: { slug: PAYOUTS_LEDGER_SLUG },
    update: { content: JSON.stringify(ledger) },
    create: {
      slug: PAYOUTS_LEDGER_SLUG,
      content: JSON.stringify(ledger),
    },
  });
}

export async function GET(request: Request) {
  try {
    // 0. Authenticate User
    const token = cookies().get("auth_token")?.value;
    if (!token) {
      return NextResponse.json(
        { error: "অনুগ্রহ করে আপনার অ্যাকাউন্টে লগইন করুন।", requireLogin: true },
        { status: 401 }
      );
    }

    let payload: any;
    try {
      const verified = await jose.jwtVerify(token, JWT_SECRET);
      payload = verified.payload;
    } catch {
      return NextResponse.json(
        { error: "মেয়াদোত্তীর্ণ বা অবৈধ সেশন, পুনরায় লগইন করুন।", requireLogin: true },
        { status: 401 }
      );
    }

    const userRole = String(payload.role || "").toUpperCase();
    const isAdmin = userRole === "ADMIN" || userRole === "SUPER_ADMIN";

    let userPhones: string[] = [];
    if (!isAdmin) {
      try {
        await connectDB();
        if (payload.userId) {
          const dbUser = await User.findById(payload.userId);
          if (dbUser) {
            if (dbUser.phone) userPhones.push(dbUser.phone);
            if (dbUser.madrasaId) {
              const madrasa = await Madrasa.findById(dbUser.madrasaId);
              if (madrasa?.phone1) userPhones.push(madrasa.phone1);
              if (madrasa?.phone2) userPhones.push(madrasa.phone2);
            }
          }
        }
      } catch (e) {
        console.error("Error looking up user for referrals:", e);
      }
    }

    const { searchParams } = new URL(request.url);
    const filterPhone = searchParams.get("phone")?.trim();
    const filterCode = searchParams.get("code")?.trim();

    // 1. Load commission settings (for agents list)
    const settings = await getCommissionSettings();
    const customAgents = settings.customAgents || [];

    // 2. Load all payouts ledger
    const payouts = await getPayoutsLedger();

    // 3. Load all store sales with notes and customer info
    const sales = await (prisma as any).storeSale.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        invoiceId: true,
        createdAt: true,
        customerName: true,
        customerPhone: true,
        instituteId: true,
        totalAmount: true,
        paidAmount: true,
        discount: true,
        status: true,
        notes: true,
        items: {
          select: {
            product: {
              select: {
                name: true,
                category: true,
              },
            },
          },
        },
      },
    });

    // 4. Map and Aggregate per Jimmadar
    const agentMap = new Map<string, JimmadarReferralProfile>();

    // Seed map with known custom agents from settings
    for (const agent of customAgents) {
      const cleanPhone = (agent.phone || "").replace(/\D/g, "");
      const key = cleanPhone || agent.id || agent.code || agent.name;
      agentMap.set(key, {
        id: agent.id,
        name: agent.name,
        phone: agent.phone || "",
        code: agent.code || "",
        category: agent.category || (agent.code?.toUpperCase().startsWith("A") ? "agent" : "zimadar"),
        bookCommissionPercent: agent.bookCommissionPercent,
        questionCommissionPercent: agent.questionCommissionPercent ?? settings.questionCommissionPercent,
        totalOrders: 0,
        totalSales: 0,
        totalEarned: 0,
        totalPaid: 0,
        currentBalance: 0,
        referredOrders: [],
        payouts: [],
      });
    }

    // Process all sales to extract referred orders
    for (const sale of sales) {
      const parsed = parseReferralInfo(sale.notes);
      if (!parsed.isReferred) continue;

      const cleanPhone = parsed.phone.replace(/\D/g, "");
      let matchedKey = "";

      // Match with seeded custom agents
      for (const [key, profile] of Array.from(agentMap.entries())) {
        const profPhoneClean = profile.phone.replace(/\D/g, "");
        if (cleanPhone && profPhoneClean && (cleanPhone === profPhoneClean || cleanPhone.endsWith(profPhoneClean) || profPhoneClean.endsWith(cleanPhone))) {
          matchedKey = key;
          break;
        }
        if (parsed.code && profile.code && profile.code.toLowerCase() === parsed.code.toLowerCase()) {
          matchedKey = key;
          break;
        }
        if (parsed.name && profile.name && profile.name.trim() === parsed.name.trim()) {
          matchedKey = key;
          break;
        }
      }

      // If not in seeded map, create an entry for this Jimmadar
      if (!matchedKey) {
        matchedKey = cleanPhone || parsed.code || parsed.name || `jimmadar_${Date.now()}`;
        agentMap.set(matchedKey, {
          id: `agent_${matchedKey}`,
          name: parsed.name || "জিম্মাদার",
          phone: parsed.phone || "",
          code: parsed.code || "",
          category: parsed.code?.toUpperCase().startsWith("A") ? "agent" : "zimadar",
          bookCommissionPercent: settings.bookDefaultAgentCommissionPercent,
          questionCommissionPercent: settings.questionCommissionPercent,
          totalOrders: 0,
          totalSales: 0,
          totalEarned: 0,
          totalPaid: 0,
          currentBalance: 0,
          referredOrders: [],
          payouts: [],
        });
      }

      const profile = agentMap.get(matchedKey)!;
      if (!profile.phone && parsed.phone) profile.phone = parsed.phone;
      if (!profile.code && parsed.code) profile.code = parsed.code;

      const orderType: "book" | "question" | "general" = isQuestionOrder(sale)
        ? "question"
        : "book";

      const orderCommission = parsed.commission > 0
        ? parsed.commission
        : Math.round(Number(sale.totalAmount || 0) * ((parsed.percent || (orderType === "question" ? profile.questionCommissionPercent : profile.bookCommissionPercent)) / 100));

      const referredOrder: ReferredOrder = {
        invoiceId: sale.invoiceId,
        date: new Date(sale.createdAt).toISOString(),
        customerName: sale.customerName,
        customerPhone: sale.customerPhone,
        instituteId: sale.instituteId,
        totalAmount: Number(sale.totalAmount) || 0,
        paidAmount: Number(sale.paidAmount) || 0,
        status: sale.status || "Completed",
        commission: orderCommission,
        commissionPercent: parsed.percent || (orderType === "question" ? profile.questionCommissionPercent : profile.bookCommissionPercent),
        type: orderType,
        notes: sale.notes,
      };

      profile.referredOrders.push(referredOrder);
      profile.totalOrders += 1;
      profile.totalSales += Number(sale.totalAmount) || 0;
      profile.totalEarned += orderCommission;
    }

    // Attach Payouts to respective Jimmadars
    for (const payout of payouts) {
      const pClean = (payout.jimmadarPhone || "").replace(/\D/g, "");
      let found = false;
      for (const [, profile] of Array.from(agentMap.entries())) {
        const profPhoneClean = profile.phone.replace(/\D/g, "");
        if ((pClean && profPhoneClean && (pClean === profPhoneClean || profPhoneClean.endsWith(pClean) || pClean.endsWith(profPhoneClean))) ||
          (profile.name && payout.jimmadarName && profile.name.trim() === payout.jimmadarName.trim())) {
          profile.payouts.push(payout);
          profile.totalPaid += Number(payout.amount) || 0;
          found = true;
          break;
        }
      }

      // If payout exists for a jimmadar not yet in map, create entry
      if (!found && pClean) {
        agentMap.set(pClean, {
          id: `payout_agent_${pClean}`,
          name: payout.jimmadarName || "জিম্মাদার",
          phone: payout.jimmadarPhone || "",
          bookCommissionPercent: settings.bookDefaultAgentCommissionPercent,
          questionCommissionPercent: settings.questionCommissionPercent,
          totalOrders: 0,
          totalSales: 0,
          totalEarned: 0,
          totalPaid: Number(payout.amount) || 0,
          currentBalance: -Number(payout.amount) || 0,
          referredOrders: [],
          payouts: [payout],
        });
      }
    }

    // Compute balances for all
    const allProfiles = Array.from(agentMap.values()).map((p) => {
      p.currentBalance = Math.round((p.totalEarned - p.totalPaid) * 100) / 100;
      // Sort orders descending by date
      p.referredOrders.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      // Sort payouts descending by date
      p.payouts.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      return p;
    });

    // If user is NOT ADMIN, strictly restrict to their own matching profile
    if (!isAdmin) {
      const cleanPhones = userPhones.map((p) => p.replace(/\D/g, "")).filter(Boolean);
      const matched = allProfiles.find((p) => {
        const profPhoneClean = p.phone.replace(/\D/g, "");
        if (profPhoneClean && cleanPhones.some((cp) => profPhoneClean === cp || profPhoneClean.endsWith(cp) || cp.endsWith(profPhoneClean))) {
          return true;
        }
        return false;
      });

      if (!matched) {
        return NextResponse.json({
          found: false,
          isAdmin: false,
          message: "আপনার অ্যাকাউন্টের মোবাইল নম্বরের সাথে কোনো জিম্মাদার বা রেফারেল অ্যাকাউন্ট মেলেনি।",
          profile: null,
        });
      }

      return NextResponse.json({
        found: true,
        isAdmin: false,
        profile: matched,
      });
    }

    // ADMIN: If query by single phone or code
    if (filterPhone || filterCode) {
      const cleanTargetPhone = (filterPhone || "").replace(/\D/g, "");
      const cleanTargetCode = (filterCode || "").toLowerCase();
      const matched = allProfiles.find((p) => {
        const profPhoneClean = p.phone.replace(/\D/g, "");
        if (cleanTargetPhone && profPhoneClean && (profPhoneClean === cleanTargetPhone || profPhoneClean.endsWith(cleanTargetPhone) || cleanTargetPhone.endsWith(profPhoneClean))) {
          return true;
        }
        if (cleanTargetCode && p.code && p.code.toLowerCase() === cleanTargetCode) {
          return true;
        }
        return false;
      });

      if (!matched) {
        return NextResponse.json({
          found: false,
          isAdmin: true,
          message: "এই নম্বরে কোনো রেফারেল অ্যাকাউন্ট পাওয়া যায়নি।",
        });
      }

      return NextResponse.json({
        found: true,
        isAdmin: true,
        profile: matched,
      });
    }

    // ADMIN: Global summary across all agents
    const globalSummary = {
      totalAgents: allProfiles.length,
      activeAgentsWithOrders: allProfiles.filter((p) => p.totalOrders > 0).length,
      totalReferredOrders: allProfiles.reduce((sum, p) => sum + p.totalOrders, 0),
      totalReferredSales: allProfiles.reduce((sum, p) => sum + p.totalSales, 0),
      totalCommissionEarned: allProfiles.reduce((sum, p) => sum + p.totalEarned, 0),
      totalCommissionPaid: allProfiles.reduce((sum, p) => sum + p.totalPaid, 0),
      totalBalanceDue: allProfiles.reduce((sum, p) => sum + p.currentBalance, 0),
    };

    return NextResponse.json({
      summary: globalSummary,
      isAdmin: true,
      agents: allProfiles,
      recentPayouts: payouts.slice(0, 20),
    });
  } catch (error: any) {
    console.error("Error in referrals API GET:", error);
    return NextResponse.json({ error: error.message || "Internal server error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    // Authenticate Admin only for payouts management
    const token = cookies().get("auth_token")?.value;
    if (!token) {
      return NextResponse.json({ error: "অননুমোদিত অ্যাক্সেস। অনুগ্রহ করে লগইন করুন।" }, { status: 401 });
    }
    let payload: any;
    try {
      const verified = await jose.jwtVerify(token, JWT_SECRET);
      payload = verified.payload;
    } catch {
      return NextResponse.json({ error: "অবৈধ সেশন।" }, { status: 401 });
    }
    const userRole = String(payload.role || "").toUpperCase();
    if (userRole !== "ADMIN" && userRole !== "SUPER_ADMIN") {
      return NextResponse.json({ error: "শুধুমাত্র অ্যাডমিন পে-আউট ব্যবস্থাপনা করতে পারবেন।" }, { status: 403 });
    }

    const body = await request.json();
    const { action = "payout", jimmadarPhone, jimmadarName, amount, paymentMethod = "bKash", trxId, notes, recordedBy } = body;

    if (action === "payout") {
      if (!jimmadarPhone || !amount || Number(amount) <= 0) {
        return NextResponse.json(
          { error: "জিম্মাদারের ফোন নম্বর এবং সঠিক টাকার পরিমাণ প্রদান করুন।" },
          { status: 400 }
        );
      }

      const ledger = await getPayoutsLedger();

      const newRecord: PayoutRecord = {
        id: `pay_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
        jimmadarPhone: String(jimmadarPhone).trim(),
        jimmadarName: jimmadarName ? String(jimmadarName).trim() : "জিম্মাদার",
        amount: Math.round(Number(amount) * 100) / 100,
        paymentMethod: paymentMethod || "Cash",
        trxId: trxId ? String(trxId).trim() : undefined,
        notes: notes ? String(notes).trim() : undefined,
        date: new Date().toISOString(),
        recordedBy: recordedBy ? String(recordedBy).trim() : "Admin",
      };

      ledger.unshift(newRecord);
      await savePayoutsLedger(ledger);

      return NextResponse.json({
        success: true,
        message: "কমিশন পে-আউট সফলভাবে রেকর্ড করা হয়েছে।",
        payout: newRecord,
      });
    }

    if (action === "delete_payout") {
      const { payoutId } = body;
      if (!payoutId) {
        return NextResponse.json({ error: "Payout ID is required" }, { status: 400 });
      }

      let ledger = await getPayoutsLedger();
      ledger = ledger.filter((p) => p.id !== payoutId);
      await savePayoutsLedger(ledger);

      return NextResponse.json({
        success: true,
        message: "পে-আউট রেকর্ডটি সফলভাবে মুছে ফেলা হয়েছে।",
      });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (error: any) {
    console.error("Error in referrals API POST:", error);
    return NextResponse.json({ error: error.message || "Failed to process request" }, { status: 500 });
  }
}
