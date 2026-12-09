import { Text } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { Screen } from './screen';

export function Placeholder({ title, note }: { title: string; note: string }) {
  const theme = useTheme();

  return (
    <Screen title={title}>
      <Text style={{ color: theme.textSecondary, fontSize: 15, lineHeight: 22 }}>{note}</Text>
    </Screen>
  );
}
