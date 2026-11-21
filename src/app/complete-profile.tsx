import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from 'react-native';

import { AppText, Button, TextField } from '@/components/ui';
import { meQueryKey, useAuth, type Profile } from '@/features/auth/auth-provider';
import { apiRequest } from '@/lib/api';
import { space, useColors } from '@/theme';

export default function CompleteProfileScreen() {
  const c = useColors();
  const queryClient = useQueryClient();
  const { firebaseUser, profile } = useAuth();
  const [name, setName] = useState(profile?.name ?? firebaseUser?.displayName ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const trimmed = name.trim().replace(/\s+/g, ' ');
    if (trimmed.length < 2) {
      setError('Please enter your name.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const { user } = await apiRequest<{ user: Profile }>('/api/v1/me', {
        method: 'PATCH',
        body: { name: trimmed },
        auth: true,
      });
      queryClient.setQueryData(meQueryKey(firebaseUser?.uid), user);
      if (router.canGoBack()) router.back();
      else router.replace('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save. Try again.');
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: c.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <AppText variant="display">What’s your name?</AppText>
        <AppText color="muted">This is how you’ll appear on scorecards and team lists.</AppText>
        <TextField
          label="Full name"
          value={name}
          onChangeText={setName}
          autoComplete="name"
          textContentType="name"
          autoCapitalize="words"
          placeholder="Virat Kohli"
          maxLength={50}
          returnKeyType="done"
          onSubmitEditing={save}
          error={error}
          autoFocus
        />
        <Button title="Continue" onPress={save} loading={saving} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: space.xl, gap: space.lg },
});
