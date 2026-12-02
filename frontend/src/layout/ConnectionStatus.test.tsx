import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'

import { ConnectionStatus } from '@/layout/ConnectionStatus'
import { LiveContext, type LiveState } from '@/live/liveContext'

function renderStatus(state: LiveState) {
  return render(
    <LiveContext value={state}>
      <ConnectionStatus />
    </LiveContext>,
  )
}

test('shows nothing while the clinic server is connected', () => {
  const { container } = renderStatus({ status: 'connected', latencyMs: 3 })

  expect(container).toBeEmptyDOMElement()
})

test('is only a dot while connecting, with the state named for screen readers', () => {
  renderStatus({ status: 'connecting', latencyMs: null })

  expect(screen.getByRole('status')).toHaveTextContent(/^Connecting to clinic server…$/)
  expect(screen.getByRole('status')).toHaveClass('sr-only')
  // The dot's button points at the details, so keyboard focus reads them too.
  const details = screen.getByRole('tooltip', { hidden: true })
  expect(screen.getByRole('button')).toHaveAttribute('aria-describedby', details.id)
})

test('says so when the server cannot be reached', () => {
  renderStatus({ status: 'offline', latencyMs: null })

  expect(screen.getByRole('status')).toHaveTextContent('Clinic server offline · retrying')
  expect(screen.getByRole('tooltip', { hidden: true })).toHaveTextContent(
    'will not appear until the connection returns',
  )
})
