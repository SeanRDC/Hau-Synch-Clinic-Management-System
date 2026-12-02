// The data privacy notices printed at the top of the clinic's medical record forms, word for word.

import type { PatientType } from '@/api/types'

const PURPOSE: Record<Exclude<PatientType, 'other'>, string> = {
  // FM-SSA-MDS-8008, the learners' medical record.
  student:
    'Holy Angel University (HAU) collects and processes the personal information provided in this form to establish baseline learner health records, monitor physical wellness, facilitate medical clinic care, and ensure appropriate emergency response for Basic Education learners.',
  // FM-SSA-MDS-8018, the employees' medical record.
  employee:
    'Holy Angel University (HAU) collects and processes the personal information provided in this form for conducting physical examinations, recording baseline medical and OB-GYN history, assessing patient fitness, and providing clinical evaluations and health recommendations.',
}

const ACCESS =
  'The information may be accessed by authorized University personnel, offices, or service providers involved in the processing of the transaction and shall be retained and disposed of in accordance with applicable laws and University policies.'

const RIGHTS =
  "As a data subject, you have the right to access, correct, object to processing, or request the erasure of your data. For privacy-related concerns, you may contact the University's Data Protection Officer at"

export const DPO_EMAIL = 'dpo-hau@hau.edu.ph'

export const PRIVACY_ACKNOWLEDGEMENT = 'I have read and understood this Privacy Notice.'

/** The paragraphs of a form's notice; the last ends with the DPO's address. Null for Others. */
export function privacyNotice(type: PatientType): string[] | null {
  if (type === 'other') return null
  return [PURPOSE[type], ACCESS, RIGHTS]
}
