import { useEffect } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import type { LocalBatch } from '@/features/time-entries/model/types';
import { BackHeader } from '@/ui/back-header';
import { Screen } from '@/ui/screen';
import { syncStore, useSyncStore } from '../viewmodel/useSyncStore';
import { SyncBar } from './sync-bar';

const STATUS: Record<LocalBatch['status'], string> = { sending: 'Sending', done: 'Done', failed: 'Failed' };
const at = (ms: number) => new Date(ms).toLocaleString();

/** Upload history: one row per batch sent to the server, with the server's per-entry result. */
export function BatchesScreen() {
  const batches = useSyncStore((s) => s.batches);
  const detail = useSyncStore((s) => s.batchDetail);

  useEffect(() => {
    void syncStore.getState().loadBatches();
  }, []);

  return (
    <Screen padded={false}>
      <BackHeader title="Batches" />
      <FlatList
        className="flex-1"
        data={batches}
        keyExtractor={(b) => b.id}
        contentContainerClassName="gap-2 px-6 pb-6"
        ListEmptyComponent={<Text className="py-8 text-center text-app-text-muted">No batch sent yet.</Text>}
        renderItem={({ item }) => {
          const open = detail?.batch.id === item.id;
          return (
            <Pressable
              accessibilityRole="button"
              onPress={() => void syncStore.getState().loadBatch(item.id)}
              className="gap-1 rounded-2xl border border-app-border bg-app-surface px-4 py-3"
            >
              <View className="flex-row justify-between">
                <Text className="font-semibold text-app-text">
                  {item.entryCount} {item.entryCount === 1 ? 'entry' : 'entries'}
                </Text>
                <Text
                  className={
                    item.status === 'done'
                      ? 'text-app-success'
                      : item.status === 'failed'
                        ? 'text-app-danger'
                        : 'text-app-text-muted'
                  }
                >
                  {STATUS[item.status]}
                </Text>
              </View>
              <Text className="text-sm text-app-text-muted">
                {at(item.createdAtMs)} · {item.attempts} {item.attempts === 1 ? 'attempt' : 'attempts'}
              </Text>
              {item.status === 'done' ? (
                <Text className="text-sm text-app-text-muted">
                  {item.acceptedCount} accepted · {item.duplicateCount} duplicate · {item.rejectedCount} rejected
                </Text>
              ) : null}
              {item.lastError && item.status !== 'done' ? (
                <Text className="text-sm text-app-danger">{item.lastError}</Text>
              ) : null}
              <Text className="text-xs text-app-text-muted">{item.id}</Text>
              {open
                ? detail.entries.map((e) => (
                    <Text key={e.id} className="text-sm text-app-text">
                      {e.recordedAt.slice(11, 19)} · {e.employeeName} · {e.result ?? e.status}
                      {e.rejectReason ? ` (${e.rejectReason})` : ''}
                    </Text>
                  ))
                : null}
            </Pressable>
          );
        }}
      />
      <View className="border-t border-app-border px-6 py-4">
        <SyncBar />
      </View>
    </Screen>
  );
}
