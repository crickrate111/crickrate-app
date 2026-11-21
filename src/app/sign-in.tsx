import { router } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View, type TextInput } from 'react-native';

import { AppText, Button, EmptyState, TextField } from '@/components/ui';
import { useAuth } from '@/features/auth/auth-provider';
import {
  authErrorMessage,
  EXPO_GO_MESSAGE,
  isExpoGo,
  sendOtp,
  signInWithGoogle,
  signOut,
  toE164,
  type PhoneConfirmation,
} from '@/features/auth/firebase-auth';
import { space, useColors } from '@/theme';

const RESEND_AFTER_S = 30;

export default function SignInScreen() {
  const c = useColors();
  if (isExpoGo) {
    return (
      <View style={[styles.flex, { backgroundColor: c.background }]}>
        <EmptyState android="phone_android" ios="iphone" title="Sign-in isn’t available here" message={EXPO_GO_MESSAGE} />
      </View>
    );
  }
  return <SignInForm />;
}

function SignInForm() {
  const c = useColors();
  const { status, profile, profileError, refetchProfile } = useAuth();

  const [phoneInput, setPhoneInput] = useState('');
  const [phone, setPhone] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<PhoneConfirmation | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'otp' | 'verify' | 'google' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);
  const codeRef = useRef<ComponentRef<typeof TextInput>>(null);

  // Once signed in (by OTP, Android SMS auto-verification, or Google) and the profile has loaded,
  // ask for a name if we don't have one, otherwise go back to where the user came from.
  useEffect(() => {
    if (status !== 'signedIn' || !profile) return;
    if (!profile.name) router.replace('/complete-profile');
    else if (router.canGoBack()) router.back();
    else router.replace('/');
  }, [status, profile]);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  async function requestOtp() {
    const e164 = toE164(phoneInput);
    if (!e164) {
      setError('Enter a valid 10-digit mobile number.');
      return;
    }
    setError(null);
    setBusy('otp');
    try {
      setConfirmation(await sendOtp(e164));
      setPhone(e164);
      setCode('');
      setResendIn(RESEND_AFTER_S);
      setTimeout(() => codeRef.current?.focus(), 300);
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function verify(value = code) {
    if (!confirmation || value.length !== 6) return;
    setError(null);
    setBusy('verify');
    try {
      await confirmation.confirm(value);
      // Navigation happens in the effect above once the profile loads.
    } catch (err) {
      setError(authErrorMessage(err));
      setBusy(null);
    }
  }

  async function google() {
    setError(null);
    setBusy('google');
    try {
      const signedIn = await signInWithGoogle();
      if (!signedIn) setBusy(null);
    } catch (err) {
      setError(authErrorMessage(err));
      setBusy(null);
    }
  }

  // Signed in with Firebase, but our backend couldn't load the profile.
  if (status === 'signedIn' && profileError) {
    return (
      <View style={[styles.flex, styles.content, { backgroundColor: c.background }]}>
        <AppText variant="title">Almost there</AppText>
        <AppText color="muted">You’re signed in, but we couldn’t load your profile: {profileError.message}</AppText>
        <Button title="Try again" onPress={refetchProfile} />
        <Button title="Sign out" variant="secondary" onPress={() => signOut()} />
      </View>
    );
  }

  const signingIn = status === 'signedIn' || busy !== null;

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: c.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {!confirmation ? (
          <>
            <AppText variant="display">Welcome to CrickRate</AppText>
            <AppText color="muted">
              Sign in with your mobile number. Teams add players by number, so this links you to your matches.
            </AppText>
            <TextField
              label="Mobile number"
              prefix="+91"
              value={phoneInput}
              onChangeText={setPhoneInput}
              keyboardType="phone-pad"
              autoComplete="tel"
              textContentType="telephoneNumber"
              placeholder="98765 43210"
              maxLength={16}
              returnKeyType="done"
              onSubmitEditing={requestOtp}
              error={error}
              editable={!signingIn}
            />
            <Button title="Send OTP" onPress={requestOtp} loading={busy === 'otp'} disabled={signingIn} />

            <View style={styles.or}>
              <View style={[styles.rule, { backgroundColor: c.border }]} />
              <AppText variant="caption" color="muted">
                OR
              </AppText>
              <View style={[styles.rule, { backgroundColor: c.border }]} />
            </View>
            <Button
              title="Continue with Google"
              variant="secondary"
              onPress={google}
              loading={busy === 'google'}
              disabled={signingIn}
            />
          </>
        ) : (
          <>
            <AppText variant="display">Enter the code</AppText>
            <AppText color="muted">We sent a 6-digit code by SMS to {phone}.</AppText>
            <TextField
              ref={codeRef}
              label="OTP"
              value={code}
              onChangeText={(v) => {
                const digits = v.replace(/\D/g, '').slice(0, 6);
                setCode(digits);
                if (digits.length === 6) verify(digits);
              }}
              keyboardType="number-pad"
              autoComplete="sms-otp"
              textContentType="oneTimeCode"
              placeholder="••••••"
              maxLength={6}
              style={styles.code}
              error={error}
              editable={!signingIn}
            />
            <Button
              title="Verify"
              onPress={() => verify()}
              loading={busy === 'verify' || status === 'signedIn'}
              disabled={code.length !== 6 || signingIn}
            />
            <View style={styles.links}>
              <Pressable
                hitSlop={8}
                onPress={() => {
                  setConfirmation(null);
                  setError(null);
                }}>
                <AppText variant="label" color="primary">
                  Change number
                </AppText>
              </Pressable>
              <Pressable hitSlop={8} onPress={requestOtp} disabled={resendIn > 0 || signingIn}>
                <AppText variant="label" color={resendIn > 0 ? 'muted' : 'primary'}>
                  {resendIn > 0 ? `Resend in ${resendIn}s` : 'Resend code'}
                </AppText>
              </Pressable>
            </View>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: space.xl, gap: space.lg },
  or: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginVertical: space.sm },
  rule: { flex: 1, height: StyleSheet.hairlineWidth },
  code: { letterSpacing: 8, fontSize: 22 },
  links: { flexDirection: 'row', justifyContent: 'space-between' },
});
