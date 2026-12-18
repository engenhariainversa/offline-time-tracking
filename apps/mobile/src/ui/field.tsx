import { Text, TextInput, View, type TextInputProps } from 'react-native';
import { tokens } from '@/theme/tokens';
import { useSchemeName } from './theme-provider';

type Props = TextInputProps & { label: string };

export function Field({ label, className = '', ...input }: Props) {
  const colors = tokens[useSchemeName()];
  return (
    <View className="gap-1.5">
      <Text className="text-sm text-app-text-muted">{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.textMuted}
        className={`rounded-xl border border-app-border bg-app-surface px-4 py-3 text-app-text ${className}`}
        {...input}
      />
    </View>
  );
}
