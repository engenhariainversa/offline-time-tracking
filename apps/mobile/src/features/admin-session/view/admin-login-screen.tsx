import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Text, View } from 'react-native';
import { Button } from '@/ui/button';
import { ErrorText } from '@/ui/error-text';
import { Field } from '@/ui/field';
import { Screen } from '@/ui/screen';
import { useAdminSessionStore } from '../viewmodel/useAdminSessionStore';

/** First screen of an unassigned phone: an admin signs in to set it up. */
export function AdminLoginScreen() {
  const login = useAdminSessionStore((s) => s.login);
  const busy = useAdminSessionStore((s) => s.busy);
  const error = useAdminSessionStore((s) => s.error);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  return (
    <Screen>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1 justify-center">
        <View className="gap-5">
          <View className="gap-2">
            <Text className="text-xs font-semibold uppercase tracking-widest text-app-primary">
              Offline Time Tracking
            </Text>
            <Text className="text-3xl font-bold text-app-text">Set up this phone</Text>
            <Text className="text-app-text-muted">
              An admin signs in once to link this phone to a support point. After that it works offline.
            </Text>
          </View>
          <Field
            label="Admin email"
            placeholder="admin@company.com"
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
          />
          <Field
            label="Password"
            placeholder="••••••••"
            secureTextEntry
            autoComplete="password"
            value={password}
            onChangeText={setPassword}
            onSubmitEditing={() => void login(email, password)}
          />
          <ErrorText message={error} />
          <Button label="Sign in" busy={busy} onPress={() => void login(email, password)} />
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}
