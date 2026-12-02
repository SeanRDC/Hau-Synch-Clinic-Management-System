// The baseline examination on the patient record: what the medical record form holds.

import type { ReactNode } from 'react'

import type { Patient } from '@/api/types'
import { SectionCard } from '@/components/SectionCard'
import { parseDay } from '@/lib/format'
import { BODY_SYSTEMS, PAST_ILLNESSES } from '@/pages/patients/medicalExam'

function Item({ label, children }: { label: string; children: ReactNode }) {
  const isEmpty = children === null || children === undefined || children === ''
  return (
    <div className="min-w-0">
      <dt className="text-[13px] text-muted-foreground">{label}</dt>
      <dd className="text-[15px] break-words whitespace-pre-line">
        {isEmpty ? <span className="text-muted-foreground">—</span> : children}
      </dd>
    </div>
  )
}

/** "Yes", "No" or nothing; a yes may say more, such as the reason and date. */
function answer(value: boolean | null | undefined, detail?: string | null): string | null {
  if (value === true) return detail ? `Yes – ${detail}` : 'Yes'
  if (value === false) return 'No'
  return null
}

function measures(exam: NonNullable<Patient['medical_exam']>): string | null {
  const parts = [
    exam.height_cm != null ? `${exam.height_cm} cm` : null,
    exam.weight_kg != null ? `${exam.weight_kg} kg` : null,
    exam.temperature_c != null ? `${exam.temperature_c} °C` : null,
  ].filter(Boolean)
  return parts.length > 0 ? parts.join(' · ') : null
}

export function MedicalExamCard({ patient }: { patient: Patient }) {
  const exam = patient.medical_exam
  const isStudent = patient.patient_type === 'student'

  if (!exam) {
    return (
      <SectionCard title="Medical examination">
        <p className="px-4 py-5 text-sm text-muted-foreground">
          The baseline examination of the medical record form has not been recorded. Use Edit record
          to fill it in.
        </p>
      </SectionCard>
    )
  }

  const examinedOn = exam.examined_on
    ? parseDay(exam.examined_on).toLocaleDateString('en-US', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : null
  // Of the illnesses asked about, those answered yes, then those answered no.
  const illnessesWith = (value: boolean) =>
    PAST_ILLNESSES.filter((illness) => exam[illness.name] === value)
      .map((illness) => illness.label)
      .join(', ')

  return (
    <SectionCard title="Medical examination">
      <dl className="grid gap-x-4 gap-y-4 p-4 sm:grid-cols-3">
        <Item label="Date examined">{examinedOn}</Item>
        <Item label="Examined by">{exam.examined_by}</Item>
        <Item label="Height, weight and temperature">{measures(exam)}</Item>
        {BODY_SYSTEMS.map((system) => (
          <Item key={system.name} label={system.label}>
            {exam[system.name]}
          </Item>
        ))}
        {exam.other_findings ? (
          <div className="sm:col-span-3">
            <Item label="Other findings">{exam.other_findings}</Item>
          </div>
        ) : null}
      </dl>

      {isStudent ? (
        <dl className="grid gap-x-4 gap-y-4 border-t p-4 sm:grid-cols-3">
          <Item label="Previous hospitalization">
            {answer(exam.previous_hospitalization, exam.hospitalization_details)}
          </Item>
          <Item label="Allergies">{answer(exam.has_allergies, patient.allergies)}</Item>
          <Item label="Other systemic disease">
            {answer(exam.other_systemic_disease, exam.systemic_disease_diagnosis)}
          </Item>
          <Item label="Past illnesses: yes">{illnessesWith(true)}</Item>
          <Item label="Past illnesses: no">{illnessesWith(false)}</Item>
          <Item label="Family history">
            {[
              exam.family_diabetes === true ? 'Diabetes' : null,
              exam.family_hypertension === true ? 'Hypertension' : null,
              exam.family_others,
            ]
              .filter(Boolean)
              .join(', ') ||
              (exam.family_diabetes === false && exam.family_hypertension === false
                ? 'None reported'
                : null)}
          </Item>
        </dl>
      ) : (
        <dl className="grid gap-x-4 gap-y-4 border-t p-4 sm:grid-cols-3">
          {patient.patient_type === 'employee' ? (
            <Item label="Obstetric and gynecology history">{exam.obgyn_history}</Item>
          ) : null}
          <Item label="Remarks">{exam.remarks}</Item>
          <Item label="Recommendations">{exam.recommendations}</Item>
        </dl>
      )}
    </SectionCard>
  )
}
