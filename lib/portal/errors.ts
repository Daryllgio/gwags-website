/* The portal APIs answer in English. In French mode the pages pass server
   messages through here so applicants never see an English error. Anything
   not listed falls back to the page's generic French error. */
const FR: Record<string, string> = {
  'A code was just sent. Please wait a moment.': 'Un code vient d’être envoyé. Veuillez patienter un instant.',
  'A valid recommender name and email are required.': 'Le nom et une adresse e-mail valide du référent sont requis.',
  'Applications are not currently open.': 'Les candidatures ne sont pas ouvertes actuellement.',
  'Could not email the recommender. Please try again.': 'Impossible d’envoyer l’e-mail au référent. Veuillez réessayer.',
  'Could not send the code. Please try again.': 'Impossible d’envoyer le code. Veuillez réessayer.',
  'Eligibility is not confirmed.': 'L’admissibilité n’est pas confirmée.',
  'Failed to submit application.': 'La soumission de la candidature a échoué. Veuillez réessayer.',
  'Invalid code.': 'Code invalide.',
  'Invalid email address.': 'Adresse e-mail invalide.',
  'Invalid request.': 'Requête invalide.',
  'No application found.': 'Aucune candidature trouvée.',
  'Not authenticated.': 'Votre session a expiré. Veuillez actualiser la page et vous reconnecter.',
  'Please choose a file to upload.': 'Veuillez choisir un fichier à téléverser.',
  'Please choose a file.': 'Veuillez choisir un fichier.',
  'Some steps are incomplete.': 'Certaines étapes sont incomplètes.',
  'The application deadline has passed.': 'La date limite de candidature est dépassée.',
  'That code is not correct.': 'Ce code est incorrect.',
  'This application has already been submitted.': 'Cette candidature a déjà été soumise.',
  'This code has expired. Request a new one.': 'Ce code a expiré. Demandez-en un nouveau.',
  'This link is invalid or has expired.': 'Ce lien est invalide ou a expiré.',
  'This link is no longer valid.': 'Ce lien n’est plus valide.',
  'This link is not active.': 'Ce lien n’est pas actif.',
  'This page is too large to save.': 'Cette page est trop volumineuse pour être enregistrée.',
  'This step is locked. Complete the earlier steps first.': 'Cette étape est verrouillée. Complétez d’abord les étapes précédentes.',
  'Too many attempts. Request a new code.': 'Trop de tentatives. Demandez un nouveau code.',
  'Too many requests. Please try again later.': 'Trop de requêtes. Veuillez réessayer plus tard.',
  'File type not permitted.': 'Type de fichier non autorisé.',
}

export function localizeError(message: string | undefined, lang: string, fallback: string): string {
  if (!message) return fallback
  if (lang !== 'fr') return message
  if (FR[message]) return FR[message]
  const size = message.match(/^File exceeds the (\d+)MB limit\.$/)
  if (size) return `Le fichier dépasse la limite de ${size[1]} Mo.`
  // Already French (the portal code route answers in the applicant's language).
  if (/[à-ÿ]/.test(message)) return message
  return fallback
}
