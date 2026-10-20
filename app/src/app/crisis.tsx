import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Card, Icon, IconButton, Input, Text } from '@/components/ui';
import { OFFLINE_EMERGENCY_CONTACTS } from '@/data/defaults';
import { SEED_RESOURCES } from '@/data/resources';
import { phoneSchema } from '@/lib/validation';
import { useAuth } from '@/providers/AuthProvider';
import { callNumber, getTrustedContact, loadEmergencyContacts, setTrustedContact, type TrustedContact } from '@/services/emergency';
import { colors, radius, spacing } from '@/theme';
import type { EmergencyContact } from '@/types/domain';

/**
 * Crisis-support screen. Prioritises immediate human support. Works without
 * sign-in and without network (cached / built-in contacts).
 */
const CRISIS_GUIDE = SEED_RESOURCES.find((r) => r.id === 'res-crisis-support')!;

export default function Crisis() {
  const insets = useSafeAreaInsets();
  const { profile } = useAuth();
  const [contacts, setContacts] = useState<EmergencyContact[]>(OFFLINE_EMERGENCY_CONTACTS);
  const [trusted, setTrusted] = useState<TrustedContact | null>(null);
  const [editingTrusted, setEditingTrusted] = useState(false);
  const [tName, setTName] = useState('');
  const [tPhone, setTPhone] = useState('');
  const [tError, setTError] = useState<string | undefined>();
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
    void loadEmergencyContacts().then((r) => setContacts(r.contacts));
    void getTrustedContact().then(setTrusted);
  }, []);

  const emergency = contacts.find((c) => c.kind === 'emergency') ?? OFFLINE_EMERGENCY_CONTACTS[0];
  const counselling = contacts.find((c) => c.kind === 'counselling');

  const saveTrusted = async () => {
    const parsed = phoneSchema.safeParse(tPhone);
    if (!tName.trim() || !parsed.success) {
      setTError(!tName.trim() ? 'Add a name.' : 'Enter a valid phone number.');
      return;
    }
    const c = { name: tName.trim().slice(0, 60), phone: parsed.data };
    await setTrustedContact(c);
    setTrusted(c);
    setEditingTrusted(false);
    setTError(undefined);
  };

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.top}>
        <View style={styles.flex} />
        <IconButton icon="x" label="Close emergency support" onPress={close} />
      </View>

      <ScrollView
        style={styles.flex}
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + spacing.xxxl }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
          <View style={styles.hero}>
            <View style={styles.heroIcon}>
              <Icon name="life-buoy" size={28} color={colors.danger} />
            </View>
            <Text variant="display" accessibilityRole="header">
              Immediate Support
            </Text>
            <Text variant="body" color="textSecondary">
              If you are in immediate danger or believe you may harm yourself, seek immediate professional or emergency assistance. You do not have to go
              through this alone.
            </Text>
          </View>

          <View style={styles.actions}>
            <Button title={`Contact Emergency Support (${emergency.phone})`} icon="phone-call" variant="danger" onPress={() => callNumber(emergency.phone, emergency.label)} />
            {counselling ? <Button title="Contact University Counsellor" icon="phone" onPress={() => callNumber(counselling.phone, counselling.label)} /> : null}
            <Button
              title={trusted ? `Contact Trusted Person (${trusted.name})` : 'Contact Trusted Person'}
              icon="user"
              variant="outline"
              onPress={() => (trusted ? callNumber(trusted.phone, trusted.name) : setEditingTrusted(true))}
            />
            <Button
              title="View Support Resources"
              icon="book-open"
              variant="ghost"
              onPress={() => (profile?.role === 'student' ? router.push('/resource/res-crisis-support') : setShowGuide((v) => !v))}
            />
          </View>

          {showGuide ? (
            <Card style={{ gap: spacing.sm }}>
              <Text variant="subheading">{CRISIS_GUIDE.title}</Text>
              {CRISIS_GUIDE.body.split('\n\n').map((p) => (
                <Text key={p.slice(0, 20)} variant="secondary" color="textSecondary">
                  {p}
                </Text>
              ))}
            </Card>
          ) : null}

          {editingTrusted ? (
            <Card style={{ gap: spacing.md }}>
              <Text variant="subheading">Add a trusted person</Text>
              <Text variant="caption" color="textSecondary">
                Saved only on this device. UMMABot never shares it.
              </Text>
              <Input label="Name" value={tName} onChangeText={setTName} maxLength={60} />
              <Input label="Phone number" value={tPhone} onChangeText={setTPhone} keyboardType="phone-pad" error={tError} maxLength={20} />
              <Button title="Save and call" onPress={async () => {
                await saveTrusted();
                if (tName.trim() && phoneSchema.safeParse(tPhone).success) void callNumber(tPhone, tName);
              }} />
              <Button title="Cancel" variant="ghost" onPress={() => setEditingTrusted(false)} />
            </Card>
          ) : null}

          <Text variant="overline" color="textSecondary" style={{ marginTop: spacing.sm }}>
            All support contacts
          </Text>
          <View style={styles.list}>
            {contacts.map((c) => (
              <Pressable
                key={c.id}
                onPress={() => callNumber(c.phone, c.label)}
                accessibilityRole="button"
                accessibilityLabel={`Call ${c.label}, ${c.phone}. ${c.availability}`}
                style={({ pressed }) => [styles.contact, pressed && { backgroundColor: colors.surfaceMuted }]}
              >
                <View style={styles.flex}>
                  <Text variant="bodyMedium">{c.label}</Text>
                  <Text variant="caption" color="textSecondary">
                    {c.description}
                  </Text>
                  <Text variant="caption" color="textMuted" style={{ marginTop: 2 }}>
                    {c.availability}
                  </Text>
                </View>
                <View style={styles.call}>
                  <Icon name="phone" size={16} color={colors.primary} />
                  <Text variant="label" color="primary">
                    {c.phone}
                  </Text>
                </View>
              </Pressable>
            ))}
          </View>

          <Button title="UMMA Support Directory" icon="book" variant="outline" onPress={() => router.push('/support-directory')} />

          <Card tone="muted" elevated={false} style={{ gap: spacing.sm }}>
            <Text variant="subheading">While you reach out</Text>
            <Text variant="secondary" color="textSecondary">
              If you can, move to a safe place, stay with someone you trust, and put distance between yourself and anything you could use to hurt yourself.
              Breathe slowly: in for four, out for six.
            </Text>
          </Card>

          <Text variant="caption" color="textMuted" align="center">
            UMMABot is not an emergency service. Contacts are maintained by UMMA University.
          </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  scroll: { padding: spacing.xl, gap: spacing.lg },
  top: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.sm, height: 48 },
  hero: { gap: spacing.md },
  heroIcon: { width: 56, height: 56, borderRadius: radius.lg, backgroundColor: colors.dangerSoft, alignItems: 'center', justifyContent: 'center' },
  actions: { gap: spacing.md },
  list: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  contact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  call: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
