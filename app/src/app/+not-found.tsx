import { router } from 'expo-router';

import { Button, EmptyState, Screen } from '@/components/ui';

export default function NotFound() {
  return (
    <Screen header="Not found">
      <EmptyState icon="compass" title="This page doesn't exist" description="It may have moved, or you may not have access to it." />
      <Button title="Go to start" onPress={() => router.replace('/')} />
    </Screen>
  );
}
