import { Redirect } from 'expo-router';
import { useState } from 'react';

import { useAuth } from '@/providers/AuthProvider';
import { consumeReturnTo } from '@/theme';

/** Entry point: sends each user to the right area for their role. */
export default function Index() {
  const { status, profile, onboardingSeen } = useAuth();
  // Returning from an appearance change: reopen the screen the user was on (read once).
  const [returnTo] = useState(() => consumeReturnTo());

  if (status !== 'signedIn' || !profile) {
    return <Redirect href={onboardingSeen ? '/login' : '/welcome'} />;
  }
  if (returnTo) return <Redirect href={returnTo as never} />;
  switch (profile.role) {
    case 'counsellor':
      return <Redirect href="/counsellor" />;
    case 'admin':
      return <Redirect href="/admin" />;
    default:
      return <Redirect href="/home" />;
  }
}
