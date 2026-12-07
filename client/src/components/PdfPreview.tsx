import Box from '@mui/material/Box'

// Inline PDF preview using the browser's built-in viewer.
export function PdfPreview({ src, title }: { src: string; title: string }) {
  return (
    <Box
      component="iframe"
      src={src}
      title={title}
      sx={{ width: '100%', height: 720, border: 1, borderColor: 'divider', borderRadius: 1, bgcolor: 'background.paper' }}
    />
  )
}
