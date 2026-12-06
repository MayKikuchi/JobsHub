import Container from '@mui/material/Container'
import type { ReactNode } from 'react'

// Shared page layout: centered, readable width, consistent vertical spacing.
export function PageContainer({ children }: { children: ReactNode }) {
  return (
    <Container component="main" maxWidth="sm" sx={{ py: 8 }}>
      {children}
    </Container>
  )
}
