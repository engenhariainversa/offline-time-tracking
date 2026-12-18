import { useRouter } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

export function BackHeader({ title }: { title: string }) {
  const router = useRouter();
  return (
    <View className="flex-row items-center gap-3 px-6 pb-3 pt-4">
      <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} className="py-1">
        <Text className="text-lg font-semibold text-app-primary">‹ Back</Text>
      </Pressable>
      <Text className="text-2xl font-bold text-app-text">{title}</Text>
    </View>
  );
}
