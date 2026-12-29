'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { Anchor, Button, PasswordInput, Stack, Text, TextInput, Title } from '@mantine/core';
import { useForm } from '@mantine/form';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { registerSchema } from '@/lib/validation/auth';

export function RegisterForm() {
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitLockRef = useRef(false);

  const form = useForm({
    initialValues: {
      fullName: '',
      email: '',
      password: '',
      confirmPassword: '',
    },
    validate: (values) => {
      const result = registerSchema.safeParse(values);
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
      const parsed = registerSchema.safeParse(values);
      if (!parsed.success) {
        setFormError('Please review the highlighted fields.');
        return;
      }

      const supabase = createSupabaseBrowserClient();
      const { data, error } = await supabase.auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: {
          data: {
            full_name: parsed.data.fullName,
          },
        },
      });

      if (error) {
        const message = error.message.toLowerCase();
        if (
          error.code === 'user_already_exists' ||
          message.includes('already registered') ||
          message.includes('already exists')
        ) {
          setFormError('An account with this email already exists.');
        } else {
          setFormError(error.message || 'Unable to create account. Please try again.');
        }
        return;
      }

      // Supabase returns an empty identities array if the email already exists in some configs.
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        setFormError('An account with this email already exists.');
        return;
      }

      if (!data.session) {
        setFormError(
          'Account created, but no active session was returned. Please sign in after confirming email confirmation is disabled.',
        );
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
            <Title order={1}>Create account</Title>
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
                label="Full name"
                autoComplete="name"
                placeholder="Jane Doe"
                disabled={isSubmitting}
                required
                {...form.getInputProps('fullName')}
              />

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
                autoComplete="new-password"
                placeholder="At least 8 characters"
                disabled={isSubmitting}
                required
                {...form.getInputProps('password')}
              />

              <PasswordInput
                label="Confirm password"
                autoComplete="new-password"
                placeholder="Re-enter your password"
                disabled={isSubmitting}
                required
                {...form.getInputProps('confirmPassword')}
              />

              <Button type="submit" fullWidth loading={isSubmitting} disabled={isSubmitting}>
                Create account
              </Button>
            </Stack>
          </form>

          <Text size="sm" c="dimmed" ta="center">
            Already have an account?{' '}
            <Anchor component={Link} href="/login" size="sm" fw={500} c="#1e40af">
              Sign in
            </Anchor>
          </Text>
        </Stack>
      </div>
    </main>
  );
}
