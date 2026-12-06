import { createTheme } from '@mui/material/styles'

// "Olive garden feast" palette: https://coolors.co/palette/606c38-283618-fefae0-dda15e-bc6c25
// This is the ONLY place hex colors belong; components use theme colors (e.g. "primary.dark").
// Contrast (WCAG AA, 4.5:1 for normal text) decided the mapping:
//   white on #606C38 = 5.7:1 ✅ · white on #DDA15E = 2.3:1 ❌ → dark text on #DDA15E = 5.7:1 ✅
export const theme = createTheme({
  palette: {
    primary: {
      main: '#606C38', // dark moss green
      dark: '#283618', // Pakistan green
      contrastText: '#FFFFFF',
    },
    secondary: {
      main: '#DDA15E', // earth yellow
      dark: '#BC6C25', // tiger's eye
      contrastText: '#283618',
    },
    background: {
      default: '#FEFAE0', // cornsilk
      paper: '#FFFFFF',
    },
    text: {
      primary: '#283618',
    },
    // error: MUI's default red. The palette has no red, and reusing tiger's eye
    // for errors would be confused with normal accents.
  },
})
