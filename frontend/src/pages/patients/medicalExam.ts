// The baseline examination of the clinic's medical record forms, as the patient form edits it:
// FM-SSA-MDS-8008 (learners) and FM-SSA-MDS-8018 (employees). Starting values, checks, and
// what is sent to the server.

import type { MedicalExam } from '@/api/types'
import { toDayString } from '@/lib/format'

/** A yes/no question of the form. Empty means it was not asked or not answered. */
export type YesNo = 'yes' | 'no' | ''

/** The free-text findings, with the longest value the API accepts (0 = no limit). */
const TEXT_ITEMS = {
  examined_by: 120,
  heent: 500,
  neck: 500,
  lungs: 500,
  abdomen: 500,
  extremities: 500,
  skin: 500,
  other_findings: 0,
  hospitalization_details: 500,
  systemic_disease_diagnosis: 500,
  family_others: 500,
  obgyn_history: 0,
  remarks: 0,
  recommendations: 0,
} as const

/** The measurements: what the form asks for, and the range a reading must fall in. */
const MEASURES = {
  height_cm: { label: 'height', min: 30, max: 250, unit: 'cm' },
  weight_kg: { label: 'weight', min: 1, max: 300, unit: 'kg' },
  temperature_c: { label: 'temperature', min: 34, max: 43, unit: '°C' },
} as const

const YES_NO_ITEMS = [
  'previous_hospitalization',
  'has_allergies',
  'asthma',
  'diabetes',
  'hypertension',
  'heart_disease',
  'bone_fracture',
  'surgical_procedure',
  'convulsion_seizure',
  'other_systemic_disease',
  'family_diabetes',
  'family_hypertension',
] as const

type TextItem = keyof typeof TEXT_ITEMS
type Measure = keyof typeof MEASURES
type YesNoItem = (typeof YES_NO_ITEMS)[number]

const TEXT_NAMES = Object.keys(TEXT_ITEMS) as TextItem[]
const MEASURE_NAMES = Object.keys(MEASURES) as Measure[]

export type ExamValues = Record<TextItem | Measure, string> &
  Record<YesNoItem, YesNo> & {
    /** "2026-11-20", or empty. */
    examined_on: string
  }

export type ExamErrors = Partial<Record<keyof ExamValues, string>>

/** The past medical history of the learners' form, in its order: the illnesses asked about. */
export const PAST_ILLNESSES: { name: YesNoItem; label: string }[] = [
  { name: 'asthma', label: 'Asthma' },
  { name: 'diabetes', label: 'Diabetes' },
  { name: 'hypertension', label: 'Hypertension' },
  { name: 'heart_disease', label: 'Heart disease' },
  { name: 'bone_fracture', label: 'Bone fracture' },
  { name: 'surgical_procedure', label: 'Surgical procedure' },
  { name: 'convulsion_seizure', label: 'Convulsion / seizure' },
]

/** The body systems of the physical examination, as both forms list them. */
export const BODY_SYSTEMS: { name: TextItem; label: string }[] = [
  { name: 'heent', label: 'HEENT' },
  { name: 'neck', label: 'Neck' },
  { name: 'lungs', label: 'Lungs' },
  { name: 'abdomen', label: 'Abdomen' },
  { name: 'extremities', label: 'Extremities' },
  { name: 'skin', label: 'Skin' },
]

export function emptyExam(): ExamValues {
  return {
    ...(Object.fromEntries(TEXT_NAMES.map((name) => [name, ''])) as Record<TextItem, string>),
    ...(Object.fromEntries(MEASURE_NAMES.map((name) => [name, ''])) as Record<Measure, string>),
    ...(Object.fromEntries(YES_NO_ITEMS.map((name) => [name, ''])) as Record<YesNoItem, YesNo>),
    examined_on: '',
  }
}

function toYesNo(answer: boolean | null | undefined): YesNo {
  if (answer === true) return 'yes'
  if (answer === false) return 'no'
  return ''
}

export function examValues(exam: MedicalExam | null | undefined): ExamValues {
  const values = emptyExam()
  if (!exam) return values
  for (const name of TEXT_NAMES) values[name] = exam[name] ?? ''
  for (const name of MEASURE_NAMES) values[name] = exam[name] == null ? '' : String(exam[name])
  for (const name of YES_NO_ITEMS) values[name] = toYesNo(exam[name])
  values.examined_on = exam.examined_on ?? ''
  return values
}

export function validateExam(values: ExamValues, today: Date = new Date()): ExamErrors {
  const errors: ExamErrors = {}
  if (values.examined_on && values.examined_on > toDayString(today)) {
    errors.examined_on = 'The examination date cannot be in the future.'
  }
  for (const name of MEASURE_NAMES) {
    const text = values[name].trim()
    if (!text) continue
    const { label, min, max, unit } = MEASURES[name]
    const reading = Number(text)
    if (!Number.isFinite(reading)) errors[name] = `Enter the ${label} as a number.`
    else if (reading <= min || reading > max) {
      errors[name] = `Check the ${label}: it should be between ${min} and ${max} ${unit}.`
    }
  }
  for (const name of TEXT_NAMES) {
    const limit = TEXT_ITEMS[name]
    if (limit > 0 && values[name].trim().length > limit) {
      errors[name] = `Use ${limit} characters or fewer.`
    }
  }
  return errors
}

/** The examination as the API takes it: answered items only; nothing answered is null. */
export function examRequest(values: ExamValues): MedicalExam | null {
  const exam: Record<string, string | number | boolean> = {}
  if (values.examined_on) exam.examined_on = values.examined_on
  for (const name of TEXT_NAMES) {
    const text = values[name].trim()
    if (text) exam[name] = text
  }
  for (const name of MEASURE_NAMES) {
    const text = values[name].trim()
    if (text) exam[name] = Number(text)
  }
  for (const name of YES_NO_ITEMS) {
    if (values[name]) exam[name] = values[name] === 'yes'
  }
  return Object.keys(exam).length > 0 ? (exam as MedicalExam) : null
}

/** Whether two saved examinations hold the same answers, whatever order their items are in. */
export function sameExam(a: MedicalExam | null | undefined, b: MedicalExam | null | undefined) {
  const answered = (exam: MedicalExam | null | undefined) =>
    Object.entries(exam ?? {})
      .filter(([, value]) => value !== null && value !== undefined)
      .sort(([x], [y]) => x.localeCompare(y))
  return JSON.stringify(answered(a)) === JSON.stringify(answered(b))
}
