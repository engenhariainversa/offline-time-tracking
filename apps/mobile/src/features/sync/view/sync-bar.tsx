import { Text, View } from 'react-native';
import { Button } from '@/ui/button';
import { useShallow } from 'zustand/react/shallow';
import { syncStore, useSyncStore } from '../viewmodel/useSyncStore';

const time = (ms: number) => new Date(ms).toLocaleTimeString();

/** Queue status and the manual "Sync now". */
export function SyncBar() {
  const { counts, syncing, lastError, lastSyncAtMs, networkOk } = useSyncStore(
    useShallow((s) => ({
      counts: s.counts,
      syncing: s.syncing,
      lastError: s.lastError,
      lastSyncAtMs: s.lastSyncAtMs,
      networkOk: s.networkOk,
    })),
  );
  const waiting = counts.pending + counts.inBatch;
  return (
    <View className="gap-2">
      <View className="flex-row items-center justify-between">
        <Text className="text-sm text-app-text-muted">
          {waiting === 0 ? 'All entries synced' : `${waiting} pending`}
          {counts.rejected ? ` · ${counts.rejected} rejected` : ''}
          {lastSyncAtMs ? ` · last sync ${time(lastSyncAtMs)}` : ''}
        </Text>
        <Text className={`text-xs font-semibold ${networkOk ? 'text-app-success' : 'text-app-danger'}`}>
          {networkOk ? 'Online' : 'Offline'}
        </Text>
      </View>
      {lastError ? <Text className="text-xs text-app-danger">{lastError}</Text> : null}
      <Button
        label="Sync now"
        variant="secondary"
        busy={syncing}
        onPress={() => void syncStore.getState().flush({ force: true })}
      />
    </View>
  );
}
