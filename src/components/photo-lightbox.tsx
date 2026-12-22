import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useEffect } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { jakartaFont } from '@/constants/theme';
import { useLanguage } from '@/lib/i18n';
import { SpringPressable } from './spring-pressable';

export function PhotoLightbox({
  uri,
  caption,
  visible,
  onClose,
}: {
  uri: string | null | undefined;
  caption?: string;
  visible: boolean;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { pick } = useLanguage();
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(reducedMotion ? 1 : 0.92);
  const opacity = useSharedValue(reducedMotion ? 1 : 0);

  useEffect(() => {
    if (!visible) return;
    if (reducedMotion) {
      scale.set(1);
      opacity.set(1);
      return;
    }
    scale.set(0.92);
    opacity.set(0);
    scale.set(withSpring(1, { damping: 16, stiffness: 260, mass: 0.78 }));
    opacity.set(withTiming(1, { duration: 180, easing: Easing.out(Easing.cubic) }));
  }, [visible, reducedMotion, scale, opacity]);

  const stageStyle = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ scale: scale.get() }],
  }));

  if (!uri) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={pick('Tutup tampilan foto', 'Close photo viewer')}
        />

        <View style={[styles.topBar, { paddingTop: Math.max(insets.top, 16) + 6 }]}>
          <SpringPressable
            onPress={onClose}
            scaleTo={0.88}
            accessibilityRole="button"
            accessibilityLabel={pick('Tutup', 'Close')}
            style={styles.closeBtn}
          >
            <Ionicons name="close" size={22} color="#FFFFFF" />
          </SpringPressable>
        </View>

        <Animated.View pointerEvents="none" style={[styles.imageStage, stageStyle]}>
          <Image
            source={uri}
            cachePolicy="memory-disk"
            contentFit="contain"
            style={styles.fullImage}
            accessibilityLabel={caption ?? pick('Foto donasi', 'Donation photo')}
          />
        </Animated.View>

        {caption ? (
          <View style={[styles.captionWrap, { paddingBottom: Math.max(insets.bottom, 20) + 8 }]}>
            <View style={styles.captionPill}>
              <Text style={styles.captionText} numberOfLines={2}>
                {caption}
              </Text>
            </View>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: 'rgba(6, 14, 28, 0.94)',
    justifyContent: 'space-between',
  },
  topBar: {
    paddingHorizontal: 18,
    alignItems: 'flex-end',
    zIndex: 2,
  },
  closeBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageStage: {
    flex: 1,
    paddingHorizontal: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullImage: {
    width: '100%',
    height: '100%',
  },
  captionWrap: {
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  captionPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.24)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
  },
  captionText: {
    color: '#FFFFFF',
    fontFamily: jakartaFont('bold'),
    fontSize: 13.5,
    textAlign: 'center',
  },
});
