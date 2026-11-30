import { useEffect, useRef } from 'react';
import { StyleSheet, type ViewStyle } from 'react-native';
import MapView, { Polyline } from 'react-native-maps';
import { colors } from '../lib/theme';

type Coord = { latitude: number; longitude: number };

/** Mapa com o trajeto. Em `follow`, acompanha o usuário durante a gravação. */
export function RouteMap({ coords, follow = false, style }: { coords: Coord[]; follow?: boolean; style?: ViewStyle }) {
  const ref = useRef<MapView>(null);

  useEffect(() => {
    if (follow || coords.length < 2) return;
    ref.current?.fitToCoordinates(coords, {
      edgePadding: { top: 40, right: 40, bottom: 40, left: 40 },
      animated: false,
    });
  }, [coords, follow]);

  const last = coords[coords.length - 1];
  return (
    <MapView
      ref={ref}
      style={[StyleSheet.absoluteFill, style]}
      showsUserLocation
      followsUserLocation={follow}
      initialRegion={
        last ? { latitude: last.latitude, longitude: last.longitude, latitudeDelta: 0.01, longitudeDelta: 0.01 } : undefined
      }
      onMapReady={() => {
        if (!follow && coords.length >= 2) {
          ref.current?.fitToCoordinates(coords, { edgePadding: { top: 40, right: 40, bottom: 40, left: 40 }, animated: false });
        }
      }}
    >
      {coords.length >= 2 && <Polyline coordinates={coords} strokeColor={colors.primary} strokeWidth={5} />}
    </MapView>
  );
}
