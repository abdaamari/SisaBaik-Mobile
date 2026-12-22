import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { Platform, View } from 'react-native';

/** Cross-platform date+time picker; Android has no combined datetime picker, so stack date & time. */
export function ExpiryPicker({
  value,
  minimumDate,
  onValueChange,
}: {
  value: Date;
  minimumDate?: Date;
  onValueChange: (value: Date) => void;
}) {
  if (Platform.OS !== 'android') {
    return (
      <DateTimePicker
        value={value}
        minimumDate={minimumDate}
        mode="datetime"
        presentation="inline"
        onValueChange={(_, next) => onValueChange(next)}
      />
    );
  }
  return (
    <View>
      <DateTimePicker
        value={value}
        minimumDate={minimumDate}
        mode="date"
        presentation="inline"
        onValueChange={(_, next) =>
          onValueChange(
            new Date(next.getFullYear(), next.getMonth(), next.getDate(), value.getHours(), value.getMinutes())
          )
        }
      />
      <DateTimePicker
        value={value}
        mode="time"
        presentation="inline"
        onValueChange={(_, next) =>
          onValueChange(
            new Date(value.getFullYear(), value.getMonth(), value.getDate(), next.getHours(), next.getMinutes())
          )
        }
      />
    </View>
  );
}
