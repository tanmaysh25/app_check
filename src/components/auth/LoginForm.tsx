'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { Anchor, Button, PasswordInput, Stack, Text, TextInput, Title } from '@mantine/core';
import { useForm } from '@mantine/form';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { loginSchema } from '@/lib/validation/auth';

export function LoginForm() {
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitLockRef = useRef(false);

  const form = useForm({
    initialValues: {
      email: '',
      password: '',
    },
    validate: (values) => {
      const result = loginSchema.safeParse(values);
      if (result.success) return {};
      const errors: Record<string, string> = {};
      for (const issue of result.error.issues) {
        const key = String(issue.path[0] ?? '');
        if (key && !errors[key]) {
          errors[key] = issue.message;
        }
      }
      return errors;
    },
  });

  const handleSubmit = form.onSubmit(async (values) => {
    if (submitLockRef.current) return;
    submitLockRef.current = true;
    setIsSubmitting(true);
    setFormError(null);

    try {
      const parsed = loginSchema.safeParse(values);
      if (!parsed.success) {
        setFormError('Please check your email and password.');
        return;
      }

      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: parsed.data.email,
        password: parsed.data.password,
      });

      if (error) {
        const message = error.message.toLowerCase();
        if (message.includes('invalid login credentials') || error.code === 'invalid_credentials') {
          setFormError('Invalid email or password.');
        } else {
          setFormError(error.message || 'Unable to sign in. Please try again.');
        }
        return;
      }

      window.location.replace('/dashboard');
    } catch {
      setFormError('Unable to reach the authentication service. Please try again.');
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  });

  return (
    <main className="tf-auth-shell">
      <div className="tf-auth-card">
        <Stack gap="lg">
          <div>
            <Text size="sm" fw={600} c="#111111" mb={8} style={{ letterSpacing: '-0.02em' }}>
              TaskFlow
            </Text>
            <Title order={1}>Sign in</Title>
          </div>

          <form onSubmit={handleSubmit} noValidate>
            <Stack gap="md">
              {formError && (
                <div
                  role="alert"
                  style={{
                    border: '1px solid #fecaca',
                    backgroundColor: '#fef2f2',
                    color: '#991b1b',
                    borderRadius: '4px',
                    padding: '10px 12px',
                    fontSize: '0.8125rem',
                  }}
                >
                  {formError}
                </div>
              )}

              <TextInput
                label="Email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                disabled={isSubmitting}
                required
                {...form.getInputProps('email')}
              />

              <PasswordInput
                label="Password"
                autoComplete="current-password"
                placeholder="Enter your password"
                disabled={isSubmitting}
                required
                {...form.getInputProps('password')}
              />

              <Button type="submit" fullWidth loading={isSubmitting} disabled={isSubmitting}>
                Sign in
              </Button>
            </Stack>
          </form>

          <Text size="sm" c="dimmed" ta="center">
            No account?{' '}
            <Anchor component={Link} href="/register" size="sm" fw={500} c="#1e40af">
              Create one
            </Anchor>
          </Text>
        </Stack>
      </div>
    </main>
  );
}
