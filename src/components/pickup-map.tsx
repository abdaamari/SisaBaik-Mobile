import Constants from 'expo-constants';
import { Platform } from 'react-native';
import MapView, { Marker, type LatLng } from 'react-native-maps';
import { PickupMap as MapLink } from './pickup-map.web';

export function PickupMap({ latitude, longitude, title }: LatLng & { title?: string }) {
  const coordinate = { latitude, longitude };
  if (Platform.OS === 'android' && !Constants.expoConfig?.extra?.androidMaps) {
    return <MapLink {...coordinate} />;
  }
  return (
    <MapView
      pointerEvents={title ? 'auto' : 'none'}
      liteMode={!title}
      style={{ height: title ? 220 : 160, borderRadius: 16 }}
      initialRegion={{ ...coordinate, latitudeDelta: 0.012, longitudeDelta: 0.012 }}
    >
      <Marker coordinate={coordinate} title={title} />
    </MapView>
  );
}
