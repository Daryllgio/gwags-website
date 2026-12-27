import 'server-only'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db/client'
import { researchApplicationDrafts, submissionDocuments } from '@/lib/db/schema'
import { getRecommenderByDraft } from '@/lib/db/researchRecommenders'
import { getResendClient, getFromAddress, escapeHtml, renderBrandedEmail } from '@/lib/mail'
import { attachmentsFor, type StoredFile } from '@/lib/mailAttachments'
import { getProgramsEmail } from '@/lib/emailRouting'
import { buildNotification, optLabel, optList, fileLine, notifyWords, type Row, type Section } from '@/lib/notificationEmail'
import { t, type Lang } from '@/lib/translations'
import { RESEARCH_REFERRAL_LABELS_FR, YEAR_OF_STUDY_LABELS_FR, CAMEROON_REGIONS_LABELS_FR } from '@/lib/formOptions'
import { accommodationLines } from '@/lib/portal/accommodation'
import { STATEMENT_LIMITS, type ResearchAnswers, type EligibilityData, type StatementKey } from '@/lib/research/steps'

/* The team's copy of a research application: every field the applicant saw on
   the review page, in the same order, with the transcript and the
   recommendation letter attached.

   It is sent ONCE, when the application is complete. Submitting with the letter
   still pending sends nothing; the email goes out when the letter arrives, so a
   reviewer never has to match a loose letter to an application by hand. */

export async function notifyResearchTeam(draftId: string): Promise<void> {
  try {
    const [draft] = await db.select().from(researchApplicationDrafts).where(eq(researchApplicationDrafts.id, draftId)).limit(1)
    if (!draft || draft.status !== 'submitted' || !draft.submissionId) return
    const rec = await getRecommenderByDraft(draft.id)
    if (!rec || rec.status !== 'submitted' || !rec.blobPathname) return

    const answers = (draft.answers ?? {}) as ResearchAnswers
    const elig = (draft.eligibility ?? {}) as EligibilityData
    const lang: Lang = answers.siteLang === 'fr' ? 'fr' : 'en'
    const fr = lang === 'fr'
    const p = t[lang].researchApplicationPage
    const wd = notifyWords(lang)

    const info = answers.applicantInfo ?? {}
    const education = answers.education ?? []
    const statements = answers.statements ?? {}
    const applicantName = `${info.firstName ?? ''} ${info.lastName ?? ''}`.trim() || draft.email

    const val = (x?: string) => (x && x.trim() ? x.trim() : wd.notProvided)
    const monthYear = (x?: string) => {
      if (!x || !/^\d{4}-\d{2}$/.test(x)) return wd.notProvided
      return new Date(`${x}-15T12:00:00Z`).toLocaleDateString(fr ? 'fr-FR' : 'en-US', { year: 'numeric', month: 'long', timeZone: 'UTC' })
    }

    // Both files travel with the email, so reviewers never need storage access.
    const docs = await db.select().from(submissionDocuments).where(eq(submissionDocuments.submissionId, draft.submissionId))
    const pick = (category: string): StoredFile | undefined => {
      const d = docs.find(x => x.category === category)
      return d ? { originalFilename: d.originalFilename, blobPathname: d.blobPathname } : undefined
    }
    const transcript = pick('academic_transcript')
    const letter = pick('recommendation_letter')
    const files = [transcript, letter].filter(Boolean) as StoredFile[]
    const attachments = await attachmentsFor(files)
    const sent = (f?: StoredFile) => {
      if (!f) return wd.notProvided
      const attached = attachments.some(a => a.filename === f.originalFilename)
      return fileLine(lang, f.originalFilename, attached, f.blobPathname)
    }

    const current = education[0] ?? {}
    const educationRows: Row[] = [
      [fr ? 'Nom de l’université' : 'University Name', val(current.institution ?? info.university)],
      [p.education.fieldOfStudy, val(current.fieldOfStudy ?? info.fieldOfStudy)],
      [p.applicant.yearOfStudy, optLabel(current.yearOfStudy ?? info.yearOfStudy ?? '', lang, YEAR_OF_STUDY_LABELS_FR) || wd.notProvided],
      [fr ? 'Date de début' : 'Start Date', monthYear(current.startDate)],
      [fr ? 'Date prévue d’obtention du diplôme' : 'Expected Graduation Date', monthYear(current.endDate)],
      [fr ? 'Région' : 'Region', optLabel(current.region ?? info.region ?? '', lang, CAMEROON_REGIONS_LABELS_FR) || wd.notProvided],
      [fr ? 'Ville' : 'City', val(current.city ?? info.city)],
    ]
    education.slice(1).forEach((r, i) => {
      const n = education.length > 2 ? ` ${i + 1}` : ''
      const label = (s: string) => `${fr ? 'Établissement antérieur' : 'Prior Institution'}${n} — ${s}`
      educationRows.push(
        [label(fr ? 'Nom de l’université' : 'University Name'), val(r.institution)],
        [label(p.education.fieldOfStudy), val(r.fieldOfStudy)],
        [label(p.education.startDate), monthYear(r.startDate)],
        [label(p.education.endDate), monthYear(r.endDate)],
        [label(fr ? 'Région' : 'Region'), optLabel(r.region ?? '', lang, CAMEROON_REGIONS_LABELS_FR) || wd.notProvided],
        [label(fr ? 'Ville' : 'City'), val(r.city)],
      )
    })
    educationRows.push([p.education.transcript, sent(transcript)])

    const sections: Section[] = [
      { heading: p.steps.eligibility, rows: [
        ['Conditions', fr ? 'Toutes les conditions confirmées' : 'All conditions confirmed'],
        [fr ? 'Comment avez-vous connu ce programme ?' : 'How did you hear about this program?',
          optList(elig.referrals ?? [], lang, RESEARCH_REFERRAL_LABELS_FR, elig.referralOther) || wd.notProvided],
      ] },
      { heading: p.steps.applicantInfo, rows: [
        [p.applicant.firstName, val(info.firstName)],
        [p.applicant.lastName, val(info.lastName)],
        [fr ? 'Adresse e-mail' : 'Email Address', draft.email],
        [p.applicant.phone, val(info.phone)],
        [fr ? 'Langue préférée' : 'Preferred Language',
          optLabel(info.preferredLanguage ?? '', lang, { English: 'Anglais', French: 'Français' }) || wd.notProvided],
        [t[lang].portal.accommodation.heading, accommodationLines(info, r => optLabel(r, lang, CAMEROON_REGIONS_LABELS_FR)).join('\n') || wd.notProvided],
      ] },
      { heading: p.steps.education, rows: educationRows },
      { heading: p.steps.statements, rows: (Object.keys(STATEMENT_LIMITS) as StatementKey[]).map((key): Row =>
        [p.statements.titles[key], val(statements[key])]) },
      { heading: p.ambassador.heading, rows: [
        [p.ambassador.commitment, answers.ambassadorAccepted ? p.ambassador.accepted : p.ambassador.notAccepted],
      ] },
      { heading: p.steps.recommender, rows: [
        [p.recommender.firstName, val(rec.firstName)],
        [p.recommender.lastName, val(rec.lastName)],
        [p.recommender.email, rec.email],
        [fr ? 'Lettre de recommandation' : 'Letter of Recommendation', sent(letter)],
      ] },
    ]

    const { text, html } = buildNotification(lang, fr ? 'Candidature au programme Foretia Fellows' : 'Foretia Fellows Program Application', sections)
    const { error } = await getResendClient().emails.send({
      from: getFromAddress(), to: getProgramsEmail(), replyTo: draft.email,
      subject: `${fr ? 'Candidature Foretia Fellows' : 'Foretia Fellows Program Application'} — ${applicantName}`,
      attachments, text, html,
    })
    if (error) console.error('Research application: notification email error')
  } catch (err) {
    console.error('Research application: team notify failed:', err instanceof Error ? err.message : 'unknown')
  }
}


/* Applicant confirmation email for Foretia Fellows. Called from the submit
   route after the application is persisted. When the recommendation letter
   has not yet arrived, the email tells the applicant their application will
   be complete once it does. */
export async function confirmFellows(lang: Lang, email: string, firstName: string, letterReceived: boolean) {
  const fr = lang === 'fr'
  const subject = fr
    ? 'Candidature re\u00e7ue\u00a0: Programme Foretia Fellows 2027'
    : 'Application received: 2027 Foretia Fellows Program'

  const letterPendingEn = `<p style="margin:0 0 16px;">Your application remains incomplete until your recommender submits their letter of recommendation. You will receive an email once it is received.</p>`
  const letterPendingFr = `<p style="margin:0 0 16px;">Votre candidature reste incompl\u00e8te tant que votre r\u00e9f\u00e9rent(e) n\u2019a pas soumis sa lettre de recommandation. Vous recevrez un e-mail d\u00e8s qu\u2019elle nous sera parvenue.</p>`

  const body = fr
    ? `<p style="margin:0 0 16px;">Cher / Chère ${escapeHtml(firstName)},</p>
       <p style="margin:0 0 16px;">Nous vous remercions d\u2019avoir soumis votre candidature au programme Foretia Fellows 2027. Votre dossier nous est bien parvenu.</p>
       ${!letterReceived ? letterPendingFr : ''}
       <p style="margin:0 0 16px;">Apr\u00e8s la date limite du 31 mars 2027, notre comit\u00e9 de s\u00e9lection examinera l\u2019ensemble des candidatures. Les candidat(e)s retenu(e)s seront inform\u00e9(e)s par e-mail d\u2019ici le 30 avril 2027.</p>
       <p style="margin:0 0 16px;">Pour toute question, n\u2019h\u00e9sitez pas \u00e0 nous \u00e9crire \u00e0 <a href="mailto:programs@gwags.org" style="color:#0A1128;">programs@gwags.org</a>.</p>
       <p style="margin:0 0 4px;">Cordialement,</p>
       <p style="margin:0;"><strong>D\u00e9partement des programmes</strong><br>Gwags Institution d\u2019Impact Global</p>`
    : `<p style="margin:0 0 16px;">Dear ${escapeHtml(firstName)},</p>
       <p style="margin:0 0 16px;">Thank you for applying to the 2027 Foretia Fellows Program. We have received your application.</p>
       ${!letterReceived ? letterPendingEn : ''}
       <p style="margin:0 0 16px;">Following the March 31, 2027 deadline, our selection committee will carefully review all submissions. Selected applicants will be notified by email by April 30, 2027.</p>
       <p style="margin:0 0 16px;">If you have any questions, please contact us at <a href="mailto:programs@gwags.org" style="color:#0A1128;">programs@gwags.org</a>.</p>
       <p style="margin:0 0 4px;">Sincerely,</p>
       <p style="margin:0;"><strong>Programs Department</strong><br>Gwags Global Impact Institution</p>`
  try {
    await getResendClient().emails.send({
      from: getFromAddress(), to: email, subject,
      html: renderBrandedEmail(body, lang),
    })
  } catch (err) {
    console.error('Fellows confirmation email failed:', err instanceof Error ? err.message : 'unknown')
  }
}
