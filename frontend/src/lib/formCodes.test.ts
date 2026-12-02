import { expect, test } from 'vitest'

import { formCode, formControl } from '@/lib/formCodes'

test('learners share one form and employees have their own', () => {
  expect(formCode({ patient_type: 'employee', education_level: null })).toBe('FM-SSA-MDS-8018')
  expect(formCode({ patient_type: 'student', education_level: 'basic_education' })).toBe(
    'FM-SSA-MDS-8008',
  )
  expect(formCode({ patient_type: 'student', education_level: 'college' })).toBe('FM-SSA-MDS-8008')
  expect(formCode({ patient_type: 'student', education_level: null })).toBe('FM-SSA-MDS-8008')
})

test('an employee keeps the employee form whatever level is left over', () => {
  expect(formCode({ patient_type: 'employee', education_level: 'basic_education' })).toBe(
    'FM-SSA-MDS-8018',
  )
})

test('an Others patient shows a placeholder code until the clinic issues one', () => {
  expect(formCode({ patient_type: 'other', education_level: null })).toBe('FM-SSA-MDS-XXXX')
})

test('the revised record forms are revision 1; the others are still the first issue', () => {
  expect(formControl('FM-SSA-MDS-8018')).toEqual({
    revision: '1',
    effectivityDate: 'November 17, 2026',
  })
  // The learners' form has no effectivity date yet.
  expect(formControl('FM-SSA-MDS-8008')).toEqual({ revision: '1', effectivityDate: '' })
  expect(formControl('FM-SSA-MDS-8033')).toEqual({ revision: '0', effectivityDate: 'May 1, 2025' })
})
