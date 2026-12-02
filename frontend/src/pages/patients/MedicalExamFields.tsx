// The baseline examination on the patient form: what the medical record forms ask after the
// patient's details. Learners (FM-SSA-MDS-8008) answer the past and family medical history;
// employees (FM-SSA-MDS-8018) the OB-GYN history, with remarks and recommendations.

import type { PatientType, Sex } from '@/api/types'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import {
  BODY_SYSTEMS,
  PAST_ILLNESSES,
  type ExamValues,
  type YesNo,
} from '@/pages/patients/medicalExam'
import type { ExamFieldId, PatientErrors } from '@/pages/patients/patientValues'

type ExamKey = keyof ExamValues
type YesNoKey = { [Key in ExamKey]: ExamValues[Key] extends YesNo ? Key : never }[ExamKey]

type MedicalExamFieldsProps = {
  exam: ExamValues
  patientType: PatientType
  sex: Sex | ''
  errors: PatientErrors
  /** The latest day an examination can be dated, "2026-12-03". */
  today: string
  onChange: (patch: Partial<ExamValues>) => void
}

export function MedicalExamFields({
  exam,
  patientType,
  sex,
  errors,
  today,
  onChange,
}: MedicalExamFieldsProps) {
  const isStudent = patientType === 'student'

  /** A one-line answer, such as the finding for one body system. */
  function line(
    name: ExamKey,
    label: string,
    options: { type?: string; inputMode?: 'decimal'; max?: string; unit?: string } = {},
  ) {
    const id: ExamFieldId = `exam_${name}`
    const { unit, ...inputProps } = options
    return (
      <Field data-invalid={errors[id] ? true : undefined}>
        <FieldLabel htmlFor={id}>
          {label}
          {unit ? <span className="font-normal text-muted-foreground">({unit})</span> : null}
        </FieldLabel>
        <Input
          id={id}
          name={id}
          autoComplete="off"
          aria-invalid={errors[id] ? true : undefined}
          aria-describedby={errors[id] ? `${id}-error` : undefined}
          value={exam[name]}
          onChange={(event) => onChange({ [name]: event.target.value })}
          {...inputProps}
        />
        {errors[id] ? <FieldError id={`${id}-error`}>{errors[id]}</FieldError> : null}
      </Field>
    )
  }

  function area(name: ExamKey, label: string, placeholder?: string) {
    const id: ExamFieldId = `exam_${name}`
    return (
      <Field>
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        <Textarea
          id={id}
          name={id}
          rows={2}
          autoComplete="off"
          placeholder={placeholder}
          value={exam[name]}
          onChange={(event) => onChange({ [name]: event.target.value })}
        />
      </Field>
    )
  }

  /** A yes/no question. Choosing the answer again clears it, back to not answered. */
  function yesNo(name: YesNoKey, label: string) {
    const labelId = `exam_${name}-label`
    return (
      <div className="flex items-center justify-between gap-3">
        <span id={labelId} className="text-sm">
          {label}
        </span>
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          aria-labelledby={labelId}
          value={exam[name]}
          onValueChange={(answer) => onChange({ [name]: answer as YesNo })}
        >
          <ToggleGroupItem value="yes" className="px-3">
            Yes
          </ToggleGroupItem>
          <ToggleGroupItem value="no" className="px-3">
            No
          </ToggleGroupItem>
        </ToggleGroup>
      </div>
    )
  }

  return (
    <>
      <FieldSet>
        <FieldLegend>Physical examination</FieldLegend>
        <FieldDescription>
          The baseline examination of the medical record form. Leave out what was not examined.
        </FieldDescription>
        <div className="grid gap-4 sm:grid-cols-3">
          {line('examined_on', 'Date examined', { type: 'date', max: today })}
          <div className="sm:col-span-2">{line('examined_by', 'Examined by')}</div>
          {line('height_cm', 'Height', { inputMode: 'decimal', unit: 'cm' })}
          {line('weight_kg', 'Weight', { inputMode: 'decimal', unit: 'kg' })}
          {/* The learners' form takes no temperature; the employees' form does. */}
          {isStudent
            ? null
            : line('temperature_c', 'Temperature', { inputMode: 'decimal', unit: '°C' })}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {BODY_SYSTEMS.map((system) => (
            <div key={system.name}>{line(system.name, system.label)}</div>
          ))}
          {isStudent ? null : (
            <div className="sm:col-span-2">{area('other_findings', 'Other findings')}</div>
          )}
        </div>
      </FieldSet>

      {isStudent ? (
        <div className="grid gap-8 lg:grid-cols-2">
          <FieldSet>
            <FieldLegend>Past medical history</FieldLegend>
            <div className="flex flex-col gap-2.5">
              {yesNo('previous_hospitalization', 'Previous hospitalization')}
              {exam.previous_hospitalization === 'yes'
                ? line('hospitalization_details', 'Reason and date')
                : null}
              {yesNo('has_allergies', 'Allergies (listed under Medical information)')}
              {PAST_ILLNESSES.map((illness) => (
                <div key={illness.name}>{yesNo(illness.name, illness.label)}</div>
              ))}
              {yesNo('other_systemic_disease', 'Other systemic disease diagnosed')}
              {exam.other_systemic_disease === 'yes'
                ? line('systemic_disease_diagnosis', 'Diagnosis')
                : null}
            </div>
          </FieldSet>
          <FieldSet>
            <FieldLegend>Family medical history</FieldLegend>
            <div className="flex flex-col gap-2.5">
              {yesNo('family_diabetes', 'Diabetes')}
              {yesNo('family_hypertension', 'Hypertension')}
              {line('family_others', 'Others')}
            </div>
          </FieldSet>
        </div>
      ) : (
        <FieldSet>
          <FieldLegend>History and recommendations</FieldLegend>
          <div className="grid gap-4">
            {patientType === 'employee' && sex !== 'male'
              ? area('obgyn_history', 'Obstetric and gynecology history', 'e.g. G2P2 (2002), LMP…')
              : null}
            {area('remarks', 'Remarks')}
            {area('recommendations', 'Recommendations')}
          </div>
        </FieldSet>
      )}
    </>
  )
}
