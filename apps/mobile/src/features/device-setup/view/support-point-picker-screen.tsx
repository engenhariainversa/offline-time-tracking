import type { SupportPoint } from '@repo/api-contract';
import * as Device from 'expo-device';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import { useAdminSessionStore } from '@/features/admin-session/viewmodel/useAdminSessionStore';
import { tokens } from '@/theme/tokens';
import { Button } from '@/ui/button';
import { ErrorText } from '@/ui/error-text';
import { Screen } from '@/ui/screen';
import { useSchemeName } from '@/ui/theme-provider';
import { useDeviceStore } from '../viewmodel/useDeviceStore';

/** The signed-in admin picks the support point this phone belongs to. */
export function SupportPointPickerScreen() {
  const colors = tokens[useSchemeName()];
  const token = useAdminSessionStore((s) => s.token);
  const admin = useAdminSessionStore((s) => s.admin);
  const logout = useAdminSessionStore((s) => s.logout);
  const supportPoints = useDeviceStore((s) => s.supportPoints);
  const loading = useDeviceStore((s) => s.loadingPoints);
  const assigning = useDeviceStore((s) => s.assigning);
  const error = useDeviceStore((s) => s.error);
  const loadSupportPoints = useDeviceStore((s) => s.loadSupportPoints);
  const assign = useDeviceStore((s) => s.assign);
  const [selected, setSelected] = useState<SupportPoint | null>(null);

  useEffect(() => {
    if (token) void loadSupportPoints(token);
  }, [token, loadSupportPoints]);

  async function confirm() {
    if (!token || !selected) return;
    // The admin session ends as soon as the phone is assigned: no admin token stays on the device.
    if (await assign(token, selected, Device.modelName)) logout();
  }

  return (
    <Screen>
      <View className="gap-1 pb-4">
        <Text className="text-2xl font-bold text-app-text">Choose the support point</Text>
        <Text className="text-app-text-muted">
          Signed in as {admin?.name ?? 'admin'}. This phone will stay at the point you choose.
        </Text>
      </View>

      {loading && supportPoints.length === 0 ? (
        <ActivityIndicator className="mt-8" color={colors.primary} />
      ) : (
        <FlatList
          className="flex-1"
          data={supportPoints}
          keyExtractor={(sp) => sp.id}
          contentContainerClassName="gap-3 pb-4"
          ListEmptyComponent={<Text className="text-app-text-muted">No active support points.</Text>}
          renderItem={({ item }) => {
            const active = selected?.id === item.id;
            return (
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                accessibilityLabel={item.name}
                onPress={() => setSelected(item)}
                className={`rounded-2xl border bg-app-surface p-4 ${active ? 'border-app-primary' : 'border-app-border'}`}
              >
                <Text className="text-lg font-semibold text-app-text">{item.name}</Text>
                {item.address ? <Text className="text-app-text-muted">{item.address}</Text> : null}
                <Text className="mt-1 text-sm text-app-text-muted">
                  {item.employeeCount} employee{item.employeeCount === 1 ? '' : 's'}
                </Text>
              </Pressable>
            );
          }}
        />
      )}

      <View className="gap-3 pt-2">
        <ErrorText message={error} />
        <Button label="Use this support point" disabled={!selected} busy={assigning} onPress={() => void confirm()} />
        <Button label="Cancel" variant="secondary" onPress={logout} />
      </View>
    </Screen>
  );
}
