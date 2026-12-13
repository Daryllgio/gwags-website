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
 * token on re-invite (which invalidates the previous link via the new jti).
 * Naming a different person (different email) discards any letter the previous
 * person uploaded and puts the status back to pending; re-sending to the same
 * person keeps their letter. `previous` is the row as it was before the change,
 * so callers can delete the old file and describe the change. */
export async function upsertRecommender(
  draftId: string,
  data: { firstName: string; lastName: string; email: string },
): Promise<{ row: ResearchRecommender; previous: ResearchRecommender | null }> {
  const existing = await getRecommenderByDraft(draftId)
  if (existing) {
    const samePerson = existing.email.trim().toLowerCase() === data.email.trim().toLowerCase()
    const [row] = await db.update(researchRecommenders)
      .set(samePerson
        ? { firstName: data.firstName, lastName: data.lastName, email: data.email }
        : { firstName: data.firstName, lastName: data.lastName, email: data.email, status: 'pending', blobPathname: null, originalFilename: null, mimeType: null, fileSize: null, submittedAt: null })
      .where(eq(researchRecommenders.id, existing.id))
      .returning()
    return { row, previous: existing }
  }
  const [row] = await db.insert(researchRecommenders)
    .values({ draftId, firstName: data.firstName, lastName: data.lastName, email: data.email, tokenJti: 'pending' })
    .returning()
  return { row, previous: null }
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
