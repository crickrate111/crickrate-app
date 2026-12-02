import Constants from 'expo-constants';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { BrandHeader } from '@/components/brand-header';
import { AppText, Button, Card, Icon } from '@/components/ui';
import { useAuth } from '@/features/auth/auth-provider';
import { signOut } from '@/features/auth/firebase-auth';
import { API_URL } from '@/lib/api';
import { fonts, space, useColors } from '@/theme';

export default function ProfileScreen() {
  const c = useColors();
  const { status } = useAuth();

  return (
    <View style={[styles.flex, { backgroundColor: c.background }]}>
      <BrandHeader title="Profile" />
      <ScrollView contentContainerStyle={styles.content}>
        {status === 'loading' ? (
          <ActivityIndicator color={c.primary} style={styles.loader} />
        ) : status === 'signedIn' ? (
          <SignedIn />
        ) : (
          <SignedOut />
        )}

        <AppText variant="caption" color="muted2" style={styles.center}>
          CrickRate v{Constants.expoConfig?.version ?? '1.0.0'} · {API_URL.replace(/^https?:\/\//, '')}
        </AppText>
      </ScrollView>
    </View>
  );
}

function SignedOut() {
  const c = useColors();
  return (
    <Card style={styles.hero}>
      <View style={[styles.avatar, { backgroundColor: c.primarySoft }]}>
        <Icon android="person" ios="person.fill" size={36} color="primary" />
      </View>
      <AppText variant="title">Sign in to CrickRate</AppText>
      <AppText color="muted" style={styles.center}>
        Save your matches, build your career stats and get added to teams by your phone number.
      </AppText>
      <View style={styles.actions}>
        <Button title="Sign in" onPress={() => router.push('/sign-in')} />
      </View>
    </Card>
  );
}

function SignedIn() {
  const c = useColors();
  const { profile, profileError, refetchProfile, firebaseUser } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  const name = profile?.name ?? firebaseUser?.displayName ?? 'Player';
  const initials = name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  function confirmSignOut() {
    Alert.alert('Sign out?', 'Matches saved on this phone stay here.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: async () => {
          setSigningOut(true);
          await signOut().finally(() => setSigningOut(false));
        },
      },
    ]);
  }

  return (
    <>
      <Card style={styles.hero}>
        <View style={[styles.avatar, { backgroundColor: c.primary }]}>
          {profile?.photoUrl ? (
            <Image source={profile.photoUrl} style={styles.photo} />
          ) : (
            <AppText style={styles.initials}>{initials}</AppText>
          )}
        </View>
        <AppText variant="title">{name}</AppText>
        <AppText color="muted">{profile?.phone ?? profile?.email ?? firebaseUser?.phoneNumber ?? ''}</AppText>
        {profileError ? (
          <View style={styles.actions}>
            <AppText variant="caption" color="live" style={styles.center}>
              Couldn’t load your profile: {profileError.message}
            </AppText>
            <Button title="Try again" variant="secondary" onPress={refetchProfile} />
          </View>
        ) : null}
      </Card>

      <Pressable onPress={() => router.push('/bookings')}>
        {({ pressed }) => (
          <Card style={[styles.row, pressed && { backgroundColor: c.surface2 }]}>
            <Icon android="event" ios="calendar" color="primary" />
            <View style={styles.flex}>
              <AppText variant="label">My bookings</AppText>
              <AppText variant="caption" color="muted">
                Turf and ground bookings, and their status
              </AppText>
            </View>
            <Icon android="chevron_right" ios="chevron.right" size={18} color="muted" />
          </Card>
        )}
      </Pressable>

      <Pressable onPress={() => router.push('/complaints')}>
        {({ pressed }) => (
          <Card style={[styles.row, pressed && { backgroundColor: c.surface2 }]}>
            <Icon android="support_agent" ios="questionmark.bubble" color="primary" />
            <View style={styles.flex}>
              <AppText variant="label">Help & complaints</AppText>
              <AppText variant="caption" color="muted">
                Problem with a booking, venue or the app
              </AppText>
            </View>
            <Icon android="chevron_right" ios="chevron.right" size={18} color="muted" />
          </Card>
        )}
      </Pressable>

      <Card style={styles.row}>
        <Icon android="bar_chart" ios="chart.bar" color="primary" />
        <View style={styles.flex}>
          <AppText variant="label">Career stats</AppText>
          <AppText variant="caption" color="muted">
            Runs, wickets and more appear here after your first scored match.
          </AppText>
        </View>
      </Card>

      <View style={styles.actions}>
        <Button title="Edit name" variant="secondary" onPress={() => router.push('/complete-profile')} />
        <Button title="Sign out" variant="secondary" onPress={confirmSignOut} loading={signingOut} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl },
  loader: { paddingVertical: space.xxl },
  hero: { alignItems: 'center', gap: space.sm, paddingVertical: space.xl },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.sm,
    overflow: 'hidden',
  },
  photo: { width: 72, height: 72 },
  initials: { fontFamily: fonts.black, fontSize: 26, color: '#ffffff' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  actions: { alignSelf: 'stretch', gap: space.sm, marginTop: space.sm },
  center: { textAlign: 'center' },
});
