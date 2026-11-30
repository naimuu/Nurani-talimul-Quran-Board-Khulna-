import NoticeBoardClient from "./NoticeBoardClient";
import { prisma } from "@/lib/prisma";

export default async function NoticeBoard({ notices: passedNotices }: { notices?: any[] }) {
  if (passedNotices && passedNotices.length > 0) {
    return <NoticeBoardClient notices={passedNotices} />;
  }

  let notices: any[] = [];
  try {
    notices = await (prisma as any).notice.findMany({
      orderBy: { createdAt: "desc" },
      take: 15,
      select: {
        id: true,
        title: true,
        createdAt: true
      }
    });
  } catch (error) {
    console.error("Failed to load notices for sidebar:", error);
  }

  return <NoticeBoardClient notices={notices} />;
}
