import { Text } from 'react-native';

import { fontFamily } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { Card, Screen } from './screen';

export function Placeholder({ title, note }: { title: string; note: string }) {
  const theme = useTheme();

  return (
    <Screen title={title}>
      <Card>
        <Text style={{ fontFamily, color: theme.textSecondary, fontSize: 16, lineHeight: 24 }}>
          {note}
        </Text>
      </Card>
    </Screen>
  );
}
