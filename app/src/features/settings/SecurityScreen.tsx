import { router } from 'expo-router';
import { useState } from 'react';

import { Button, InfoNote, Input, Screen, Section } from '@/components/ui';
import { config } from '@/config';
import { useMutation } from '@/hooks/useQuery';
import { changePasswordSchema, validate } from '@/lib/validation';
import { toast } from '@/lib/toast';
import { api } from '@/services/api';

/** Account security (all roles): change password and session information. */
export default function SecurityScreen() {
  const [currentPassword, setCurrent] = useState('');
  const [newPassword, setNew] = useState('');
  const [confirmPassword, setConfirm] = useState('');

  const save = useMutation(async () => {
    validate(changePasswordSchema, { currentPassword, newPassword, confirmPassword });
    await api.auth.changePassword(currentPassword, newPassword);
    toast.success('Password updated');
    setCurrent('');
    setNew('');
    setConfirm('');
    router.back();
  });
  const fe = save.error?.fieldErrors ?? {};

  return (
    <Screen header="Security" keyboard>
      <Section title="Change password">
        <Input label="Current password" value={currentPassword} onChangeText={setCurrent} secure error={fe.currentPassword} autoComplete="current-password" maxLength={128} />
        <Input
          label="New password"
          value={newPassword}
          onChangeText={setNew}
          secure
          error={fe.newPassword}
          autoComplete="new-password"
          hint="At least 10 characters with upper and lower case, a number and a symbol."
          maxLength={128}
        />
        <Input label="Confirm new password" value={confirmPassword} onChangeText={setConfirm} secure error={fe.confirmPassword} maxLength={128} />
        <Button title="Update password" onPress={() => save.mutate()} loading={save.loading} disabled={!currentPassword || !newPassword} />
      </Section>

      <Section title="Session">
        <InfoNote icon="lock">
          Your session is stored in the device's secure keychain. For your privacy you are signed out automatically after {config.sessionIdleTimeoutMin} minutes in
          the background.
        </InfoNote>
      </Section>
    </Screen>
  );
}
