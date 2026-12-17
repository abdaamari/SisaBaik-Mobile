import { Linking } from 'react-native';
import type { LatLng } from 'react-native-maps';

import { useLanguage } from '@/lib/i18n';
import { PrimaryButton } from './form';

export function PickupMap({ latitude, longitude }: LatLng) {
  const { pick } = useLanguage();
  return (
    <PrimaryButton
      label={pick('Lihat titik di Google Maps', 'View location on Google Maps')}
      variant="outline"
      onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`)}
    />
  );
}
