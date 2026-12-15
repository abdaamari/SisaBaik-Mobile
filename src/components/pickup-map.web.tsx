import { Linking } from 'react-native';
import type { LatLng } from 'react-native-maps';

import { PrimaryButton } from './form';

export function PickupMap({ latitude, longitude }: LatLng) {
  return (
    <PrimaryButton
      label="Lihat titik di Google Maps"
      variant="outline"
      onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`)}
    />
  );
}
