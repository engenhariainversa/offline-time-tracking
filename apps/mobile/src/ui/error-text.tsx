import { Text } from 'react-native';

export function ErrorText({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <Text accessibilityRole="alert" className="text-app-danger">
      {message}
    </Text>
  );
}
