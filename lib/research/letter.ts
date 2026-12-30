import 'server-only'
import { and, eq } from 'drizzle-orm'
import { db } from '@/lib/db/client'
import { researchApplicationDrafts, researchApplications, submissionDocuments } from '@/lib/db/schema'
import { getRecommenderByDraft } from '@/lib/db/researchRecommenders'
import { getResendClient, getFromAddress, renderBrandedEmail, escapeHtml, frDe } from '@/lib/mail'
import { notifyResearchTeam } from '@/lib/research/notify'
import type { ResearchAnswers } from '@/lib/research/steps'

/* Everything that happens when the recommendation letter changes AFTER the
   applicant has already submitted: the letter is attached to the permanent
   submission (replacing any earlier one), the team is emailed the file, and the
   applicant is told it arrived. Safe to call at any time: it does nothing unless
   the draft is submitted and a letter is on file. Never throws, because the
   upload that triggered it has already succeeded. */

function lang(a: ResearchAnswers): 'en' | 'fr' { return a.siteLang === 'fr' ? 'fr' : 'en' }

export async function syncLetterToSubmission(draftId: string): Promise<void> {
  try {
    const [draft] = await db.select().from(researchApplicationDrafts).where(eq(researchApplicationDrafts.id, draftId)).limit(1)
    if (!draft || draft.status !== 'submitted' || !draft.submissionId) return
    const rec = await getRecommenderByDraft(draft.id)
    if (!rec || rec.status !== 'submitted' || !rec.blobPathname || !rec.originalFilename || !rec.mimeType || rec.fileSize == null) return

    const submissionId = draft.submissionId
    const file = { category: 'recommendation_letter', originalFilename: rec.originalFilename, blobPathname: rec.blobPathname, mimeType: rec.mimeType, fileSize: rec.fileSize }

    await db.transaction(async tx => {
      await tx.delete(submissionDocuments).where(and(eq(submissionDocuments.submissionId, submissionId), eq(submissionDocuments.category, 'recommendation_letter')))
      await tx.insert(submissionDocuments).values({ submissionId, ...file })
      await tx.update(researchApplications)
        .set({ recommenderName: `${rec.firstName} ${rec.lastName}`.trim(), recommenderEmail: rec.email })
        .where(eq(researchApplications.submissionId, submissionId))
    })

    const answers = (draft.answers ?? {}) as ResearchAnswers
    const l = lang(answers)
    const fr = l === 'fr'
    const info = answers.applicantInfo ?? {}
    const recName = `${rec.firstName} ${rec.lastName}`.trim()
    const resend = getResendClient()

    /* Team: the complete application, with the transcript and the letter
       attached. On a replacement the first email already went out, so this one
       supersedes it; the subject is the same and the content is current. */
    await notifyResearchTeam(draft.id)

    // Applicant: so they do not have to keep checking.
    try {
      await resend.emails.send({
        from: getFromAddress(),
        to: draft.email,
        subject: fr ? 'Votre lettre de recommandation a été reçue' : 'Your recommendation letter has been received',
        html: renderBrandedEmail(fr
          ? `<p style="margin:0 0 16px;">Cher / Chère ${escapeHtml(info.firstName ?? '')},</p>
             <p style="margin:0 0 16px;">${escapeHtml(recName)} a soumis sa lettre de recommandation pour votre candidature au programme Foretia Fellows. Votre dossier est désormais complet.</p>
             <p style="margin:0 0 4px;">Cordialement,</p>
             <p style="margin:0;"><strong>Département des programmes</strong><br>Gwags Global Impact Institution</p>`
          : `<p style="margin:0 0 16px;">Dear ${escapeHtml(info.firstName ?? '')},</p>
             <p style="margin:0 0 16px;">${escapeHtml(recName)} has submitted their recommendation letter for your Foretia Fellows Program application. Your application is now complete.</p>
             <p style="margin:0 0 4px;">Sincerely,</p>
             <p style="margin:0;"><strong>Programs Department</strong><br>Gwags Global Impact Institution</p>`, fr ? 'fr' : 'en'),
      })
    } catch (err) {
      console.error('research letter applicant notify failed:', err instanceof Error ? err.message : 'unknown')
    }
  } catch (err) {
    console.error('research letter sync failed:', err instanceof Error ? err.message : 'unknown')
  }
}

/** Told to the team when an applicant swaps a still-pending recommender after submitting. */
export async function syncRecommenderToApplication(submissionId: string, next: { name: string; email: string }): Promise<void> {
  // Keeps the stored application in step with the current recommender. The team
  // is not emailed about a change; the letter email carries the recommender's name.
  try {
    await db.update(researchApplications)
      .set({ recommenderName: next.name, recommenderEmail: next.email })
      .where(eq(researchApplications.submissionId, submissionId))
  } catch (err) {
    console.error('research recommender sync failed:', err instanceof Error ? err.message : 'unknown')
  }
}

/* Receipt for the recommender, in the language of the upload page. Never
   throws: the letter is already stored by the time this runs. */
export async function confirmRecommender(draftId: string, lang: 'en' | 'fr', email: string, firstName: string): Promise<void> {
  try {
    const [draft] = await db.select({ answers: researchApplicationDrafts.answers }).from(researchApplicationDrafts).where(eq(researchApplicationDrafts.id, draftId)).limit(1)
    const info = ((draft?.answers ?? {}) as ResearchAnswers).applicantInfo ?? {}
    const applicant = escapeHtml([info.firstName, info.lastName].filter(Boolean).join(' '))
    const fr = lang === 'fr'
    const body = fr
      ? `<p style="margin:0 0 16px;">Cher / Chère ${escapeHtml(firstName)},</p>
         <p style="margin:0 0 16px;">Nous vous remercions d\u2019avoir soumis une lettre de recommandation à l\u2019appui de la candidature ${frDe(applicant)} au programme Foretia Fellows 2027. Votre lettre nous est bien parvenue.</p>
         <p style="margin:0 0 16px;">Aucune autre démarche n\u2019est requise de votre part.</p>
         <p style="margin:0 0 16px;">Pour toute question, n\u2019hésitez pas à nous écrire à <a href="mailto:programs@gwags.org" style="color:#0A1128;">programs@gwags.org</a>.</p>
         <p style="margin:0 0 4px;">Cordialement,</p>
         <p style="margin:0;"><strong>Département des programmes</strong><br>Gwags Global Impact Institution</p>`
      : `<p style="margin:0 0 16px;">Dear ${escapeHtml(firstName)},</p>
         <p style="margin:0 0 16px;">Thank you for submitting a letter of recommendation for ${applicant}\u2019s application to the 2027 Foretia Fellows Program. We have received your letter.</p>
         <p style="margin:0 0 16px;">No further action is required on your part.</p>
         <p style="margin:0 0 16px;">If you have any questions, please contact us at <a href="mailto:programs@gwags.org" style="color:#0A1128;">programs@gwags.org</a>.</p>
         <p style="margin:0 0 4px;">Sincerely,</p>
         <p style="margin:0;"><strong>Programs Department</strong><br>Gwags Global Impact Institution</p>`
    await getResendClient().emails.send({
      from: getFromAddress(), to: email,
      subject: fr ? 'Lettre de recommandation reçue\u00a0: Programme Foretia Fellows 2027' : 'Recommendation letter received: 2027 Foretia Fellows Program',
      html: renderBrandedEmail(body, lang),
    })
  } catch (err) {
    console.error('recommender confirmation email failed:', err instanceof Error ? err.message : 'unknown')
  }
}
