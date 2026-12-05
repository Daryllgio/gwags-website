import 'server-only'
import { and, desc, eq, gt, isNull } from 'drizzle-orm'
import { db } from '@/lib/db/client'
import { portalCodes, portalDrafts } from '@/lib/db/schema'
import type { PortalProgram } from './programs'

export type PortalDraft = typeof portalDrafts.$inferSelect

/** One in-progress application per program per email. */
export async function getOrCreatePortalDraft(program: PortalProgram, email: string): Promise<PortalDraft> {
  const found = await getPortalDraft(program, email)
  if (found) return found
  const [created] = await db.insert(portalDrafts).values({ program, email })
    .onConflictDoNothing({ target: [portalDrafts.program, portalDrafts.email] }).returning()
  return created ?? (await getPortalDraft(program, email))!
}

export async function getPortalDraft(program: PortalProgram, email: string): Promise<PortalDraft | null> {
  const rows = await db.select().from(portalDrafts)
    .where(and(eq(portalDrafts.program, program), eq(portalDrafts.email, email))).limit(1)
  return rows[0] ?? null
}

export async function getLatestLivePortalCode(program: PortalProgram, email: string) {
  const rows = await db.select().from(portalCodes)
    .where(and(eq(portalCodes.program, program), eq(portalCodes.email, email), isNull(portalCodes.consumedAt), gt(portalCodes.expiresAt, new Date())))
    .orderBy(desc(portalCodes.createdAt)).limit(1)
  return rows[0] ?? null
}

export async function getLastPortalCodeSentAt(program: PortalProgram, email: string): Promise<Date | null> {
  const rows = await db.select({ createdAt: portalCodes.createdAt }).from(portalCodes)
    .where(and(eq(portalCodes.program, program), eq(portalCodes.email, email)))
    .orderBy(desc(portalCodes.createdAt)).limit(1)
  return rows[0]?.createdAt ?? null
}
