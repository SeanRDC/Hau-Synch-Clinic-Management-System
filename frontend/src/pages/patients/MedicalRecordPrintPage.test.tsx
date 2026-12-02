// The printable medical record forms: FM-SSA-MDS-8008 (learners) and 8018 (employees).

import { screen, within } from '@testing-library/react'
import { Route, Routes } from 'react-router'
import { expect, test } from 'vitest'

import { MedicalRecordPrintPage } from '@/pages/patients/MedicalRecordPrintPage'
import { nurse } from '@/test/fixtures'
import { patientRecord } from '@/test/patientFixture'
import { renderApp } from '@/test/render'
import { fakeServer } from '@/test/server'
import { visitRecord } from '@/test/visitFixture'

function renderPrint() {
  return renderApp(
    <Routes>
      <Route path="/print/patients/:patientId" element={<MedicalRecordPrintPage />} />
    </Routes>,
    { user: nurse, route: '/print/patients/1' },
  )
}

const page = (items: unknown[]) => ({ items, total: items.length, page: 1, page_size: 200 })

test("lays a learner's record out on FM-SSA-MDS-8008 with the history ticked", async () => {
  fakeServer({
    'GET /patients/1': patientRecord({
      education_level: 'college',
      medical_exam: {
        height_cm: 156,
        heent: 'Normal',
        previous_hospitalization: true,
        hospitalization_details: 'Asthma attack, March 2024',
        asthma: true,
        family_hypertension: false,
      },
    }),
  })
  renderPrint()

  const form = within(await screen.findByRole('article', { name: "Learner's medical record" }))
  expect(form.getByText('FM-SSA-MDS-8008')).toBeInTheDocument()
  expect(form.getByText('Revision: 1')).toBeInTheDocument()
  expect(form.getByText(/baseline learner health records/)).toBeInTheDocument()
  expect(form.getByText('20221187')).toBeInTheDocument()
  expect(form.getByText('156 cm')).toBeInTheDocument()
  expect(form.getByText('Normal')).toBeInTheDocument()
  expect(form.getByText('Asthma attack, March 2024')).toBeInTheDocument()
  expect(form.getByText('Asthma:').parentElement).toHaveTextContent('(✓) Yes')
})

test("prints an employee's record on FM-SSA-MDS-8018 with the consultation log", async () => {
  fakeServer({
    'GET /patients/1': patientRecord({
      patient_type: 'employee',
      education_level: null,
      civil_status: 'Married',
      nature_of_work: 'Office work',
      medical_exam: { obgyn_history: 'G2P2', remarks: 'Fit to work', examined_by: 'Dr. Lim' },
    }),
    'GET /patients/1/visits': page([
      visitRecord({ id: 2, visit_date: '2026-11-02', complaint: 'Headache', status: 'completed' }),
      visitRecord({ id: 3, visit_date: '2026-11-01', complaint: 'Cough', status: 'cancelled' }),
    ]),
  })
  renderPrint()

  const form = within(await screen.findByRole('article', { name: "Employee's medical record" }))
  expect(form.getByText('FM-SSA-MDS-8018')).toBeInTheDocument()
  expect(form.getByText('Effectivity Date: November 17, 2026')).toBeInTheDocument()
  expect(form.getByText('Married')).toBeInTheDocument()
  expect(form.getByText('G2P2')).toBeInTheDocument()
  expect(form.getByText('Dr. Lim')).toBeInTheDocument()

  const log = within(screen.getByRole('article', { name: 'Consultation log' }))
  expect(log.getByText('Headache')).toBeInTheDocument()
  expect(log.getByText(/BP 110\/70/)).toBeInTheDocument()
  expect(log.getByText(/Salbutamol 2 mg × 2/)).toBeInTheDocument()
  // A cancelled visit did not take place.
  expect(log.queryByText('Cough')).not.toBeInTheDocument()
})

test('an Others patient has no form to print yet', async () => {
  fakeServer({ 'GET /patients/1': patientRecord({ patient_type: 'other' }) })
  renderPrint()
  expect(
    await screen.findByText('The clinic has no medical record form for Others patients yet.'),
  ).toBeInTheDocument()
})
