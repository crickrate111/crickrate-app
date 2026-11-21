import Constants from 'expo-constants';
import { ScrollView, StyleSheet, View } from 'react-native';

import { BrandHeader } from '@/components/brand-header';
import { AppText, Button, Card, Icon } from '@/components/ui';
import { API_URL } from '@/lib/api';
import { space, useColors } from '@/theme';

export default function ProfileScreen() {
  const c = useColors();
  return (
    <View style={[styles.flex, { backgroundColor: c.background }]}>
      <BrandHeader title="Profile" />
      <ScrollView contentContainerStyle={styles.content}>
        <Card style={styles.signIn}>
          <View style={[styles.avatar, { backgroundColor: c.primarySoft }]}>
            <Icon android="person" ios="person.fill" size={36} color="primary" />
          </View>
          <AppText variant="title">Sign in to CrickRate</AppText>
          <AppText color="muted" style={styles.center}>
            Save your matches, build your career stats and get added to teams by your phone number.
          </AppText>
          <View style={styles.actions}>
            <Button title="Continue with phone (coming soon)" disabled />
            <Button title="Continue with Google (coming soon)" variant="secondary" disabled />
          </View>
        </Card>

        <AppText variant="caption" color="muted2" style={styles.center}>
          CrickRate v{Constants.expoConfig?.version ?? '1.0.0'} · {API_URL.replace(/^https?:\/\//, '')}
        </AppText>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl },
  signIn: { alignItems: 'center', gap: space.sm, paddingVertical: space.xl },
  avatar: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', marginBottom: space.sm },
  actions: { alignSelf: 'stretch', gap: space.sm, marginTop: space.md },
  center: { textAlign: 'center' },
});
