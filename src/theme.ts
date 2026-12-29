import { createTheme, type MantineColorsTuple } from '@mantine/core';

// Restrained slate/ink-blue accent (single accent color across the entire app).
const accentBlue: MantineColorsTuple = [
  '#eef2ff',
  '#e0e7ff',
  '#c7d2fe',
  '#a5b4fc',
  '#60a5fa',
  '#3b82f6',
  '#2563eb',
  '#1d4ed8',
  '#1e40af',
  '#1e3a8a',
];

export const theme = createTheme({
  primaryColor: 'accent',
  primaryShade: 8,
  colors: {
    accent: accentBlue,
  },
  fontFamily: 'var(--font-geist), ui-sans-serif, system-ui, -apple-system, sans-serif',
  fontFamilyMonospace: 'var(--font-geist), ui-monospace, monospace',
  headings: {
    fontFamily: 'var(--font-geist), ui-sans-serif, system-ui, -apple-system, sans-serif',
    fontWeight: '600',
    sizes: {
      h1: { fontSize: '1.375rem', lineHeight: '1.3' },
      h2: { fontSize: '1.125rem', lineHeight: '1.35' },
      h3: { fontSize: '1rem', lineHeight: '1.4' },
    },
  },
  defaultRadius: 'sm',
  radius: {
    xs: '2px',
    sm: '4px',
    md: '6px',
    lg: '6px',
    xl: '6px',
  },
  spacing: {
    xs: '8px',
    sm: '8px',
    md: '16px',
    lg: '24px',
    xl: '32px',
  },
  shadows: {
    xs: 'none',
    sm: 'none',
    md: 'none',
    lg: 'none',
    xl: 'none',
  },
  focusRing: 'auto',
  cursorType: 'pointer',
  components: {
    Button: {
      defaultProps: {
        radius: 'sm',
      },
      styles: {
        root: {
          fontWeight: 500,
          boxShadow: 'none',
        },
      },
    },
    TextInput: {
      defaultProps: { radius: 'sm' },
      styles: {
        label: {
          fontSize: '0.8125rem',
          fontWeight: 500,
          color: '#171717',
          marginBottom: '6px',
        },
        input: {
          borderColor: '#d4d4d4',
          backgroundColor: '#ffffff',
          color: '#111111',
        },
      },
    },
    PasswordInput: {
      defaultProps: { radius: 'sm' },
      styles: {
        label: {
          fontSize: '0.8125rem',
          fontWeight: 500,
          color: '#171717',
          marginBottom: '6px',
        },
        input: {
          borderColor: '#d4d4d4',
          backgroundColor: '#ffffff',
          color: '#111111',
        },
      },
    },
    Textarea: {
      defaultProps: { radius: 'sm' },
      styles: {
        label: {
          fontSize: '0.8125rem',
          fontWeight: 500,
          color: '#171717',
          marginBottom: '6px',
        },
        input: {
          borderColor: '#d4d4d4',
          backgroundColor: '#ffffff',
          color: '#111111',
        },
      },
    },
    NativeSelect: {
      defaultProps: { radius: 'sm' },
      styles: {
        label: {
          fontSize: '0.8125rem',
          fontWeight: 500,
          color: '#171717',
          marginBottom: '6px',
        },
        input: {
          borderColor: '#d4d4d4',
          backgroundColor: '#ffffff',
          color: '#111111',
        },
      },
    },
    Modal: {
      defaultProps: {
        radius: 'sm',
        overlayProps: { backgroundOpacity: 0.28, blur: 0 },
      },
      styles: {
        content: {
          border: '1px solid #e5e5e5',
          boxShadow: 'none',
        },
        title: {
          fontSize: '1rem',
          fontWeight: 600,
          color: '#111111',
        },
        header: {
          borderBottom: '1px solid #e5e5e5',
          padding: '16px 24px',
        },
        body: {
          padding: '24px',
        },
      },
    },
    Notification: {
      styles: {
        root: {
          border: '1px solid #e5e5e5',
          boxShadow: 'none',
          backgroundColor: '#ffffff',
        },
      },
    },
  },
});
