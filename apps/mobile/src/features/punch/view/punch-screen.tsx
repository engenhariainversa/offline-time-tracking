import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useDeviceStore } from '@/features/device-setup/viewmodel/useDeviceStore';
import { useEmployeesStore } from '@/features/employees/viewmodel/useEmployeesStore';
import { SyncBar } from '@/features/sync/view/sync-bar';
import { startSync } from '@/features/sync/viewmodel/useSyncStore';
import { Screen } from '@/ui/screen';
import { CONFIRMATION_MS, MAX_DIGITS } from '../model/keypad';
import { punchStore, usePunchStore } from '../viewmodel/usePunchStore';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'erase', '0', 'ok'] as const;
const clock = (iso: string) => iso.slice(11, 16);

function Key({ k, disabled }: { k: (typeof KEYS)[number]; disabled: boolean }) {
  const label = k === 'erase' ? '⌫' : k === 'ok' ? 'Punch' : k;
  const onPress = () => {
    const s = punchStore.getState();
    if (k === 'erase') s.erase();
    else if (k === 'ok') void s.submit();
    else s.press(k);
  };
  const tone = k === 'ok' ? 'bg-app-primary' : 'border border-app-border bg-app-surface';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={k === 'erase' ? 'Erase' : label}
      disabled={disabled}
      onPress={onPress}
      className={`h-16 flex-1 items-center justify-center rounded-2xl active:opacity-70 ${tone} ${disabled ? 'opacity-50' : ''}`}
    >
      <Text className={`text-2xl font-semibold ${k === 'ok' ? 'text-app-bg' : 'text-app-text'}`}>{label}</Text>
    </Pressable>
  );
}

function Outcome() {
  const outcome = usePunchStore((s) => s.outcome);
  useEffect(() => {
    if (!outcome) return;
    const t = setTimeout(() => punchStore.getState().dismiss(), CONFIRMATION_MS);
    return () => clearTimeout(t);
  }, [outcome]);
  if (!outcome) return null;
  if (outcome.kind === 'unknown') {
    return (
      <View accessibilityRole="alert" className="rounded-2xl border border-app-danger bg-app-surface px-4 py-3">
        <Text className="font-semibold text-app-danger">Unknown code {outcome.code}</Text>
        <Text className="text-sm text-app-text-muted">Nothing was recorded. Check the code and try again.</Text>
      </View>
    );
  }
  if (outcome.kind === 'repeat') {
    return (
      <View accessibilityRole="alert" className="rounded-2xl border border-app-border bg-app-surface px-4 py-3">
        <Text className="font-semibold text-app-text">{outcome.employeeName} already punched</Text>
        <Text className="text-sm text-app-text-muted">At {clock(outcome.recordedAt)}. Ignored as a repeat.</Text>
      </View>
    );
  }
  return (
    <View
      accessibilityRole="alert"
      className="flex-row items-center justify-between rounded-2xl border border-app-success bg-app-surface px-4 py-3"
    >
      <View className="flex-1">
        <Text className="font-semibold text-app-success">Recorded · {clock(outcome.recordedAt)}</Text>
        <Text className="text-app-text">{outcome.employeeName}</Text>
      </View>
      <Pressable accessibilityRole="button" onPress={() => void punchStore.getState().undo()} className="px-3 py-2">
        <Text className="font-semibold text-app-primary">Undo</Text>
      </Pressable>
    </View>
  );
}

/** Code keypad: works fully offline against the employees downloaded to the phone. */
export function PunchScreen() {
  const router = useRouter();
  const pointName = useDeviceStore((s) => s.assignment?.supportPointName ?? '—');
  const employeeCount = useEmployeesStore((s) => s.employees.length);
  const input = usePunchStore((s) => s.input);
  const match = usePunchStore((s) => s.match);
  const busy = usePunchStore((s) => s.busy);

  useEffect(() => {
    startSync();
  }, []);

  return (
    <Screen padded={false}>
      <View className="gap-1 px-6 pb-2 pt-4">
        <Text className="text-xs font-semibold uppercase tracking-widest text-app-primary">Support point</Text>
        <Text className="text-2xl font-bold text-app-text">{pointName}</Text>
      </View>

      <View className="flex-1 justify-center gap-4 px-6">
        <View className="items-center gap-2">
          <Text accessibilityLabel="Typed code" className="text-5xl font-bold tracking-widest text-app-text">
            {input.padEnd(MAX_DIGITS, '·')}
          </Text>
          <Text className={`text-lg ${match ? 'font-semibold text-app-text' : 'text-app-text-muted'}`}>
            {match ? match.name : input ? 'No employee with this code' : 'Type your code'}
          </Text>
          {employeeCount === 0 ? (
            <Text className="text-sm text-app-danger">No employees on this phone yet. Open Employees to download.</Text>
          ) : null}
        </View>
        <Outcome />
        <View className="gap-3">
          {[0, 3, 6, 9].map((row) => (
            <View key={row} className="flex-row gap-3">
              {KEYS.slice(row, row + 3).map((k) => (
                <Key key={k} k={k} disabled={busy || (k === 'ok' && !input)} />
              ))}
            </View>
          ))}
        </View>
      </View>

      <View className="gap-3 border-t border-app-border px-6 py-4">
        <SyncBar />
        <View className="flex-row gap-2">
          {(
            [
              ['Pending', '/pending'],
              ['Batches', '/batches'],
              ['Employees', '/employees'],
            ] as const
          ).map(([label, href]) => (
            <Pressable
              key={href}
              accessibilityRole="button"
              onPress={() => router.push(href)}
              className="flex-1 items-center rounded-xl border border-app-border bg-app-surface py-2"
            >
              <Text className="font-semibold text-app-text">{label}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </Screen>
  );
}
