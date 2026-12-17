import Ionicons from '@expo/vector-icons/Ionicons';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fontFamily, jakartaFont } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { hapticError, hapticSuccess } from '@/lib/haptics';
import { SpringPressable } from './spring-pressable';

export type ToastTone = 'success' | 'info' | 'error';

export type ToastOptions = {
  title: string;
  message?: string;
  tone?: ToastTone;
  duration?: number;
};

type ToastState = ToastOptions & { id: number };

type ToastContextValue = {
  show: (options: ToastOptions) => void;
  hide: () => void;
};

const ToastContext = createContext<ToastContextValue>({
  show: () => {},
  hide: () => {},
});

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();

  const [toast, setToast] = useState<ToastState | null>(null);
  const seq = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = () => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  };

  const hide = useCallback(() => {
    clearTimer();
    setToast(null);
  }, []);

  const show = useCallback(
    (options: ToastOptions) => {
      clearTimer();
      seq.current += 1;
      const next: ToastState = {
        id: seq.current,
        tone: 'success',
        duration: 3200,
        ...options,
      };
      setToast(next);
      if (next.tone === 'error') hapticError();
      else if (next.tone === 'success') hapticSuccess();
      timer.current = setTimeout(() => {
        setToast((current) => (current?.id === next.id ? null : current));
      }, next.duration);
    },
    []
  );

  useEffect(() => () => clearTimer(), []);

  const tone = toast?.tone ?? 'success';
  const palette =
    tone === 'error'
      ? { bg: theme.destructiveSoft, ink: theme.destructiveInk, icon: 'alert-circle' as const }
      : tone === 'info'
        ? { bg: theme.secondary, ink: theme.primary, icon: 'information-circle' as const }
        : { bg: theme.freshSoft, ink: theme.freshInk, icon: 'checkmark-circle' as const };

  return (
    <ToastContext.Provider value={{ show, hide }}>
      {children}
      {toast ? (
        <View
          pointerEvents="box-none"
          style={[styles.overlay, { top: Math.max(insets.top, 12) + 6 }]}
        >
          <Animated.View
            key={toast.id}
            entering={reducedMotion ? undefined : FadeInUp.duration(220)}
            exiting={reducedMotion ? undefined : FadeOutUp.duration(180)}
            style={styles.toastWrap}
          >
            <SpringPressable
              onPress={hide}
              scaleTo={0.975}
              accessibilityRole="alert"
              style={[
                styles.card,
                { backgroundColor: theme.card, borderColor: theme.border },
              ]}
            >
              <View style={[styles.iconBox, { backgroundColor: palette.bg }]}>
                <Ionicons name={palette.icon} size={20} color={palette.ink} />
              </View>
              <View style={styles.copy}>
                <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
                  {toast.title}
                </Text>
                {toast.message ? (
                  <Text style={[styles.message, { color: theme.textSecondary }]} numberOfLines={2}>
                    {toast.message}
                  </Text>
                ) : null}
              </View>
              <Ionicons name="close" size={16} color={theme.textSecondary} />
            </SpringPressable>
          </Animated.View>
        </View>
      ) : null}
    </ToastContext.Provider>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    left: 14,
    right: 14,
    alignItems: 'center',
    zIndex: 999,
  },
  toastWrap: {
    width: '100%',
    maxWidth: 440,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 11,
    paddingHorizontal: 13,
    borderRadius: 18,
    borderWidth: 1,
    ...Platform.select({
      ios: {
        shadowColor: '#0E2447',
        shadowOpacity: 0.14,
        shadowRadius: 18,
        shadowOffset: { width: 0, height: 8 },
      },
      android: { elevation: 10 },
      default: { boxShadow: '0 10px 26px rgba(14, 36, 71, 0.14)' },
    }),
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontFamily: jakartaFont('bold'),
    fontSize: 14,
    letterSpacing: -0.2,
  },
  message: {
    fontFamily,
    fontSize: 12.5,
    lineHeight: 17,
  },
});
