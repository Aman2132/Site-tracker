import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE, type MapMarker } from 'react-native-maps';

import InitialsAvatar from '@/components/common/InitialsAvatar';
import { SITE_CREW } from '@/constants/config';
import { colors, fontFamily, radius, shadow, spacing } from '@/constants/theme';
import { timeAgo } from '@/utils/formatters';
import { SiteCrewMember } from '@/utils/siteCrew';

interface SiteCrewMapProps {
  crew: SiteCrewMember[];
  /** My own last shared position, to centre on when nobody else is placed. */
  me?: { lat: number; lng: number };
  now: number;
  /** Fill the screen (Map tab) instead of a fixed-height card. */
  fill?: boolean;
  onSelectMember?: (member: SiteCrewMember) => void;
}

const toLatLng = (point: { lat: number; lng: number }) => ({ latitude: point.lat, longitude: point.lng });
const AVATAR_ANCHOR = { x: 0.5, y: 0.5 };
type PlacedSiteCrewMember = SiteCrewMember & { position: NonNullable<SiteCrewMember['position']> };

function SiteCrewMarker({ member, now, onSelectMember }: {
  member: PlacedSiteCrewMember;
  now: number;
  onSelectMember?: SiteCrewMapProps['onSelectMember'];
}) {
  const marker = useRef<MapMarker>(null);
  const [failedAvatar, setFailedAvatar] = useState<string>();
  const { avatar, color, name, position } = member;
  const imageUri = avatar === failedAvatar ? undefined : avatar;
  const here = member.status === 'here';

  // Android snapshots the marker view as a bitmap. Update it on layout and
  // when the avatar is ready, without redrawing all pins as locations arrive.
  const redraw = useCallback(() => marker.current?.redraw(), []);
  useEffect(() => {
    redraw();
  }, [redraw, imageUri, name, color]);

  return (
    <Marker
      ref={marker}
      identifier={member.id}
      coordinate={toLatLng(position)}
      anchor={AVATAR_ANCHOR}
      tracksViewChanges={false}
      onPress={() => onSelectMember?.(member)}
      title={name}
      description={
        here
          ? `Here now · ${member.role}`
          : `No signal · last seen ${position.lastFixAt ? timeAgo(position.lastFixAt, now) : 'a while ago'}`
      }
      opacity={here ? 1 : 0.55}
    >
      <View collapsable={false} onLayout={redraw}>
        <InitialsAvatar
          name={name}
          color={color}
          imageUri={imageUri}
          size={SITE_CREW.mapMarkerAvatarSize}
          ringed
          imageProps={{ onLoad: redraw, onError: () => setFailedAvatar(imageUri), fadeDuration: 0 }}
        />
      </View>
    </Marker>
  );
}

/**
 * Where my site-mates are right now (and me, as the blue dot). Only people
 * checked in at this site and not on a break have a pin; someone whose phone
 * went quiet shows where they were last seen. Presentational: the controller
 * decides who is placed.
 */
export default function SiteCrewMap({ crew, me, now, fill, onSelectMember }: SiteCrewMapProps) {
  const mapRef = useRef<MapView>(null);
  const placed = useMemo(
    () => crew.filter((member): member is PlacedSiteCrewMember => member.position !== undefined),
    [crew]
  );
  const points = useMemo(
    () => [...placed.map(member => member.position), ...(me ? [me] : [])].map(toLatLng),
    [placed, me]
  );

  if (points.length === 0) return null;

  const fit = () => {
    if (points.length > 1) {
      mapRef.current?.fitToCoordinates(points, {
        edgePadding: { top: 48, right: 48, bottom: 48, left: 48 },
        animated: false,
      });
    }
  };

  return (
    <View style={[styles.card, fill ? styles.fill : shadow.sm]}>
      <View style={styles.header}>
        <Text style={styles.title}>Site map</Text>
        <Text style={styles.subtitle}>
          {placed.length === 0 ? 'Only you are sharing here' : `${placed.length} of your crew on the map`}
        </Text>
      </View>
      <MapView
        ref={mapRef}
        provider={PROVIDER_GOOGLE}
        style={fill ? styles.flex : styles.map}
        initialRegion={{
          ...points[0],
          latitudeDelta: SITE_CREW.mapSpanDeg,
          longitudeDelta: SITE_CREW.mapSpanDeg,
        }}
        onMapReady={fit}
        showsUserLocation
        showsMyLocationButton={false}
        toolbarEnabled={false}
        pitchEnabled={false}
        rotateEnabled={false}
      >
        {placed.map(member => (
          <SiteCrewMarker
            key={member.id}
            member={member}
            now={now}
            onSelectMember={onSelectMember}
          />
        ))}
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    marginTop: spacing.md,
    overflow: 'hidden',
  },
  header: { paddingHorizontal: spacing.md, paddingTop: spacing.md, paddingBottom: spacing.sm },
  title: { fontFamily: fontFamily.extrabold, fontSize: 15.5, color: colors.text },
  subtitle: { fontFamily: fontFamily.regular, fontSize: 12, color: colors.textMuted },
  map: { height: SITE_CREW.mapHeight },
  fill: { flex: 1, marginTop: 0, borderRadius: 0 },
  flex: { flex: 1 },
});
