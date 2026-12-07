import Container, { type ContainerProps } from '@mui/material/Container'
import type { ReactNode } from 'react'

// Shared page layout: centered, readable width, consistent vertical spacing.
export function PageContainer({
  children,
  maxWidth = 'sm',
}: {
  children: ReactNode
  maxWidth?: ContainerProps['maxWidth']
}) {
  return (
    <Container component="main" maxWidth={maxWidth} sx={{ py: 6 }}>
      {children}
    </Container>
  )
}
