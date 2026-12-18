import { useEffect } from 'react';
import { FlatList, Text, View } from 'react-native';
import type { LocalEntry } from '@/features/time-entries/model/types';
import { BackHeader } from '@/ui/back-header';
import { Button } from '@/ui/button';
import { Screen } from '@/ui/screen';
import { syncStore, useSyncStore } from '../viewmodel/useSyncStore';
import { SyncBar } from './sync-bar';

const STATUS: Record<LocalEntry['status'], string> = {
  pending: 'Pending',
  in_batch: 'Sending',
  synced: 'Synced',
  rejected: 'Rejected',
};
const when = (iso: string) => `${iso.slice(0, 10)} ${iso.slice(11, 19)}`;

/** Entries still on the phone only (pending, sending or rejected by the server). */
export function PendingScreen() {
  const unsynced = useSyncStore((s) => s.unsynced);
  const rejectedIds = unsynced.filter((e) => e.status === 'rejected').map((e) => e.id);

  useEffect(() => {
    void syncStore.getState().loadUnsynced();
  }, []);

  return (
    <Screen padded={false}>
      <BackHeader title="Pending" />
      <FlatList
        className="flex-1"
        data={unsynced}
        keyExtractor={(e) => e.id}
        contentContainerClassName="gap-2 px-6 pb-6"
        ListEmptyComponent={<Text className="py-8 text-center text-app-text-muted">Nothing waiting to sync.</Text>}
        renderItem={({ item }) => (
          <View className="rounded-2xl border border-app-border bg-app-surface px-4 py-3">
            <View className="flex-row justify-between">
              <Text className="font-semibold text-app-text">
                {item.employeeName} · #{item.employeeCode}
              </Text>
              <Text className={item.status === 'rejected' ? 'text-app-danger' : 'text-app-text-muted'}>
                {STATUS[item.status]}
              </Text>
            </View>
            <Text className="text-sm text-app-text-muted">{when(item.recordedAt)}</Text>
            {item.rejectReason ? <Text className="text-sm text-app-danger">{item.rejectReason}</Text> : null}
          </View>
        )}
      />
      <View className="gap-3 border-t border-app-border px-6 py-4">
        {rejectedIds.length ? (
          <Button
            label={`Retry ${rejectedIds.length} rejected`}
            variant="secondary"
            onPress={() => void syncStore.getState().retry(rejectedIds)}
          />
        ) : null}
        <SyncBar />
      </View>
    </Screen>
  );
}
