import { useMemo, useState } from 'react';
import { Alert, FlatList, RefreshControl, Text, TextInput, View } from 'react-native';
import { useDeviceStore } from '@/features/device-setup/viewmodel/useDeviceStore';
import { tokens } from '@/theme/tokens';
import { BackHeader } from '@/ui/back-header';
import { Button } from '@/ui/button';
import { ErrorText } from '@/ui/error-text';
import { Screen } from '@/ui/screen';
import { useSchemeName } from '@/ui/theme-provider';
import { filterEmployees } from '../model/filter-employees';
import { useEmployeesStore } from '../viewmodel/useEmployeesStore';

const formatDate = (iso: string) => new Date(iso).toLocaleString();

/** Employees of this phone's support point, read from MMKV (works offline). */
export function EmployeesScreen() {
  const colors = tokens[useSchemeName()];
  const assignment = useDeviceStore((s) => s.assignment);
  const reset = useDeviceStore((s) => s.reset);
  const employees = useEmployeesStore((s) => s.employees);
  const downloadedAt = useEmployeesStore((s) => s.downloadedAt);
  const downloading = useEmployeesStore((s) => s.downloading);
  const error = useEmployeesStore((s) => s.error);
  const download = useEmployeesStore((s) => s.download);
  const [query, setQuery] = useState('');
  const visible = useMemo(() => filterEmployees(employees, query), [employees, query]);

  function confirmReset() {
    Alert.alert(
      'Change support point?',
      'The downloaded employees will be removed from this phone. An admin must sign in to set it up again.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Change', style: 'destructive', onPress: () => void reset() },
      ],
    );
  }

  return (
    <Screen padded={false}>
      <BackHeader title="Employees" />
      <View className="gap-1 px-6 pb-3">
        <Text className="text-xs font-semibold uppercase tracking-widest text-app-primary">Support point</Text>
        <Text className="text-2xl font-bold text-app-text">{assignment?.supportPointName ?? '—'}</Text>
        <Text className="text-sm text-app-text-muted">
          {downloadedAt ? `Employees updated ${formatDate(downloadedAt)}` : 'Employees not downloaded yet'}
        </Text>
      </View>

      <View className="gap-2 px-6 pb-3">
        <TextInput
          accessibilityLabel="Search employees"
          placeholder="Search by name or registration"
          placeholderTextColor={colors.textMuted}
          autoCorrect={false}
          value={query}
          onChangeText={setQuery}
          className="rounded-xl border border-app-border bg-app-surface px-4 py-3 text-app-text"
        />
        <ErrorText message={error} />
      </View>

      <FlatList
        className="flex-1"
        data={visible}
        keyExtractor={(e) => e.id}
        contentContainerClassName="gap-2 px-6 pb-6"
        refreshControl={
          <RefreshControl refreshing={downloading} onRefresh={() => void download()} tintColor={colors.primary} />
        }
        ListEmptyComponent={
          <Text className="py-8 text-center text-app-text-muted">
            {employees.length === 0
              ? 'No employees on this phone yet. Pull to download.'
              : 'No employee matches the search.'}
          </Text>
        }
        renderItem={({ item }) => (
          <View className="flex-row items-center gap-4 rounded-2xl border border-app-border bg-app-surface px-4 py-3">
            <View className="h-10 w-10 items-center justify-center rounded-full bg-app-surface-raised">
              <Text className="font-semibold text-app-text">{item.name.charAt(0)}</Text>
            </View>
            <View className="flex-1">
              <Text className="font-semibold text-app-text">{item.name}</Text>
              <Text className="text-sm text-app-text-muted">
                Code {item.code} · #{item.registration}
                {item.role ? ` · ${item.role}` : ''}
              </Text>
            </View>
          </View>
        )}
      />

      <View className="gap-3 border-t border-app-border px-6 py-4">
        <Button label="Download employees" busy={downloading} onPress={() => void download()} />
        <Button label="Change support point" variant="secondary" onPress={confirmReset} />
      </View>
    </Screen>
  );
}
