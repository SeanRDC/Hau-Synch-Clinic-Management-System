// The ISO document codes of the clinic's forms, with the revision and effectivity date each
// carries in its document control box.

import type { EducationLevel, PatientType } from '@/api/types'

/** The learners' medical record, Basic Education and College alike (revision 1). */
export const LEARNER_RECORD_FORM = 'FM-SSA-MDS-8008'
/** The employees' medical record (revision 1). */
export const EMPLOYEE_RECORD_FORM = 'FM-SSA-MDS-8018'
// The clinic has not issued a code for the Others form yet; the Xs mark the placeholder.
const OTHERS_FORM = 'FM-SSA-MDS-XXXX'

/** The medical kit forms: the request (8032) and the dispensary list (8033). */
export const MEDKIT_REQUEST_FORM = 'FM-SSA-MDS-8032'
export const MEDKIT_DISPENSARY_FORM = 'FM-SSA-MDS-8033'

type FormControl = { revision: string; effectivityDate: string }

/** The forms of the first issue, before the medical records were revised. */
const FIRST_ISSUE: FormControl = { revision: '0', effectivityDate: 'May 1, 2025' }

const CONTROL: Record<string, FormControl> = {
  // The revised learners' form leaves its effectivity date blank until the clinic sets it.
  [LEARNER_RECORD_FORM]: { revision: '1', effectivityDate: '' },
  [EMPLOYEE_RECORD_FORM]: { revision: '1', effectivityDate: 'November 17, 2026' },
}

/** The revision and effectivity date printed under a form's code. */
export function formControl(code: string): FormControl {
  return CONTROL[code] ?? FIRST_ISSUE
}

type Filed = {
  patient_type: PatientType
  education_level: EducationLevel | null
}

/** The code of the form a patient's record is filed under. */
export function formCode(patient: Filed): string {
  if (patient.patient_type === 'employee') return EMPLOYEE_RECORD_FORM
  if (patient.patient_type === 'other') return OTHERS_FORM
  return LEARNER_RECORD_FORM
}
