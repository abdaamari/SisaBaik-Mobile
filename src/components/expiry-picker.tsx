import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { StyleSheet, View } from 'react-native';

import { useLanguage } from '@/lib/i18n';
import { TimeWheel } from './time-wheel';

/**
 * Cross-platform date + TimeWheel expiry picker (iOS & Android).
 * Uses native date selector paired with the lightweight SisaBaik TimeWheel.
 */
export function ExpiryPicker({
  value,
  minimumDate,
  onValueChange,
}: {
  value: Date;
  minimumDate?: Date;
  onValueChange: (value: Date) => void;
}) {
  const { pick } = useLanguage();

  return (
    <View style={styles.wrap}>
      <DateTimePicker
        value={value}
        minimumDate={minimumDate}
        mode="date"
        presentation="inline"
        onValueChange={(_, next) =>
          onValueChange(
            new Date(
              next.getFullYear(),
              next.getMonth(),
              next.getDate(),
              value.getHours(),
              value.getMinutes()
            )
          )
        }
      />
      <TimeWheel
        hours={value.getHours()}
        minutes={value.getMinutes()}
        minuteStep={5}
        label={pick('Waktu batas konsumsi (WIB)', 'Best-before time')}
        onChange={(h, m) =>
          onValueChange(
            new Date(value.getFullYear(), value.getMonth(), value.getDate(), h, m)
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 10,
  },
});
