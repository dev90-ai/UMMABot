import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Button, IconCircle, InfoNote, Input, Screen, Text } from '@/components/ui';
import { useMutation } from '@/hooks/useQuery';
import { toast } from '@/lib/toast';
import { api } from '@/services/api';
import { spacing } from '@/theme';

/** Opened from the emailed reset link: ummabot://reset-password#access_token=…&refresh_token=… */
export default function ResetPassword() {
  const linkUrl = Linking.useLinkingURL();
  const [url, setUrl] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');

  useEffect(() => {
    if (linkUrl) setUrl(linkUrl);
    else void Linking.getInitialURL().then((u) => u && setUrl(u));
  }, [linkUrl]);

  const save = useMutation(async () => {
    if (password !== confirm) {
      toast.error('Passwords do not match.');
      return;
    }
    await api.auth.completePasswordReset(url ?? '', password);
    toast.success('Password updated. Please sign in.');
    router.replace('/login');
  });

  return (
    <Screen header="Set a new password" keyboard contentStyle={{ paddingTop: spacing.xxl, gap: spacing.lg }}>
      <IconCircle icon="key" size={52} />
      <View style={{ gap: spacing.xs }}>
        <Text variant="title">Choose a new password</Text>
        <Text color="textSecondary">Use at least 10 characters with upper and lower case letters, a number and a symbol.</Text>
      </View>
      {!url ? <InfoNote icon="info">Open this screen from the link in your password-reset email.</InfoNote> : null}
      <Input label="New password" value={password} onChangeText={setPassword} secure error={save.error?.fieldErrors?._form} autoComplete="new-password" maxLength={128} />
      <Input label="Confirm new password" value={confirm} onChangeText={setConfirm} secure maxLength={128} />
      <Button title="Update password" onPress={() => save.mutate()} loading={save.loading} disabled={!password || !confirm} />
    </Screen>
  );
}
