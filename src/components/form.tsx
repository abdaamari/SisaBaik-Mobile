import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { fontFamily, jakartaFont, Spacing, Theme } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function TextField({ label, ...props }: { label: string } & Omit<TextInputProps, 'style'>) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const search = props.inputMode === 'search';
  const icon = search ? 'search-outline' : props.secureTextEntry ? 'lock-closed-outline' : props.keyboardType === 'email-address' ? 'mail-outline' : null;

  return (
    <View style={styles.field}>
      {!search ? <Text style={[styles.label, { color: theme.text }]}>{label}</Text> : null}
      <View style={[styles.frame, { backgroundColor: theme.card, borderColor: focused ? theme.ring : theme.input }]}>
        {icon ? <Ionicons name={icon} size={20} color={focused ? theme.primary : theme.textSecondary} /> : null}
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={theme.textSecondary}
          selectionColor={theme.primary}
          {...props}
          secureTextEntry={props.secureTextEntry && !showPassword}
          onFocus={e => { setFocused(true); props.onFocus?.(e); }}
          onBlur={e => { setFocused(false); props.onBlur?.(e); }}
          style={[styles.input, props.multiline && styles.multiline, { color: theme.text }]}
        />
        {search && props.value ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Hapus pencarian"
            onPress={() => props.onChangeText?.('')} style={styles.eye}>
            <Ionicons name="close-circle" size={20} color={theme.textSecondary} />
          </Pressable>
        ) : null}
        {props.secureTextEntry ? (
          <Pressable accessibilityRole="button" accessibilityLabel={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
            onPress={() => setShowPassword(!showPassword)} style={styles.eye}>
            <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={21} color={theme.textSecondary} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export function SearchField({ label, placeholder, value, onSearch }: {
  label: string; placeholder: string; value: string; onSearch: (text: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const update = (text: string, submit = false) => {
    clearTimeout(timer.current);
    setDraft(text);
    const term = text.trim();
    if (term === value) return;
    if (submit || !term) onSearch(term);
    else timer.current = setTimeout(() => onSearch(term), 300);
  };
  return (
    <TextField inputMode="search" returnKeyType="search" autoCorrect={false} autoCapitalize="none"
      label={label} placeholder={placeholder} value={draft}
      onChangeText={update} onSubmitEditing={event => update(event.nativeEvent.text, true)} />
  );
}

export function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? theme.primary : theme.card,
          borderColor: selected ? theme.primary : theme.border,
          opacity: pressed ? 0.8 : 1,
        },
      ]}
    >
      <Text style={[styles.chipLabel, { color: selected ? theme.primaryForeground : theme.text }]}>
        {label}
      </Text>
    </Pressable>
  );
}

export function PrimaryButton({
  label,
  onPress,
  disabled = false,
  loading = false,
  variant = 'primary',
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  variant?: 'primary' | 'outline';
}) {
  const theme = useTheme();
  const outline = variant === 'outline';
  const scale = useSharedValue(1);
  const motion = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  return (
    <Animated.View style={motion}>
      <Pressable
        onPress={onPress}
        onPressIn={() => scale.set(withTiming(0.98, { duration: 80 }))}
        onPressOut={() => scale.set(withTiming(1, { duration: 150 }))}
        disabled={disabled || loading}
        accessibilityRole="button"
        accessibilityState={{ disabled: disabled || loading }}
        style={({ pressed }) => [
          styles.button,
          outline
            ? { backgroundColor: theme.card, borderWidth: 1, borderColor: theme.input }
            : { backgroundColor: theme.primary },
          { opacity: disabled || loading ? 0.5 : pressed ? 0.85 : 1 },
        ]}
      >
        {loading ? (
          <ActivityIndicator color={outline ? theme.text : theme.primaryForeground} />
        ) : (
          <Text style={[styles.buttonLabel, { color: outline ? theme.primary : theme.primaryForeground }]}>
            {label}
          </Text>
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  field: {
    gap: Spacing.two,
  },
  label: {
    fontFamily: jakartaFont('bold'),
    fontSize: 14,
  },
  frame: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: Theme.radius,
    paddingHorizontal: Spacing.three,
    gap: 10,
  },
  input: {
    fontFamily,
    flex: 1,
    minWidth: 0,
    minHeight: 50,
    paddingVertical: 12,
    outlineStyle: 'solid',
    outlineWidth: 0,
    fontSize: 16,
  },
  eye: { width: 44, height: 44, marginRight: -12, justifyContent: 'center', alignItems: 'center' },
  multiline: { minHeight: 82, textAlignVertical: 'top' },
  chip: {
    minHeight: 44,
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  chipLabel: {
    fontFamily: jakartaFont('semibold'),
    fontSize: 14,
  },
  button: {
    borderRadius: 999,
    minHeight: 52,
    padding: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  buttonLabel: {
    fontFamily: jakartaFont('bold'),
    fontSize: 16,
    textAlign: 'center',
  },
});
