import { expect, test } from 'vitest'

import {
  emptyExam,
  examRequest,
  examValues,
  sameExam,
  validateExam,
} from '@/pages/patients/medicalExam'
import { patientChanges, patientValues } from '@/pages/patients/patientValues'
import { patientRecord } from '@/test/patientFixture'

const TODAY = new Date(2026, 11, 3)

test('an examination with nothing answered is sent as null', () => {
  expect(examRequest(emptyExam())).toBeNull()
  expect(examRequest({ ...emptyExam(), heent: '   ' })).toBeNull()
})

test('only the answered items are sent, numbers as numbers and yes/no as true/false', () => {
  const values = {
    ...emptyExam(),
    examined_on: '2026-11-20',
    height_cm: ' 158 ',
    lungs: ' Clear ',
    asthma: 'yes' as const,
    diabetes: 'no' as const,
  }
  expect(examRequest(values)).toEqual({
    examined_on: '2026-11-20',
    height_cm: 158,
    lungs: 'Clear',
    asthma: true,
    diabetes: false,
  })
})

test('a saved examination comes back to the same answers', () => {
  const saved = { weight_kg: 49.5, skin: 'Normal', has_allergies: false, asthma: true }
  const values = examValues(saved)
  expect(values.weight_kg).toBe('49.5')
  expect(values.has_allergies).toBe('no')
  expect(values.asthma).toBe('yes')
  expect(values.diabetes).toBe('')
  expect(examRequest(values)).toEqual(saved)
})

test('flags readings out of range, text that is not a number and a future date', () => {
  const errors = validateExam(
    {
      ...emptyExam(),
      examined_on: '2026-12-04',
      height_cm: 'tall',
      temperature_c: '45',
      weight_kg: '60',
    },
    TODAY,
  )
  expect(errors).toEqual({
    examined_on: 'The examination date cannot be in the future.',
    height_cm: 'Enter the height as a number.',
    temperature_c: 'Check the temperature: it should be between 34 and 43 °C.',
  })
})

test('two examinations are the same whatever order their items are in', () => {
  expect(sameExam({ heent: 'Normal', asthma: true }, { asthma: true, heent: 'Normal' })).toBe(true)
  expect(sameExam(null, {})).toBe(true)
  expect(sameExam({ asthma: true }, { asthma: false })).toBe(false)
})

test('a correction sends the examination only when an answer in it changed', () => {
  const patient = patientRecord({ medical_exam: { neck: 'Normal', asthma: true } })
  const unchanged = patientValues(patient)
  expect(patientChanges(patient, unchanged)).not.toHaveProperty('medical_exam')

  const corrected = { ...unchanged, exam: { ...unchanged.exam, asthma: 'no' as const } }
  expect(patientChanges(patient, corrected)).toEqual({
    medical_exam: { neck: 'Normal', asthma: false },
  })
})
