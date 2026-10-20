import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, IconCircle, Input, Screen, Text } from '@/components/ui';
import { useMutation } from '@/hooks/useQuery';
import { api } from '@/services/api';
import { spacing } from '@/theme';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const { mutate, loading, error } = useMutation(async () => {
    await api.auth.sendPasswordReset(email);
    setSent(true);
  });

  return (
    <Screen header="Reset password" keyboard contentStyle={{ paddingTop: spacing.xxl, gap: spacing.xl }}>
      {sent ? (
        <View style={{ gap: spacing.lg }}>
          <IconCircle icon="mail" size={56} />
          <Text variant="title">Check your inbox</Text>
          <Text color="textSecondary">
            If an account exists for {email.trim()}, you will receive a link to reset your password shortly. The link expires after one hour.
          </Text>
          <Button title="Back to sign in" onPress={() => router.replace('/login')} />
        </View>
      ) : (
        <>
          <View style={{ gap: spacing.xs }}>
            <Text variant="title">Forgot your password?</Text>
            <Text color="textSecondary">Enter your university email and we will send you a secure reset link.</Text>
          </View>
          <Input
            label="University email"
            icon="mail"
            value={email}
            onChangeText={setEmail}
            error={error?.fieldErrors?.email}
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
            onSubmitEditing={() => mutate()}
            maxLength={120}
          />
          <Button title="Send reset link" onPress={() => mutate()} loading={loading} />
        </>
      )}
    </Screen>
  );
}
