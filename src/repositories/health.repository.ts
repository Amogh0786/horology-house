import { prisma } from "@/lib/db";

export async function pingDatabase(): Promise<boolean> {
  const rows = await prisma.$queryRaw<{ ok: number }[]>`SELECT 1 AS ok`;
  return rows.length > 0 && rows[0]?.ok === 1;
}
