// The patient's medical record laid out as the clinic's paper form, for printing and signing:
// the learners' record (FM-SSA-MDS-8008) or the employees' record (FM-SSA-MDS-8018), whose
// second page is the consultation log filled from the patient's visits.

import { useQuery } from '@tanstack/react-query'
import { CircleAlertIcon, PrinterIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useParams } from 'react-router'

import { api, ApiError } from '@/api/client'
import type { Patient, VisitListItem, VisitPage } from '@/api/types'
import hauLogo from '@/assets/hau-logo.png'
import { FormCodeBox } from '@/components/FormCodeBox'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { formatBloodPressure } from '@/lib/bloodPressure'
import { humanize, parseDay } from '@/lib/format'
import { BODY_SYSTEMS, PAST_ILLNESSES } from '@/pages/patients/medicalExam'
import { DPO_EMAIL, PRIVACY_ACKNOWLEDGEMENT, privacyNotice } from '@/pages/patients/privacyNotice'
import { usePatient } from '@/pages/patients/usePatients'

type Exam = NonNullable<Patient['medical_exam']>

/** The consultation log has room for this many visits before it runs onto another page. */
const LOG_ROWS = 14

function shortDay(day: string | null | undefined): string {
  if (!day) return ''
  return parseDay(day).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

function unit(value: number | null | undefined, suffix: string): string {
  return value == null ? '' : `${value} ${suffix}`
}

/** A filled-in line of the paper form: the label, then the answer on a rule. */
function Blank({ label, children }: { label: string; children?: ReactNode }) {
  return (
    <p className="flex min-w-0 flex-1 items-end gap-2">
      <span className="shrink-0">{label}:</span>
      <span className="min-h-5 min-w-0 flex-1 border-b border-black px-1">{children}</span>
    </p>
  )
}

/** A finding of the physical examination, on a dotted line as on the form. */
function Finding({ label, children }: { label: string; children?: ReactNode }) {
  return (
    <p className="flex items-end gap-2">
      <span className="shrink-0">{label}:</span>
      <span className="min-h-5 min-w-0 flex-1 border-b border-dotted border-black px-1">
        {children}
      </span>
    </p>
  )
}

/** "( ✓ ) Yes  (   ) No", ticked as answered, or both open when not answered. */
function YesNoMarks({ value }: { value: boolean | null | undefined }) {
  const mark = (on: boolean) => (
    <span className="inline-block w-7 text-center">({on ? '✓' : '  '})</span>
  )
  return (
    <span className="shrink-0 whitespace-nowrap">
      {mark(value === true)} Yes {mark(value === false)} No
    </span>
  )
}

function Box({ checked }: { checked: boolean }) {
  return <span aria-label={checked ? 'checked' : 'not checked'}>{checked ? '☑' : '☐'}</span>
}

function Signature({ label, children }: { label: string; children?: ReactNode }) {
  return (
    <div className="flex w-72 flex-col items-center gap-1">
      <span className="min-h-6 w-full border-b border-black text-center">{children}</span>
      <span className="text-center text-xs">{label}</span>
    </div>
  )
}

function PrivacyBox({ patient }: { patient: Patient }) {
  const notice = privacyNotice(patient.patient_type) ?? []
  return (
    <section className="flex flex-col gap-2 border border-black p-3 text-[12px]">
      <h2 className="font-bold">DATA PRIVACY NOTICE</h2>
      {notice.map((paragraph, index) => (
        <p key={index} className="text-justify">
          {paragraph}
          {index === notice.length - 1 ? (
            <>
              {' '}
              <span className="font-bold text-blue-800 underline">{DPO_EMAIL}</span>.
            </>
          ) : null}
        </p>
      ))}
      <p className="font-bold">
        <Box checked={patient.consent_on_file} /> {PRIVACY_ACKNOWLEDGEMENT} (Required)
      </p>
    </section>
  )
}

function Header({ code, lines }: { code: string; lines: string[] }) {
  return (
    <header className="grid grid-cols-[1fr_auto_1fr] items-start gap-4">
      <span />
      <div className="flex items-center gap-4">
        <img src={hauLogo} alt="" width={72} height={72} className="size-18 object-contain" />
        <div className="text-center font-bold">
          {lines.map((line, index) => (
            <p key={index} className={index === 0 ? 'text-lg uppercase' : 'uppercase'}>
              {line}
            </p>
          ))}
        </div>
      </div>
      <FormCodeBox code={code} className="justify-self-end border-black text-[11px]" />
    </header>
  )
}

function PhysicalExamination({ exam }: { exam: Exam }) {
  return (
    <div className="flex flex-col gap-1">
      {BODY_SYSTEMS.map((system) => (
        <Finding key={system.name} label={system.label}>
          {exam[system.name]}
        </Finding>
      ))}
    </div>
  )
}

/** FM-SSA-MDS-8008: the learners' medical record, Basic Education and College. */
function LearnerRecord({ patient }: { patient: Patient }) {
  const exam: Exam = patient.medical_exam ?? {}
  const level = patient.education_level
  return (
    <article
      aria-label="Learner's medical record"
      className="flex flex-col gap-4 bg-white p-10 text-[13px] text-black shadow-sm print:p-0 print:shadow-none"
    >
      <Header
        code="FM-SSA-MDS-8008"
        lines={['Holy Angel University', 'Angeles City', '', 'Learner’s Medical Record']}
      />
      <PrivacyBox patient={patient} />

      <p className="flex gap-10 pl-8">
        <span>
          <Box checked={level === 'college'} /> College
        </span>
        <span>
          <Box checked={level === 'basic_education'} /> Basic Education
        </span>
      </p>

      <div className="flex flex-col gap-1.5">
        <div className="flex gap-4">
          <div className="flex flex-[3] flex-col">
            <Blank label="Name">
              <span className="grid grid-cols-3">
                <span>{patient.last_name}</span>
                <span>{patient.first_name}</span>
                <span>{patient.middle_name ? `${patient.middle_name.charAt(0)}.` : ''}</span>
              </span>
            </Blank>
            <span className="grid grid-cols-3 pl-12 text-[11px]">
              <span>Surname</span>
              <span>First Name</span>
              <span>Middle Initial</span>
            </span>
          </div>
          <div className="flex-1">
            <Blank label="Student No.">{patient.id_number}</Blank>
          </div>
        </div>
        <div className="flex gap-4">
          <div className="flex flex-[2]">
            <Blank label="Department">{patient.department}</Blank>
          </div>
          <Blank label="Grade/Year and Section">{patient.program_or_position}</Blank>
        </div>
        <div className="flex gap-4">
          <Blank label="Date of Birth">{shortDay(patient.birth_date)}</Blank>
          <Blank label="Gender">{patient.sex ? humanize(patient.sex) : ''}</Blank>
          <Blank label="Wt.">{unit(exam.weight_kg, 'kg')}</Blank>
          <Blank label="Ht.">{unit(exam.height_cm, 'cm')}</Blank>
          <Blank label="Contact No.">{patient.contact_number}</Blank>
        </div>
        <Blank label="Address">{patient.address}</Blank>
        <div className="flex gap-4">
          <div className="flex flex-[2]">
            <Blank label="Name of Guardian">{patient.guardian_name}</Blank>
          </div>
          <Blank label="Contact No.">{patient.guardian_contact}</Blank>
        </div>
      </div>

      <h2 className="text-center font-bold tracking-[0.3em]">PHYSICAL EXAMINATION</h2>
      <PhysicalExamination exam={exam} />

      <div className="grid grid-cols-2 gap-6">
        <section className="flex flex-col gap-1">
          <h2 className="font-bold">PAST MEDICAL HISTORY:</h2>
          <p className="flex justify-between gap-2">
            Previous hospitalization: <YesNoMarks value={exam.previous_hospitalization} />
          </p>
          <Blank label="If yes, please indicate the reason and date">
            {exam.hospitalization_details}
          </Blank>
          <p className="flex justify-between gap-2">
            Allergies: <YesNoMarks value={exam.has_allergies} />
          </p>
          <Blank label="If yes, please specify">
            {exam.has_allergies ? patient.allergies : ''}
          </Blank>
          {PAST_ILLNESSES.map((illness) => (
            <p key={illness.name} className="flex justify-between gap-2">
              {illness.label}: <YesNoMarks value={exam[illness.name]} />
            </p>
          ))}
          <p className="flex justify-between gap-2">
            Previously diagnosed with other systemic disease?
            <YesNoMarks value={exam.other_systemic_disease} />
          </p>
          <Blank label="If yes, please indicate the diagnosis">
            {exam.systemic_disease_diagnosis}
          </Blank>
        </section>
        <section className="flex flex-col gap-1">
          <h2 className="font-bold">FAMILY MEDICAL HISTORY:</h2>
          <p className="flex justify-between gap-2">
            Diabetes: <YesNoMarks value={exam.family_diabetes} />
          </p>
          <p className="flex justify-between gap-2">
            Hypertension: <YesNoMarks value={exam.family_hypertension} />
          </p>
          <Blank label="Others">{exam.family_others}</Blank>
        </section>
      </div>
    </article>
  )
}

/** One visit as a row of the consultation log. */
function logRow(visit: VisitListItem) {
  const vitals = [
    visit.temperature_c != null ? `T ${visit.temperature_c}°C` : null,
    visit.bp_systolic != null
      ? `BP ${formatBloodPressure(visit.bp_systolic, visit.bp_diastolic)}`
      : null,
    visit.pulse_rate != null ? `PR ${visit.pulse_rate}` : null,
    visit.respiratory_rate != null ? `RR ${visit.respiratory_rate}` : null,
    visit.oxygen_saturation != null ? `SpO₂ ${visit.oxygen_saturation}%` : null,
  ].filter(Boolean)
  const medicines = visit.medicines.map((given) => `${given.medicine_name} × ${given.quantity}`)
  return [
    shortDay(visit.visit_date),
    vitals.join(', '),
    visit.complaint,
    visit.consultation_notes ?? '',
    visit.assessment ?? '',
    visit.diagnosis ?? '',
    [visit.treatment, ...medicines].filter(Boolean).join('; '),
  ]
}

const LOG_HEADINGS = [
  'Date',
  'Vital Signs',
  'Chief Complaint',
  'PE Finding',
  'Impression',
  'Diagnostic',
  'Treatment',
]

/** FM-SSA-MDS-8018: the employees' medical record and its consultation log. */
function EmployeeRecord({ patient, visits }: { patient: Patient; visits: VisitListItem[] }) {
  const exam: Exam = patient.medical_exam ?? {}
  const rows = visits.map(logRow)
  const blanks = Math.max(0, LOG_ROWS - rows.length)
  return (
    <>
      <article
        aria-label="Employee's medical record"
        className="flex flex-col gap-4 bg-white p-10 text-[13px] text-black shadow-sm print:p-0 print:shadow-none"
      >
        <Header
          code="FM-SSA-MDS-8018"
          lines={['Holy Angel University', 'Medical Clinic', 'Employees Medical']}
        />
        <PrivacyBox patient={patient} />

        <div className="flex flex-col gap-1.5">
          <Blank label="Name">
            {patient.last_name}, {patient.first_name} {patient.middle_name ?? ''}
          </Blank>
          <Blank label="Address">{patient.address}</Blank>
          <div className="flex gap-4">
            <Blank label="Age">{patient.age ?? ''}</Blank>
            <Blank label="Gender">{patient.sex ? humanize(patient.sex) : ''}</Blank>
            <Blank label="Civil Status">{patient.civil_status}</Blank>
          </div>
          <div className="flex gap-4">
            <Blank label="Nationality">{patient.nationality}</Blank>
            <Blank label="Religion">{patient.religion}</Blank>
            <Blank label="Nature of Work">{patient.nature_of_work}</Blank>
          </div>
          <div className="flex gap-4">
            <Blank label="Height">{unit(exam.height_cm, 'cm')}</Blank>
            <Blank label="Weight">{unit(exam.weight_kg, 'kg')}</Blank>
            <Blank label="Temperature">{unit(exam.temperature_c, '°C')}</Blank>
          </div>
        </div>

        <h2 className="font-bold">PHYSICAL EXAMINATION:</h2>
        <PhysicalExamination exam={exam} />

        <h2 className="font-bold">PHYSICAL EXAMINATION:</h2>
        <p className="min-h-10 border-b border-black whitespace-pre-line">{exam.other_findings}</p>

        <h2 className="font-bold">OBSTETRIC AND GYNECOLOGY HISTORY:</h2>
        <p className="min-h-10 border-b border-black whitespace-pre-line">{exam.obgyn_history}</p>

        <p>Remarks:</p>
        <p className="min-h-5 border-b border-black whitespace-pre-line">{exam.remarks}</p>
        <p>Recommendations:</p>
        <p className="min-h-5 border-b border-black whitespace-pre-line">{exam.recommendations}</p>

        <div className="mt-8 flex justify-between gap-8">
          <Signature label="Signature over Printed Name of Examinee/Date">
            {patient.first_name} {patient.last_name}
          </Signature>
          <Signature label="Signature over Printed Name of Examiner/Date">
            {[exam.examined_by, shortDay(exam.examined_on)].filter(Boolean).join(' / ')}
          </Signature>
        </div>
      </article>

      <article
        aria-label="Consultation log"
        className="mt-6 bg-white p-10 text-[12px] text-black shadow-sm print:mt-0 print:break-before-page print:p-0 print:shadow-none"
      >
        <table className="w-full table-fixed border-collapse border border-black">
          <thead className="bg-neutral-300">
            <tr>
              {LOG_HEADINGS.map((heading) => (
                <th key={heading} scope="col" className="border border-black px-1 py-1.5 uppercase">
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((cells, row) => (
              <tr key={row} className="align-top">
                {cells.map((cell, column) => (
                  <td key={column} className="border-x border-black px-1 py-1.5 break-words">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
            {Array.from({ length: blanks }, (_, row) => (
              <tr key={`blank-${row}`} aria-hidden="true">
                {LOG_HEADINGS.map((heading) => (
                  <td key={heading} className="h-12 border-x border-black" />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </article>
    </>
  )
}

/** Every visit of the patient that took place, oldest first as the log is written. */
function useConsultationLog(patientId: number | null, enabled: boolean) {
  return useQuery({
    queryKey: ['patients', patientId, 'visits', 'log'],
    queryFn: async ({ signal }) => {
      const page = await api<VisitPage>(`/patients/${patientId}/visits`, {
        query: { page: 1, page_size: 200 },
        signal,
      })
      return page.items.filter((visit) => visit.status !== 'cancelled').reverse()
    },
    enabled: enabled && patientId !== null,
  })
}

export function MedicalRecordPrintPage() {
  const { patientId } = useParams()
  const id = /^\d+$/.test(patientId ?? '') ? Number(patientId) : null
  const { data: patient, error, isPending } = usePatient(id)
  const isEmployee = patient?.patient_type === 'employee'
  const log = useConsultationLog(id, isEmployee)

  const failure = error ?? log.error
  if (failure || id === null || patient?.patient_type === 'other') {
    return (
      <Alert variant="destructive" className="m-6 max-w-xl">
        <CircleAlertIcon />
        <AlertTitle>The form could not be prepared</AlertTitle>
        <AlertDescription>
          {failure instanceof ApiError
            ? failure.message
            : patient?.patient_type === 'other'
              ? 'The clinic has no medical record form for Others patients yet.'
              : 'No such patient.'}
        </AlertDescription>
      </Alert>
    )
  }
  if (isPending || !patient || (isEmployee && log.isPending)) {
    return (
      <div role="status" aria-label="Preparing the form" className="m-6">
        <Skeleton className="h-[80vh] max-w-3xl" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-muted/40 py-6 font-sans print:bg-white print:py-0">
      <div className="mx-auto mb-4 flex max-w-[210mm] justify-end px-4 print:hidden">
        <Button onClick={() => window.print()}>
          <PrinterIcon data-icon="inline-start" />
          Print
        </Button>
      </div>
      <div className="mx-auto max-w-[210mm] print:max-w-none">
        {isEmployee ? (
          <EmployeeRecord patient={patient} visits={log.data ?? []} />
        ) : (
          <LearnerRecord patient={patient} />
        )}
      </div>
    </div>
  )
}
