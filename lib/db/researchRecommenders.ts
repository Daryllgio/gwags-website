import 'server-only'
import { eq } from 'drizzle-orm'
import { db } from './client'
import { researchRecommenders } from './schema'

export type ResearchRecommender = typeof researchRecommenders.$inferSelect

export async function getRecommenderByDraft(draftId: string): Promise<ResearchRecommender | null> {
  const rows = await db.select().from(researchRecommenders).where(eq(researchRecommenders.draftId, draftId)).limit(1)
  return rows[0] ?? null
}

export async function getRecommenderById(id: string): Promise<ResearchRecommender | null> {
  const rows = await db.select().from(researchRecommenders).where(eq(researchRecommenders.id, id)).limit(1)
  return rows[0] ?? null
}

/** One recommender per draft. Creates it, or updates name/email + re-arms the
 * token on re-invite (which invalidates the previous link via the new jti). */
export async function upsertRecommender(
  draftId: string,
  data: { firstName: string; lastName: string; email: string },
): Promise<ResearchRecommender> {
  const existing = await getRecommenderByDraft(draftId)
  if (existing) {
    const [row] = await db.update(researchRecommenders)
      .set({ firstName: data.firstName, lastName: data.lastName, email: data.email })
      .where(eq(researchRecommenders.id, existing.id))
      .returning()
    return row
  }
  const [row] = await db.insert(researchRecommenders)
    .values({ draftId, firstName: data.firstName, lastName: data.lastName, email: data.email, tokenJti: 'pending' })
    .returning()
  return row
}

export async function setRecommenderToken(id: string, jti: string): Promise<void> {
  await db.update(researchRecommenders).set({ tokenJti: jti, notifiedAt: new Date() }).where(eq(researchRecommenders.id, id))
}

export async function markRecommenderSubmitted(
  id: string,
  file: { blobPathname: string; originalFilename: string; mimeType: string; fileSize: number },
): Promise<void> {
  await db.update(researchRecommenders).set({
    status: 'submitted',
    blobPathname: file.blobPathname,
    originalFilename: file.originalFilename,
    mimeType: file.mimeType,
    fileSize: file.fileSize,
    submittedAt: new Date(),
  }).where(eq(researchRecommenders.id, id))
}
