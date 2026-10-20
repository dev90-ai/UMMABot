import { Link, router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Icon, InfoNote, Input, ProgressBar, Screen, Text } from '@/components/ui';
import { toAppError } from '@/lib/errors';
import { useAuth } from '@/providers/AuthProvider';
import { colors, radius, spacing } from '@/theme';

function passwordStrength(pw: string) {
  const checks = [pw.length >= 10, /[a-z]/.test(pw), /[A-Z]/.test(pw), /\d/.test(pw), /[^A-Za-z0-9]/.test(pw)];
  const score = checks.filter(Boolean).length + (pw.length >= 14 ? 1 : 0);
  if (!pw) return { value: 0, label: '', color: colors.border };
  if (score <= 2) return { value: 0.25, label: 'Weak', color: colors.danger };
  if (score <= 4) return { value: 0.6, label: 'Fair', color: colors.warning };
  return { value: 1, label: 'Strong', color: colors.success };
}

export default function Register() {
  const { signUp } = useAuth();
  const [form, setForm] = useState({ fullName: '', email: '', studentId: '', password: '', confirmPassword: '' });
  const [accepted, setAccepted] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const strength = useMemo(() => passwordStrength(form.password), [form.password]);

  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async () => {
    setErrors({});
    setFormError(null);
    setLoading(true);
    try {
      const { needsEmailConfirmation } = await signUp({ ...form, acceptTerms: accepted as true });
      if (needsEmailConfirmation) {
        setFormError('Your account was created. Please sign in with your email and password.');
      } else {
        router.replace('/');
      }
    } catch (err) {
      const e = toAppError(err);
      if (e.fieldErrors) setErrors(e.fieldErrors);
      setFormError(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen header="" keyboard contentStyle={{ gap: spacing.xl }}>
      <View style={{ gap: spacing.xs }}>
        <Text variant="display" accessibilityRole="header">
          Create your account
        </Text>
        <Text color="textSecondary">For UMMA University students and staff. We only ask for what we need.</Text>
      </View>

      <View style={styles.form}>
        <Input label="Full name" icon="user" value={form.fullName} onChangeText={set('fullName')} error={errors.fullName} autoComplete="name" textContentType="name" maxLength={80} />
        <Input
          label="University email"
          icon="mail"
          placeholder="53438@students.umma.ac.ke"
          value={form.email}
          onChangeText={set('email')}
          error={errors.email}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          autoComplete="email"
          maxLength={120}
          hint={'Students: 53438@students.umma.ac.ke (your registration number)\nCounsellors & staff: firstname.lastname@umma.ac.ke'}
        />
        <Input
          label="Registration number"
          icon="hash"
          placeholder="e.g. BBIT/2024/53438"
          value={form.studentId}
          onChangeText={set('studentId')}
          error={errors.studentId}
          autoCapitalize="characters"
          hint="Required for students. Staff can leave this blank."
          maxLength={20}
        />
        <View style={{ gap: spacing.sm }}>
          <Input
            label="Password"
            icon="lock"
            value={form.password}
            onChangeText={set('password')}
            error={errors.password}
            secure
            autoComplete="new-password"
            textContentType="newPassword"
            hint="At least 10 characters with upper and lower case, a number and a symbol."
            maxLength={128}
          />
          {form.password ? (
            <View style={styles.strength}>
              <View style={{ flex: 1 }}>
                <ProgressBar value={strength.value} color={strength.color} />
              </View>
              <Text variant="caption" color="textSecondary">
                {strength.label}
              </Text>
            </View>
          ) : null}
        </View>
        <Input
          label="Confirm password"
          icon="lock"
          value={form.confirmPassword}
          onChangeText={set('confirmPassword')}
          error={errors.confirmPassword}
          secure
          autoComplete="new-password"
          maxLength={128}
        />

        <Pressable
          onPress={() => setAccepted((a) => !a)}
          style={styles.consent}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: accepted }}
          accessibilityLabel="I agree to the Terms of Use and Privacy Policy"
        >
          <View style={[styles.box, accepted && styles.boxOn]}>{accepted ? <Icon name="check" size={14} color={colors.textInverse} /> : null}</View>
          <Text variant="secondary" style={{ flex: 1 }}>
            I agree to the{' '}
            <Text variant="secondary" color="primary" onPress={() => router.push('/legal/terms')}>
              Terms of Use
            </Text>{' '}
            and{' '}
            <Text variant="secondary" color="primary" onPress={() => router.push('/legal/privacy')}>
              Privacy Policy
            </Text>
            , and understand that UMMABot is not a substitute for professional or emergency care.
          </Text>
        </Pressable>
        {errors.acceptTerms ? (
          <Text variant="caption" color="danger">
            {errors.acceptTerms}
          </Text>
        ) : null}

        {formError && !Object.keys(errors).length ? (
          <InfoNote icon="alert-circle" tone="danger">
            {formError}
          </InfoNote>
        ) : null}

        <Button title="Create account" onPress={submit} loading={loading} />
      </View>

      <View style={styles.switch}>
        <Text variant="secondary" color="textSecondary">
          Already have an account?
        </Text>
        <Link href="/login" asChild>
          <Pressable hitSlop={8} accessibilityRole="link">
            <Text variant="label" color="primary">
              Sign in
            </Text>
          </Pressable>
        </Link>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.lg },
  strength: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: 2 },
  consent: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  box: {
    width: 22,
    height: 22,
    borderRadius: radius.sm - 2,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
    backgroundColor: colors.surface,
  },
  boxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  switch: { flexDirection: 'row', justifyContent: 'center', gap: spacing.xs },
});
