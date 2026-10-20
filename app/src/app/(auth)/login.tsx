import { Link, router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View, type TextInput } from 'react-native';

import { UmmaEmblem } from '@/components/brand/UniversityBadge';
import { Button, Icon, InfoNote, Input, Screen, Text } from '@/components/ui';
import { AppError, toAppError } from '@/lib/errors';
import { useAuth } from '@/providers/AuthProvider';
import { colors, spacing } from '@/theme';

export default function Login() {
  const { signIn, lastSignOutReason } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const passwordRef = useRef<TextInput>(null);

  const submit = async () => {
    setErrors({});
    setFormError(null);
    setLoading(true);
    try {
      await signIn(email, password);
      router.replace('/');
    } catch (err) {
      const e = toAppError(err);
      if (e instanceof AppError && e.fieldErrors) setErrors(e.fieldErrors);
      setFormError(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen keyboard contentStyle={styles.content}>
      <View style={styles.brand}>
        <UmmaEmblem size={64} />
        <Text variant="display" style={{ marginTop: spacing.lg }} accessibilityRole="header">
          Welcome back
        </Text>
        <Text variant="body" color="textSecondary">
          Sign in with your UMMA University account.
        </Text>
      </View>

      {lastSignOutReason === 'idle' ? (
        <InfoNote icon="lock" tone="info">
          For your privacy, you were signed out after a period of inactivity.
        </InfoNote>
      ) : null}

      <View style={styles.form}>
        <Input
          label="University email"
          icon="mail"
          placeholder="53438@students.umma.ac.ke"
          value={email}
          onChangeText={setEmail}
          error={errors.email}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          textContentType="username"
          autoComplete="email"
          returnKeyType="next"
          onSubmitEditing={() => passwordRef.current?.focus()}
          maxLength={120}
        />
        <Input
          ref={passwordRef}
          label="Password"
          icon="lock"
          placeholder="Your password"
          value={password}
          onChangeText={setPassword}
          error={errors.password}
          secure
          textContentType="password"
          autoComplete="current-password"
          returnKeyType="go"
          onSubmitEditing={submit}
          maxLength={128}
        />
        <Link href="/forgot-password" asChild>
          <Pressable style={styles.forgot} hitSlop={8} accessibilityRole="link">
            <Text variant="label" color="primary">
              Forgot password?
            </Text>
          </Pressable>
        </Link>

        {formError && !Object.keys(errors).length ? (
          <View style={styles.error} accessibilityLiveRegion="polite">
            <Icon name="alert-circle" size={16} color={colors.danger} />
            <Text variant="secondary" color="danger" style={{ flex: 1 }}>
              {formError}
            </Text>
          </View>
        ) : null}

        <Button title="Sign in" onPress={submit} loading={loading} />
      </View>

      <View style={styles.switch}>
        <Text variant="secondary" color="textSecondary">
          New to UMMABot?
        </Text>
        <Link href="/register" asChild>
          <Pressable hitSlop={8} accessibilityRole="link">
            <Text variant="label" color="primary">
              Create an account
            </Text>
          </Pressable>
        </Link>
      </View>

      <Pressable onPress={() => router.push('/crisis')} style={styles.crisis} accessibilityRole="button" accessibilityLabel="Need help now? View emergency support">
        <Icon name="life-buoy" size={16} color={colors.danger} />
        <Text variant="label" color="danger">
          Need help now? Emergency support
        </Text>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: spacing.xxxl, gap: spacing.xxl },
  brand: { gap: spacing.xs },
  form: { gap: spacing.lg },
  forgot: { alignSelf: 'flex-end', marginTop: -spacing.xs },
  error: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  switch: { flexDirection: 'row', justifyContent: 'center', gap: spacing.xs },
  crisis: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
});
