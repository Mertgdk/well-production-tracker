import { MantineProvider } from '@mantine/core'
import { render } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { AuthProvider } from '../auth/AuthContext'

export function renderWithProviders(ui: ReactNode, { route = '/' } = {}) {
  return render(
    <MantineProvider>
      <MemoryRouter initialEntries={[route]}>
        <AuthProvider>{ui}</AuthProvider>
      </MemoryRouter>
    </MantineProvider>,
  )
}
