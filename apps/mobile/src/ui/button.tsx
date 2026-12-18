import { ActivityIndicator, Pressable, Text } from 'react-native';
import { tokens } from '@/theme/tokens';
import { useSchemeName } from './theme-provider';

type Props = {
  label: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'secondary';
  className?: string;
};

export function Button({ label, onPress, busy = false, disabled = false, variant = 'primary', className = '' }: Props) {
  const colors = tokens[useSchemeName()];
  const base = variant === 'primary' ? 'bg-app-primary' : 'border border-app-border bg-app-surface';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={onPress}
      className={`items-center rounded-xl px-4 py-3 active:opacity-80 ${base} ${disabled ? 'opacity-50' : ''} ${className}`}
    >
      {busy ? (
        <ActivityIndicator color={variant === 'primary' ? colors.bg : colors.text} />
      ) : (
        <Text className={`font-semibold ${variant === 'primary' ? 'text-app-bg' : 'text-app-text'}`}>{label}</Text>
      )}
    </Pressable>
  );
}
