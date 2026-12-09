import { pgTable, pgEnum, uuid, text, integer, boolean, date, timestamp, index, uniqueIndex, jsonb } from 'drizzle-orm/pg-core'
import { relations } from 'drizzle-orm'

/* Postgres is now the system of record for structured form submissions
   (Scholars, Mbal Lekeaka Fund, Network Affiliation, Partnership). Email
   remains a notification only — see lib/db/submissions.ts for the
   transactional write path and lib/emailRouting.ts for where notifications
   are sent. The Contact form is intentionally NOT part of this schema; it
   stays an email-only submission as before. */

export const submissionStatusEnum = pgEnum('submission_status', [
  'submitted',
  'under_review',
  'shortlisted',
  'approved',
  'rejected',
  'withdrawn',
])

export const formTypeEnum = pgEnum('form_type', [
  'scholars_application',
  'research_application',
  'mbal_lekeaka_fund_application',
  'network_affiliation',
  'partnership_submission',
  'volunteer_submission',
])

/* Common header row shared by every form type. Form-specific fields live in
   their own 1:1 table keyed by submissionId — this table only holds what's
   true of every submission regardless of which form produced it. */
export const submissions = pgTable('submissions', {
  id: uuid('id').primaryKey().defaultRandom(),
  referenceId: text('reference_id').notNull().unique(),
  formType: formTypeEnum('form_type').notNull(),
  status: submissionStatusEnum('status').notNull().default('submitted'),
  applicantName: text('applicant_name').notNull(),
  applicantEmail: text('applicant_email').notNull(),
  /** Client-generated once per form session; the unique constraint is what
   * makes retried/duplicated submit requests a no-op instead of a duplicate
   * row. See lib/db/submissions.ts. */
  idempotencyKey: text('idempotency_key').notNull().unique(),
  submittedAt: timestamp('submitted_at', { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, table => ({
  formTypeIdx: index('submissions_form_type_idx').on(table.formType),
  statusIdx: index('submissions_status_idx').on(table.status),
}))

export const scholarsApplications = pgTable('scholars_applications', {
  submissionId: uuid('submission_id').primaryKey().references(() => submissions.id, { onDelete: 'cascade' }),
  firstName: text('first_name').notNull(),
  lastName: text('last_name').notNull(),
  phone: text('phone').notNull(),
  email: text('email').notNull(),
  university: text('university').notNull(),
  fieldOfStudy: text('field_of_study').notNull(),
  yearOfStudy: text('year_of_study').notNull(),
  writtenResponse: text('written_response').notNull(),
  referral: text('referral').notNull(),
  referralOther: text('referral_other'),
  // Optional interest in the Gwags Ambassador role — captured for reviewers,
  // never gates submission. Defaults false for pre-existing rows.
  ambassadorInterest: boolean('ambassador_interest').notNull().default(false),
  // Added with the application portal; null for applications from the old one-page form.
  startDate: text('start_date'),            // YYYY-MM
  graduationDate: text('graduation_date'),  // YYYY-MM, projected
  region: text('region'),
  city: text('city'),
})

export const mbalLekeakaFundApplications = pgTable('mbal_lekeaka_fund_applications', {
  submissionId: uuid('submission_id').primaryKey().references(() => submissions.id, { onDelete: 'cascade' }),
  orgName: text('org_name').notNull(),
  yearEstablished: integer('year_established').notNull(),
  country: text('country').notNull(),
  region: text('region').notNull(),
  city: text('city').notNull(),
  // Small, fixed-vocabulary multi-select — a native array column, not a join
  // table, keeps this simple without resorting to a JSON blob.
  sectors: text('sectors').array().notNull(),
  sectorOther: text('sector_other'),
  hasLegalStatus: boolean('has_legal_status').notNull(),
  website: text('website'),
  contactFirstName: text('contact_first_name').notNull(),
  contactLastName: text('contact_last_name').notNull(),
  contactRole: text('contact_role').notNull(),
  contactPhone: text('contact_phone').notNull(),
  contactEmail: text('contact_email').notNull(),
  projectTitle: text('project_title').notNull(),
  projectCountry: text('project_country').notNull(),
  projectRegion: text('project_region').notNull(),
  projectCity: text('project_city').notNull(),
  targetBeneficiaries: text('target_beneficiaries').notNull(),
  estimatedBeneficiaries: integer('estimated_beneficiaries').notNull(),
  startDate: date('start_date').notNull(),
  endDate: date('end_date').notNull(),
  totalBudget: text('total_budget').notNull(),
  amountRequested: text('amount_requested').notNull(),
  q1: text('q1').notNull(),
  q2: text('q2').notNull(),
  q3: text('q3').notNull(),
  q4: text('q4'),
  referral: text('referral').notNull(),
  referralOther: text('referral_other'),
})

export const networkAffiliationApplications = pgTable('network_affiliation_applications', {
  submissionId: uuid('submission_id').primaryKey().references(() => submissions.id, { onDelete: 'cascade' }),
  orgName: text('org_name').notNull(),
  yearEstablished: integer('year_established').notNull(),
  country: text('country').notNull(),
  region: text('region').notNull(),
  city: text('city').notNull(),
  sectors: text('sectors').array().notNull(),
  sectorOther: text('sector_other'),
  legalStatus: text('legal_status').notNull(),
  orgEmail: text('org_email'),
  orgPhone: text('org_phone'),
  website: text('website'),
  contactFirstName: text('contact_first_name').notNull(),
  contactLastName: text('contact_last_name').notNull(),
  contactRole: text('contact_role').notNull(),
  contactEmail: text('contact_email').notNull(),
  contactPhone: text('contact_phone').notNull(),
  teamSize: text('team_size').notNull(),
  q1: text('q1').notNull(),
  q2: text('q2').notNull(),
  q3: text('q3').notNull(),
  referral: text('referral'),
  referralOther: text('referral_other'),
})

export const partnershipSubmissions = pgTable('partnership_submissions', {
  submissionId: uuid('submission_id').primaryKey().references(() => submissions.id, { onDelete: 'cascade' }),
  contactFirstName: text('contact_first_name').notNull(),
  contactLastName: text('contact_last_name').notNull(),
  contactRole: text('contact_role').notNull(),
  contactEmail: text('contact_email').notNull(),
  contactPhone: text('contact_phone').notNull(),
  orgName: text('org_name').notNull(),
  orgEmail: text('org_email').notNull(),
  orgPhone: text('org_phone'),
  website: text('website'),
  country: text('country').notNull(),
  region: text('region').notNull(),
  city: text('city').notNull(),
  sectors: text('sectors').array().notNull(),
  sectorOther: text('sector_other'),
  orgDesc: text('org_desc').notNull(),
  message: text('message').notNull(),
})

export const volunteerSubmissions = pgTable('volunteer_submissions', {
  submissionId: uuid('submission_id').primaryKey().references(() => submissions.id, { onDelete: 'cascade' }),
  firstName: text('first_name').notNull(),
  lastName: text('last_name').notNull(),
  // Nullable: the form no longer asks for a date of birth (replaced by the
  // 18+ confirmation below). Kept for submissions made before that change.
  dateOfBirth: date('date_of_birth'),
  ageConfirmed: boolean('age_confirmed').notNull().default(false),
  gender: text('gender').notNull(),
  email: text('email').notNull(),
  phone: text('phone').notNull(),
  country: text('country').notNull(),
  region: text('region').notNull(),
  city: text('city').notNull(),
  currentStatus: text('current_status').notNull(),
  // No longer populated: the single conditional field below Current Status
  // (fieldOrProfession) now also carries the "Other, please specify" text,
  // so there's nothing left for this column to hold. Column kept (nullable
  // already) rather than dropped, since dropping it isn't necessary to
  // support the new behavior.
  currentStatusOther: text('current_status_other'),
  // Nullable: Unemployed has no conditional field, so this column can be
  // empty for that status (Student/Employed/Self-employed/Other all fill it
  // with their own differently-labeled value — see VOLUNTEER_STATUS).
  fieldOrProfession: text('field_or_profession'),
  // Small, fixed-vocabulary multi-selects — native array columns, same choice
  // as mbal_lekeaka/network sectors (see note there).
  languages: text('languages').array().notNull(),
  skills: text('skills').array().notNull(),
  skillsOther: text('skills_other'),
  availability: text('availability').notNull(),
  referral: text('referral').notNull(),
  referralOther: text('referral_other'),
})

/** One row per uploaded document, for any form type. `category` is a free
 * string rather than an enum since new document kinds may be added per form
 * without a schema migration (e.g. 'academic_transcript', 'legal_status_proof',
 * 'detailed_budget'). Actual file bytes stay in the private Blob store —
 * this only stores enough metadata to locate and describe them. */
export const submissionDocuments = pgTable('submission_documents', {
  id: uuid('id').primaryKey().defaultRandom(),
  submissionId: uuid('submission_id').notNull().references(() => submissions.id, { onDelete: 'cascade' }),
  category: text('category').notNull(),
  originalFilename: text('original_filename').notNull(),
  blobPathname: text('blob_pathname').notNull(),
  mimeType: text('mime_type').notNull(),
  fileSize: integer('file_size').notNull(),
  uploadedAt: timestamp('uploaded_at', { withTimezone: true }).notNull().defaultNow(),
}, table => ({
  submissionIdx: index('submission_documents_submission_id_idx').on(table.submissionId),
}))

/** One row per social media link. Shared across every form type that has the
 * dynamic platform+URL rows (Mbal Lekeaka, Network, Partnership) instead of
 * a separate table per form — the shape is identical in every case. */
export const submissionSocialLinks = pgTable('submission_social_links', {
  id: uuid('id').primaryKey().defaultRandom(),
  submissionId: uuid('submission_id').notNull().references(() => submissions.id, { onDelete: 'cascade' }),
  platform: text('platform').notNull(),
  url: text('url').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, table => ({
  submissionIdx: index('submission_social_links_submission_id_idx').on(table.submissionId),
}))

export const submissionsRelations = relations(submissions, ({ one, many }) => ({
  scholarsApplication: one(scholarsApplications, { fields: [submissions.id], references: [scholarsApplications.submissionId] }),
  mbalLekeakaFundApplication: one(mbalLekeakaFundApplications, { fields: [submissions.id], references: [mbalLekeakaFundApplications.submissionId] }),
  networkAffiliationApplication: one(networkAffiliationApplications, { fields: [submissions.id], references: [networkAffiliationApplications.submissionId] }),
  partnershipSubmission: one(partnershipSubmissions, { fields: [submissions.id], references: [partnershipSubmissions.submissionId] }),
  volunteerSubmission: one(volunteerSubmissions, { fields: [submissions.id], references: [volunteerSubmissions.submissionId] }),
  researchApplication: one(researchApplications, { fields: [submissions.id], references: [researchApplications.submissionId] }),
  documents: many(submissionDocuments),
  socialLinks: many(submissionSocialLinks),
}))

export const scholarsApplicationsRelations = relations(scholarsApplications, ({ one }) => ({
  submission: one(submissions, { fields: [scholarsApplications.submissionId], references: [submissions.id] }),
}))

export const mbalLekeakaFundApplicationsRelations = relations(mbalLekeakaFundApplications, ({ one }) => ({
  submission: one(submissions, { fields: [mbalLekeakaFundApplications.submissionId], references: [submissions.id] }),
}))

export const networkAffiliationApplicationsRelations = relations(networkAffiliationApplications, ({ one }) => ({
  submission: one(submissions, { fields: [networkAffiliationApplications.submissionId], references: [submissions.id] }),
}))

export const partnershipSubmissionsRelations = relations(partnershipSubmissions, ({ one }) => ({
  submission: one(submissions, { fields: [partnershipSubmissions.submissionId], references: [submissions.id] }),
}))

export const volunteerSubmissionsRelations = relations(volunteerSubmissions, ({ one }) => ({
  submission: one(submissions, { fields: [volunteerSubmissions.submissionId], references: [submissions.id] }),
}))

export const submissionDocumentsRelations = relations(submissionDocuments, ({ one }) => ({
  submission: one(submissions, { fields: [submissionDocuments.submissionId], references: [submissions.id] }),
}))

export const submissionSocialLinksRelations = relations(submissionSocialLinks, ({ one }) => ({
  submission: one(submissions, { fields: [submissionSocialLinks.submissionId], references: [submissions.id] }),
}))

/* ── Research application (multi-step, gated, resumable) ────────────────
   Unlike the single-submit forms above, the Research application is filled in
   over several gated steps and can be resumed later. While in progress it lives
   in `research_application_drafts`, keyed by the applicant's email, with every
   step's answers held in a single JSONB column so adding/renaming fields or
   essay prompts never needs a schema migration. Only on final submit does it
   become a typed row in `submissions` + `research_applications` (same pattern
   as the other forms). Access is by one-time email code (research_application_codes),
   not an account; the recommender uploads a letter through a signed link
   (research_recommenders), never an account either. */

export const researchDraftStatusEnum = pgEnum('research_draft_status', [
  'draft',
  'submitted',
])

export const researchRecommenderStatusEnum = pgEnum('research_recommender_status', [
  'pending',   // invited, letter not yet uploaded
  'submitted', // letter uploaded through the signed link
])

/* One in-progress application per email. `answers` holds all step data as
   { applicantInfo: {...}, education: [...], experience: [...], statements: {...} };
   `eligibility` holds the eligibility step's answers separately since it gates
   everything else. `currentStep` / `eligibilityPassed` drive server-side step
   unlocking. Deleted after a cycle closes; not a permanent record (that's
   `research_applications` once submitted). */
export const researchApplicationDrafts = pgTable('research_application_drafts', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull().unique(),
  answers: jsonb('answers').notNull().default({}),
  eligibility: jsonb('eligibility').notNull().default({}),
  currentStep: integer('current_step').notNull().default(0),
  eligibilityPassed: boolean('eligibility_passed').notNull().default(false),
  status: researchDraftStatusEnum('status').notNull().default('draft'),
  // Set once the draft is converted into a permanent submission; until then null.
  submissionId: uuid('submission_id').references(() => submissions.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, table => ({
  statusIdx: index('research_drafts_status_idx').on(table.status),
}))

/* One-time 6-digit access codes. Only a hash of the code is stored (never the
   plaintext). `attempts` caps brute force; `consumedAt` marks single use;
   `expiresAt` is short (minutes). Rows are disposable — a new code supersedes
   any older unconsumed one for the same email. */
export const researchApplicationCodes = pgTable('research_application_codes', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull(),
  codeHash: text('code_hash').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  attempts: integer('attempts').notNull().default(0),
  consumedAt: timestamp('consumed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, table => ({
  emailIdx: index('research_codes_email_idx').on(table.email),
}))

/* The recommender named by an applicant. The letter is uploaded through a
   signed, single-use, expiring link (see lib/portalToken.ts pattern) — the
   recommender never gets an account. File bytes live in the private Blob store;
   only metadata is kept here. `tokenJti` ties the mint to its single-use
   redemption. */
export const researchRecommenders = pgTable('research_recommenders', {
  id: uuid('id').primaryKey().defaultRandom(),
  draftId: uuid('draft_id').notNull().references(() => researchApplicationDrafts.id, { onDelete: 'cascade' }),
  firstName: text('first_name').notNull(),
  lastName: text('last_name').notNull(),
  email: text('email').notNull(),
  tokenJti: text('token_jti').notNull(),
  status: researchRecommenderStatusEnum('status').notNull().default('pending'),
  blobPathname: text('blob_pathname'),
  originalFilename: text('original_filename'),
  mimeType: text('mime_type'),
  fileSize: integer('file_size'),
  notifiedAt: timestamp('notified_at', { withTimezone: true }),
  submittedAt: timestamp('submitted_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, table => ({
  draftIdx: index('research_recommenders_draft_id_idx').on(table.draftId),
}))

/* Permanent typed row, created on final submit alongside the shared
   `submissions` header. Indexed scalar columns reviewers filter on are kept as
   real columns; the long-form, evolving content (essays, education/experience
   records) stays in `answers` JSONB, and the eligibility attestations in
   `eligibility` JSONB, so the typed table is stable across content changes.
   Uploaded documents (transcript, recommendation letter) go in
   submission_documents like every other form. */
export const researchApplications = pgTable('research_applications', {
  submissionId: uuid('submission_id').primaryKey().references(() => submissions.id, { onDelete: 'cascade' }),
  firstName: text('first_name').notNull(),
  lastName: text('last_name').notNull(),
  phone: text('phone').notNull(),
  email: text('email').notNull(),
  university: text('university').notNull(),
  fieldOfStudy: text('field_of_study').notNull(),
  yearOfStudy: text('year_of_study').notNull(),
  answers: jsonb('answers').notNull(),
  eligibility: jsonb('eligibility').notNull(),
  recommenderName: text('recommender_name'),
  recommenderEmail: text('recommender_email'),
})

export const researchApplicationDraftsRelations = relations(researchApplicationDrafts, ({ one, many }) => ({
  submission: one(submissions, { fields: [researchApplicationDrafts.submissionId], references: [submissions.id] }),
  recommenders: many(researchRecommenders),
}))

export const researchRecommendersRelations = relations(researchRecommenders, ({ one }) => ({
  draft: one(researchApplicationDrafts, { fields: [researchRecommenders.draftId], references: [researchApplicationDrafts.id] }),
}))

export const researchApplicationsRelations = relations(researchApplications, ({ one }) => ({
  submission: one(submissions, { fields: [researchApplications.submissionId], references: [submissions.id] }),
}))

/* ── Donation support tables ──────────────────────────────────────────────
   Standalone from the `submissions` system above: these back the donation
   overlay's "Remind me later" and "Report a problem" flows, which have no
   file uploads, no shared header row, and their own lifecycle. Stripe
   remains the system of record for donations themselves — nothing here
   stores payment data. */

export const reminderStatusEnum = pgEnum('reminder_status', [
  'scheduled', // awaiting its ~24h send window
  'sent',      // reminder email delivered via Resend
  'failed',    // exhausted retries without a successful send
  'skipped',   // donor appears to have already donated — no reminder sent
])

/* One row per "remind me later" request. The scheduled cron claims a due row,
   sends exactly one reminder, and records the outcome — see
   app/api/cron/send-reminders. */
export const donationReminders = pgTable('donation_reminders', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull(),
  lang: text('lang').notNull().default('en'),
  status: reminderStatusEnum('status').notNull().default('scheduled'),
  scheduledAt: timestamp('scheduled_at', { withTimezone: true }).notNull(),
  sentAt: timestamp('sent_at', { withTimezone: true }),
  attempts: integer('attempts').notNull().default(0),
  lastError: text('last_error'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, table => ({
  dueIdx: index('donation_reminders_due_idx').on(table.status, table.scheduledAt),
  emailIdx: index('donation_reminders_email_idx').on(table.email),
}))

export const reportStatusEnum = pgEnum('report_status', [
  'submitted',
  'under_review',
  'resolved',
])

export const reportNotificationStatusEnum = pgEnum('report_notification_status', [
  'pending', // stored, internal email not yet confirmed sent
  'sent',    // internal notification email delivered via Resend
  'failed',  // stored, but the internal email could not be sent
])

/* One row per "report a problem" submission. The report is persisted FIRST,
   then the internal notification email is attempted — so a Resend failure
   never loses the stored report (notificationStatus records that outcome). */
export const problemReports = pgTable('problem_reports', {
  id: uuid('id').primaryKey().defaultRandom(),
  referenceId: text('reference_id').notNull().unique(),
  name: text('name'),
  email: text('email'),
  category: text('category'),
  description: text('description').notNull(),
  status: reportStatusEnum('status').notNull().default('submitted'),
  notificationStatus: reportNotificationStatusEnum('notification_status').notNull().default('pending'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, table => ({
  statusIdx: index('problem_reports_status_idx').on(table.status),
}))

/* Enforces single-use for Stripe Billing Portal management links. Each emailed
   link's token carries a unique `jti`; redeeming it inserts that jti here. The
   PRIMARY KEY makes the insert atomic — two concurrent redemptions of the same
   link can't both succeed. Only the opaque jti + timestamps are stored, never
   the token itself. `expiresAt` mirrors the token's own 15-minute expiry so
   rows can be pruned later without parsing tokens. */
export const portalLinkRedemptions = pgTable('portal_link_redemptions', {
  jti: text('jti').primaryKey(),
  redeemedAt: timestamp('redeemed_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
})

/* ── Gated application portals (Scholars, Network) ──────────────────────
   Same account-less flow as the Research application (emailed one-time code,
   resumable draft), shared by every program through a `program` column. The
   draft's answers live in JSONB until final submit, which writes the permanent
   submissions + form-specific rows exactly as the original one-page forms did. */
export const portalDraftStatusEnum = pgEnum('portal_draft_status', ['draft', 'submitted'])

export const portalDrafts = pgTable('portal_drafts', {
  id: uuid('id').primaryKey().defaultRandom(),
  program: text('program').notNull(),
  email: text('email').notNull(),
  answers: jsonb('answers').notNull().default({}),
  currentStep: integer('current_step').notNull().default(0),
  status: portalDraftStatusEnum('status').notNull().default('draft'),
  submissionId: uuid('submission_id').references(() => submissions.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, table => ({
  programEmailUnique: uniqueIndex('portal_drafts_program_email_uq').on(table.program, table.email),
  statusIdx: index('portal_drafts_status_idx').on(table.status),
}))

export const portalCodes = pgTable('portal_codes', {
  id: uuid('id').primaryKey().defaultRandom(),
  program: text('program').notNull(),
  email: text('email').notNull(),
  codeHash: text('code_hash').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  attempts: integer('attempts').notNull().default(0),
  consumedAt: timestamp('consumed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, table => ({
  programEmailIdx: index('portal_codes_program_email_idx').on(table.program, table.email),
}))
