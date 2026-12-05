import 'server-only'
import { eq, and, gt, isNull, desc } from 'drizzle-orm'
import { db } from './client'
import { researchApplicationDrafts, researchApplicationCodes } from './schema'

export type ResearchDraft = typeof researchApplicationDrafts.$inferSelect

/** Returns the draft for this email, creating an empty one if none exists.
 * Email is the natural key (unique constraint) — one in-progress application
 * per applicant. */
export async function getOrCreateDraft(email: string): Promise<ResearchDraft> {
  const existing = await db
    .select()
    .from(researchApplicationDrafts)
    .where(eq(researchApplicationDrafts.email, email))
    .limit(1)
  if (existing[0]) return existing[0]

  const [created] = await db
    .insert(researchApplicationDrafts)
    .values({ email })
    .onConflictDoNothing({ target: researchApplicationDrafts.email })
    .returning()
  if (created) return created

  // Lost the insert race — the row now exists, fetch it.
  const [row] = await db
    .select()
    .from(researchApplicationDrafts)
    .where(eq(researchApplicationDrafts.email, email))
    .limit(1)
  return row
}

export async function getDraftByEmail(email: string): Promise<ResearchDraft | null> {
  const rows = await db
    .select()
    .from(researchApplicationDrafts)
    .where(eq(researchApplicationDrafts.email, email))
    .limit(1)
  return rows[0] ?? null
}

/** Most recent code for this email that is unconsumed and not yet expired. */
export async function getLatestLiveCode(email: string) {
  const rows = await db
    .select()
    .from(researchApplicationCodes)
    .where(and(
      eq(researchApplicationCodes.email, email),
      isNull(researchApplicationCodes.consumedAt),
      gt(researchApplicationCodes.expiresAt, new Date()),
    ))
    .orderBy(desc(researchApplicationCodes.createdAt))
    .limit(1)
  return rows[0] ?? null
}

/** Timestamp of the most recent code sent to this email (for resend cooldown),
 * regardless of consumed/expired state. */
export async function getLastCodeSentAt(email: string): Promise<Date | null> {
  const rows = await db
    .select({ createdAt: researchApplicationCodes.createdAt })
    .from(researchApplicationCodes)
    .where(eq(researchApplicationCodes.email, email))
    .orderBy(desc(researchApplicationCodes.createdAt))
    .limit(1)
  return rows[0]?.createdAt ?? null
}
