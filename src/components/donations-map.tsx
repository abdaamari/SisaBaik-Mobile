import Ionicons from '@expo/vector-icons/Ionicons';
import Constants from 'expo-constants';
import { Image } from 'expo-image';
import { useMemo, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';

import { fontFamily, jakartaFont, Theme } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { hapticSelection } from '@/lib/haptics';
import { categoryLabel, unitLabel, useLanguage } from '@/lib/i18n';
import { DonationsMap as WebDonationsMap } from './donations-map.web';
import { SpringPressable } from './spring-pressable';

export type MapDonationItem = {
  id: string;
  food_name: string;
  category: string;
  quantity: number;
  unit: string;
  pickup_address: string;
  image_url: string | null;
  latitude: number | null;
  longitude: number | null;
  profiles: { organization_name: string } | null;
};

export function distanceKm(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number }
) {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function formatDistance(km: number) {
  return km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`;
}

export function DonationsMap({
  donations,
  userLocation,
  onSelectDonation,
}: {
  donations: MapDonationItem[];
  userLocation: { latitude: number; longitude: number } | null;
  onSelectDonation: (id: string) => void;
}) {
  const theme = useTheme();
  const { lang, pick } = useLanguage();
  const pinned = useMemo(
    () => donations.filter((d) => d.latitude !== null && d.longitude !== null),
    [donations]
  );
  const [selectedId, setSelectedId] = useState<string | null>(pinned[0]?.id ?? null);

  if (Platform.OS === 'android' && !Constants.expoConfig?.extra?.androidMaps) {
    return (
      <WebDonationsMap
        donations={donations}
        userLocation={userLocation}
        onSelectDonation={onSelectDonation}
      />
    );
  }

  if (pinned.length === 0) {
    return (
      <View style={[styles.emptyCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <View style={[styles.emptyIcon, { backgroundColor: theme.secondary }]}>
          <Ionicons name="map-outline" size={26} color={theme.primary} />
        </View>
        <Text style={[styles.emptyTitle, { color: theme.text }]}>
          {pick('Belum ada titik peta', 'No map pins yet')}
        </Text>
        <Text style={[styles.emptyBody, { color: theme.textSecondary }]}>
          {pick(
            'Donasi pada halaman ini belum menyertakan koordinat peta. Gunakan tampilan Daftar untuk melihat alamat pengambilan.',
            'Donations on this page do not include map coordinates yet. Use the List view to see pickup addresses.'
          )}
        </Text>
      </View>
    );
  }

  const selected = pinned.find((d) => d.id === selectedId) ?? pinned[0];
  const centerLat = userLocation?.latitude ?? pinned[0].latitude!;
  const centerLon = userLocation?.longitude ?? pinned[0].longitude!;
  const selectedDist =
    userLocation && selected.latitude !== null && selected.longitude !== null
      ? formatDistance(distanceKm(userLocation, { latitude: selected.latitude, longitude: selected.longitude }))
      : null;

  return (
    <View style={styles.wrapper}>
      <View style={[styles.mapFrame, { borderColor: theme.border }]}>
        <MapView
          style={styles.map}
          showsUserLocation={Boolean(userLocation)}
          initialRegion={{
            latitude: centerLat,
            longitude: centerLon,
            latitudeDelta: 0.08,
            longitudeDelta: 0.08,
          }}
        >
          {pinned.map((item) => (
            <Marker
              key={item.id}
              coordinate={{ latitude: item.latitude!, longitude: item.longitude! }}
              title={item.food_name}
              description={`${item.quantity} ${unitLabel(item.unit, lang)} · ${item.profiles?.organization_name ?? pick('Penyedia', 'Provider')}`}
              pinColor={item.id === selected.id ? theme.primary : '#E05A2B'}
              onPress={() => {
                hapticSelection();
                setSelectedId(item.id);
              }}
            />
          ))}
        </MapView>

        <View style={[styles.countPill, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Ionicons name="location" size={14} color={theme.primary} />
          <Text style={[styles.countText, { color: theme.text }]}>
            {pick(
              `${pinned.length} titik donasi`,
              `${pinned.length} donation ${pinned.length === 1 ? 'pin' : 'pins'}`
            )}
          </Text>
        </View>
      </View>

      {/* Selected Donation Preview Card */}
      <SpringPressable
        onPress={() => onSelectDonation(selected.id)}
        scaleTo={0.98}
        accessibilityRole="button"
        style={[
          styles.previewCard,
          { backgroundColor: theme.card, borderColor: theme.border },
        ]}
      >
        {selected.image_url ? (
          <Image source={selected.image_url} cachePolicy="memory-disk" contentFit="cover" style={styles.thumb} />
        ) : (
          <View style={[styles.thumbPlaceholder, { backgroundColor: theme.secondary }]}>
            <Ionicons name="restaurant-outline" size={24} color={theme.primary} />
          </View>
        )}

        <View style={styles.previewCopy}>
          <Text style={[styles.previewName, { color: theme.text }]} numberOfLines={1}>
            {selected.food_name}
          </Text>
          <Text style={[styles.previewMeta, { color: theme.textSecondary }]} numberOfLines={1}>
            {selected.profiles?.organization_name ?? pick('Penyedia', 'Provider')} · {selected.quantity} {unitLabel(selected.unit, lang)}
          </Text>
          <View style={styles.previewPills}>
            {selectedDist ? (
              <View style={[styles.distPill, { backgroundColor: theme.freshSoft }]}>
                <Ionicons name="navigate" size={11} color={theme.freshInk} />
                <Text style={[styles.distText, { color: theme.freshInk }]}>{selectedDist}</Text>
              </View>
            ) : null}
            <View style={[styles.catPill, { backgroundColor: theme.secondary }]}>
              <Text style={[styles.catText, { color: theme.secondaryForeground }]}>
                {categoryLabel(selected.category, lang)}
              </Text>
            </View>
          </View>
        </View>

        <View style={[styles.goBtn, { backgroundColor: theme.primary }]}>
          <Ionicons name="arrow-forward" size={18} color={theme.primaryForeground} />
        </View>
      </SpringPressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: 12 },
  mapFrame: {
    height: 340,
    borderRadius: Theme.radiusXL,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  map: { width: '100%', height: '100%' },
  countPill: {
    position: 'absolute',
    top: 12,
    left: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  countText: { fontFamily: jakartaFont('bold'), fontSize: 12 },

  previewCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 13,
    borderRadius: Theme.radiusXL,
    borderWidth: 1,
    boxShadow: '0 6px 18px rgba(18, 52, 114, 0.06)',
  },
  thumb: { width: 62, height: 62, borderRadius: 14 },
  thumbPlaceholder: { width: 62, height: 62, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  previewCopy: { flex: 1, gap: 4 },
  previewName: { fontFamily: jakartaFont('bold'), fontSize: 15.5, letterSpacing: -0.2 },
  previewMeta: { fontFamily, fontSize: 12.5 },
  previewPills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  distPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  distText: { fontFamily: jakartaFont('bold'), fontSize: 11.5 },
  catPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  catText: { fontFamily: jakartaFont('semibold'), fontSize: 11.5 },
  goBtn: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },

  emptyCard: {
    borderRadius: Theme.radiusXL,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  emptyIcon: { width: 52, height: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  emptyTitle: { fontFamily: jakartaFont('extrabold'), fontSize: 16 },
  emptyBody: { fontFamily, fontSize: 13.5, lineHeight: 20, textAlign: 'center', maxWidth: 280 },
});
