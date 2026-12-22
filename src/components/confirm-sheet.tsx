import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { jakartaFont } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { hapticImpact, hapticWarning } from '@/lib/haptics';
import { useLanguage } from '@/lib/i18n';
import { SlideCommit } from './slide-commit';
import { SpringPressable } from './spring-pressable';

export type ConfirmSheetTone = 'primary' | 'danger' | 'warning' | 'success';

export type ConfirmSheetBullet = {
  icon: keyof typeof Ionicons.glyphMap;
  text: string;
};

export type ConfirmSheetProps = {
  visible: boolean;
  tone?: ConfirmSheetTone;
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle?: string;
  bullets?: ConfirmSheetBullet[];
  confirmLabel: string;
  cancelLabel?: string;
  confirmDisabled?: boolean;
  confirmMode?: 'button' | 'slide';
  loading?: boolean;
  children?: ReactNode;
  onConfirm: () => void;
  onClose: () => void;
};

export function ConfirmSheet({
  visible,
  tone = 'primary',
  icon,
  title,
  subtitle,
  bullets,
  confirmLabel,
  cancelLabel,
  confirmDisabled = false,
  confirmMode = 'button',
  loading = false,
  children,
  onConfirm,
  onClose,
}: ConfirmSheetProps) {
  const theme = useTheme();
  const { pick } = useLanguage();
  const { bottom } = useSafeAreaInsets();
  const resolvedCancelLabel = cancelLabel ?? pick('Batal', 'Cancel');

  const palette =
    tone === 'danger'
      ? {
          softBg: theme.destructiveSoft,
          softInk: theme.destructiveInk,
          buttonBg: theme.destructive,
          buttonInk: theme.primaryForeground,
        }
      : tone === 'warning'
        ? {
            softBg: theme.soonSoft,
            softInk: theme.soonInk,
            buttonBg: theme.primary,
            buttonInk: theme.primaryForeground,
          }
        : tone === 'success'
          ? {
              softBg: theme.freshSoft,
              softInk: theme.freshInk,
              buttonBg: theme.fresh,
              buttonInk: theme.primaryForeground,
            }
          : {
              softBg: theme.secondary,
              softInk: theme.primary,
              buttonBg: theme.primary,
              buttonInk: theme.primaryForeground,
            };

  const handleClose = () => {
    if (!loading) onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        style={styles.root}
        behavior="padding"
      >
        <Pressable
          style={styles.backdrop}
          onPress={handleClose}
          accessibilityRole="button"
          accessibilityLabel={pick('Tutup dialog', 'Close dialog')}
        />

        <View
          style={[
            styles.card,
            {
              backgroundColor: theme.card,
              borderColor: theme.border,
              paddingBottom: Math.max(bottom, 16) + 8,
            },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: theme.border }]} />

          <View style={styles.header}>
            <View style={[styles.iconBox, { backgroundColor: palette.softBg }]}>
              <Ionicons name={icon} size={24} color={palette.softInk} />
            </View>
            <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
            {subtitle ? (
              <Text style={[styles.subtitle, { color: theme.textSecondary }]} numberOfLines={3}>
                {subtitle}
              </Text>
            ) : null}
          </View>

          {bullets && bullets.length > 0 ? (
            <View style={[styles.noticeBox, { backgroundColor: palette.softBg }]}>
              {bullets.map((item) => (
                <View key={item.text} style={styles.bulletRow}>
                  <Ionicons name={item.icon} size={16} color={palette.softInk} style={styles.bulletIcon} />
                  <Text style={[styles.bulletText, { color: palette.softInk }]}>{item.text}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {children}

          <View style={styles.actions}>
            {confirmMode === 'slide' ? (
              <SlideCommit
                label={confirmLabel}
                icon={icon}
                tone={tone === 'success' ? 'fresh' : 'primary'}
                loading={loading}
                disabled={confirmDisabled}
                onCommit={onConfirm}
              />
            ) : (
              <SpringPressable
                disabled={loading || confirmDisabled}
                scaleTo={0.965}
                haptic={false}
                onPress={() => {
                  if (tone === 'danger') hapticWarning();
                  else hapticImpact();
                  onConfirm();
                }}
                accessibilityRole="button"
                style={[
                  styles.confirmBtn,
                  {
                    backgroundColor: palette.buttonBg,
                    opacity: loading || confirmDisabled ? 0.5 : 1,
                  },
                ]}
              >
                {loading ? (
                  <ActivityIndicator color={palette.buttonInk} size="small" />
                ) : (
                  <Text style={[styles.confirmText, { color: palette.buttonInk }]}>{confirmLabel}</Text>
                )}
              </SpringPressable>
            )}

            <SpringPressable
              disabled={loading}
              scaleTo={0.965}
              onPress={handleClose}
              accessibilityRole="button"
              style={[
                styles.cancelBtn,
                {
                  backgroundColor: theme.muted,
                  borderColor: theme.border,
                  opacity: loading ? 0.5 : 1,
                },
              ]}
            >
              <Text style={[styles.cancelText, { color: theme.text }]}>{resolvedCancelLabel}</Text>
            </SpringPressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(8, 18, 36, 0.5)',
  },
  card: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderBottomWidth: 0,
    paddingHorizontal: 20,
    paddingTop: 10,
    gap: 16,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4.5,
    borderRadius: 3,
    marginBottom: 4,
  },
  header: {
    alignItems: 'center',
    gap: 6,
  },
  iconBox: {
    width: 52,
    height: 52,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  title: {
    fontFamily: jakartaFont('extrabold'),
    fontSize: 20,
    letterSpacing: -0.4,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: jakartaFont('semibold'),
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: 'center',
  },
  noticeBox: {
    borderRadius: 16,
    padding: 14,
    gap: 10,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
  },
  bulletIcon: {
    marginTop: 2,
  },
  bulletText: {
    flex: 1,
    fontFamily: jakartaFont('semibold'),
    fontSize: 13.5,
    lineHeight: 19,
  },
  actions: {
    gap: 10,
    marginTop: 2,
  },
  confirmBtn: {
    minHeight: 48,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
  },
  confirmText: {
    fontFamily: jakartaFont('bold'),
    fontSize: 15,
  },
  cancelBtn: {
    minHeight: 46,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
  },
  cancelText: {
    fontFamily: jakartaFont('bold'),
    fontSize: 14.5,
  },
});
