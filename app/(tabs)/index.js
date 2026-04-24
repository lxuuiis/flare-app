import React, { useState, useRef, useEffect, useMemo, useCallback, startTransition } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  ScrollView,
} from 'react-native';
import MapView, { Marker, PROVIDER_DEFAULT } from 'react-native-maps';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSpots } from '../../context/SpotsContext';
import { useAuth } from '../../context/AuthContext';
import * as Location from 'expo-location';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DARK_MAP_STYLE } from '../../utils/theme';

const CATEGORIES = ['All', 'Food', 'Art', 'Event', 'Vibe', 'Nature'];
const CATEGORY_EMOJI = { food: '🍔', art: '🎨', event: '🎉', vibe: '✨', nature: '🌿' };
const CATEGORY_COLOR = { food: '#F59E0B', art: '#EC4899', event: '#8B5CF6', vibe: '#7C3AED', nature: '#10B981' };

// How many markers to show based on zoom level (latitudeDelta)
// Very conservative caps – too many custom Image views inside Markers crash Apple Maps
function markerCap(latDelta) {
  if (latDelta > 2)    return 2;   // country/region level → top 2 only
  if (latDelta > 0.5)  return 3;   // wide city view → top 3
  if (latDelta > 0.3)  return 4;   // city level → top 4
  if (latDelta > 0.12) return 6;   // city overview
  if (latDelta > 0.05) return 10;  // neighbourhood
  if (latDelta > 0.02) return 15;  // block level
  return 20;                        // street level
}

// Group spots that are within radiusMeters of each other into one pin.
// The pin shown is the cluster leader (most engagement).
function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat/2)**2 + Math.cos(lat1*Math.PI/180)*Math.cos(lat2*Math.PI/180)*Math.sin(dLon/2)**2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
}

function clusterSpots(spots, radiusMeters = 10) {
  const score = s => (s.like_count || 0) * 2 + (s.spotted_count || 0) * 3 + (s.comment_count || 0);
  const clusters = [];
  for (const spot of spots) {
    const existing = clusters.find(c =>
      haversineMeters(c.leader.lat, c.leader.lng, spot.lat, spot.lng) <= radiusMeters
    );
    if (existing) {
      existing.count += 1;
      if (score(spot) > score(existing.leader)) existing.leader = spot;
    } else {
      clusters.push({ leader: spot, count: 1 });
    }
  }
  return clusters.map(c => ({ ...c.leader, cluster_count: c.count }));
}

// Module-level cache: URLs that have already been fetched into the native image cache.
// Using a module-level Set means it persists across re-renders without causing re-renders itself.
const prefetchedUrls = new Set();

const SpotPin = React.memo(function SpotPin({ spot, showPhoto }) {
  const isTrending = spot.is_trending === 1 || spot.like_count > 5;
  const clusterCount = (spot.spotted_count || 0) + 1;
  // Only render Image when the URL is already in the native cache (avoids mid-render load)
  const hasPhoto = showPhoto && !!spot.media_url;
  const catColor = CATEGORY_COLOR[spot.category?.toLowerCase()] || '#7C3AED';

  return (
    <View style={styles.pinWrapper}>
      <View style={[styles.pin, isTrending && styles.pinTrending]}>
        {hasPhoto ? (
          <Image
            source={{ uri: spot.media_url }}
            style={styles.pinPhoto}
            resizeMode="cover"
          />
        ) : (
          <View style={[styles.pinEmoji, { backgroundColor: catColor + '22' }]}>
            <Text style={styles.pinEmojiText}>
              {CATEGORY_EMOJI[spot.category?.toLowerCase()] || '📍'}
            </Text>
          </View>
        )}
        {hasPhoto && <View style={styles.pinPhotoOverlay} />}
      </View>
      {clusterCount > 1 && (
        <View style={styles.clusterBadge}>
          <Text style={styles.clusterBadgeText}>{clusterCount > 99 ? '99+' : clusterCount}</Text>
        </View>
      )}
      <View style={[styles.pinTail, isTrending && { borderTopColor: '#7C3AED' }]} />
    </View>
  );
});

// KEY CRASH FIX: tracksViewChanges is ALWAYS false.
// tracksViewChanges=true forces a native bitmap capture on EVERY animation frame (pan, zoom) → iOS OOM kill.
// Instead: each marker prefetches its image locally. Once in native cache, setImageReady(true)
// triggers ONE React re-render → ONE bitmap capture → image appears. No continuous capturing ever.
const SpotMarker = React.memo(function SpotMarker({ spot, onPress }) {
  const hasUrl = !!spot.media_url;
  const [imageReady, setImageReady] = useState(
    () => !!(hasUrl && prefetchedUrls.has(spot.media_url))
  );

  useEffect(() => {
    if (!hasUrl || imageReady) return;
    if (prefetchedUrls.has(spot.media_url)) { setImageReady(true); return; }
    let cancelled = false;
    Image.prefetch(spot.media_url)
      .then(() => { prefetchedUrls.add(spot.media_url); if (!cancelled) setImageReady(true); })
      .catch(() => { prefetchedUrls.add(spot.media_url); if (!cancelled) setImageReady(false); });
    return () => { cancelled = true; };
  }, [spot.media_url, hasUrl]);

  return (
    <Marker
      coordinate={{ latitude: spot.lat, longitude: spot.lng }}
      onPress={() => onPress(spot.id)}
      tracksViewChanges={false}
      anchor={{ x: 0.5, y: 1 }}
    >
      <SpotPin spot={spot} showPhoto={imageReady} />
    </Marker>
  );
}, (prev, next) =>
  prev.spot.id === next.spot.id
);

export default function MapScreen() {
  const router = useRouter();
  const { spots } = useSpots();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();

  const [selectedCategory, setSelectedCategory] = useState(null);
  const [userLocation, setUserLocation] = useState(null);
  // region state is ONLY for culling – never fed back to MapView as a controlled prop
  const [region, setRegion] = useState({ latitude: 37.7749, longitude: -122.4194, latitudeDelta: 0.05, longitudeDelta: 0.05 });
  const regionRef = useRef(region);
  const mapRef = useRef(null);

  // Only update region when panning/zooming STOPS – never during active gesture.
  // onRegionChange fires 60x/sec and remounts markers on every frame → iOS OOM crash.
  const handleRegionChangeComplete = useCallback((r) => {
    regionRef.current = r;
    // startTransition = low-priority update → React batches marker changes
    // without this, Fabric tries to insert all markers at once → NSRangeException crash
    startTransition(() => {
      setRegion(r);
    });
  }, []);

  useEffect(() => {
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return;
      const loc = await Location.getCurrentPositionAsync({});
      const { latitude, longitude } = loc.coords;
      setUserLocation({ latitude, longitude });
      const newRegion = { ...regionRef.current, latitude, longitude };
      regionRef.current = newRegion;
      setRegion(newRegion);
      // Fly to user location without controlling the map via prop
      mapRef.current?.animateToRegion(newRegion, 800);
    })();
  }, []);

  const filteredSpots = spots.filter(s =>
    !selectedCategory || s.category?.toLowerCase() === selectedCategory.toLowerCase()
  );

  // Destructure region to stable primitives so useMemo only re-runs when values actually change
  const { latitude: rLat, longitude: rLng, latitudeDelta: rLatD, longitudeDelta: rLngD } = region;

  // 1) Cluster spots within 10m → one pin per group
  // 2) Viewport culling with dynamic cap → prevents memory crash
  const visibleSpots = useMemo(() => {
    const cap = markerCap(rLatD);
    const latBuf = rLatD * 0.55;
    const lngBuf = rLngD * 0.55;
    const inBounds = filteredSpots.filter(s =>
      s.lat >= rLat - latBuf &&
      s.lat <= rLat + latBuf &&
      s.lng >= rLng - lngBuf &&
      s.lng <= rLng + lngBuf
    );
    const clustered = clusterSpots(inBounds);
    clustered.sort((a, b) => (b.like_count * 2 + (b.spotted_count || 0) * 3) - (a.like_count * 2 + (a.spotted_count || 0) * 3));
    return clustered.slice(0, cap);
  }, [filteredSpots, rLat, rLng, rLatD, rLngD]);

  return (
    <View style={styles.container}>
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFillObject}
        provider={PROVIDER_DEFAULT}
        customMapStyle={DARK_MAP_STYLE}
        initialRegion={region}
        onRegionChangeComplete={handleRegionChangeComplete}
        showsUserLocation
        showsMyLocationButton={false}
      >
        {visibleSpots.map(spot => (
          <SpotMarker key={spot.id} spot={spot} onPress={id => router.push({ pathname: '/(tabs)/discover', params: { focusId: id } })} />
        ))}
      </MapView>

      {/* Top gradient overlay for top bar readability */}
      <LinearGradient
        colors={['rgba(6,6,11,0.8)', 'transparent']}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 120, zIndex: 5 }}
        pointerEvents="none"
      />

      {/* Bottom gradient overlay for button readability */}
      <LinearGradient
        colors={['transparent', 'rgba(6,6,11,0.75)']}
        style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 160, zIndex: 5 }}
        pointerEvents="none"
      />

      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <Text style={styles.appName}>flare</Text>
        <TouchableOpacity style={styles.profileBtn} onPress={() => router.push('/(tabs)/profile')}>
          <Text style={styles.profileEmoji}>{user?.avatar_emoji || '🔥'}</Text>
        </TouchableOpacity>
      </View>

      <View style={[styles.categoriesWrapper, { top: insets.top + 64 }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoriesScroll}>
          {CATEGORIES.map(cat => (
            <TouchableOpacity
              key={cat}
              style={[styles.categoryChip, selectedCategory === (cat === 'All' ? null : cat) && styles.categoryChipActive]}
              onPress={() => setSelectedCategory(cat === 'All' ? null : cat)}
            >
              <Text style={[styles.categoryText, selectedCategory === (cat === 'All' ? null : cat) && styles.categoryTextActive]}>
                {cat === 'All' ? '🌍 All' : `${CATEGORY_EMOJI[cat.toLowerCase()]} ${cat}`}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* ── Bottom Actions ── */}
      <View style={[styles.bottomActions, { bottom: insets.bottom + 16 }]}>
        {/* Discover */}
        <TouchableOpacity
          style={styles.actionBtn}
          onPress={() => router.push('/(tabs)/discover')}
        >
          <Ionicons name="flame" size={22} color="#8B5CF6" />
        </TouchableOpacity>

        {/* POST */}
        <TouchableOpacity style={styles.postBtn} onPress={() => router.push('/(tabs)/add')}>
          <Ionicons name="add" size={28} color="#fff" />
          <Text style={styles.postBtnText}>Post</Text>
        </TouchableOpacity>

        {/* Chat */}
        <TouchableOpacity style={styles.actionBtn} onPress={() => router.push('/(tabs)/chat')}>
          <Ionicons name="chatbubbles" size={22} color="#8B5CF6" />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#06060B' },

  // ─── Map Pin ───────────────────────────────────────────────
  pinWrapper: {
    alignItems: 'center',
  },
  pin: {
    width: 52,
    height: 52,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.15)',
    backgroundColor: '#12121F',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.4,
    shadowRadius: 6,
    elevation: 6,
  },
  pinTrending: {
    borderColor: '#7C3AED',
    shadowColor: '#7C3AED',
    shadowOpacity: 0.65,
    shadowRadius: 12,
    elevation: 10,
  },
  pinPhoto: {
    width: '100%',
    height: '100%',
  },
  pinEmoji: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinEmojiText: { fontSize: 22 },
  pinPhotoOverlay: {
    position: 'absolute',
    bottom: 0, left: 0, right: 0,
    height: 18,
    backgroundColor: 'rgba(6,6,11,0.45)',
  },
  clusterBadge: {
    position: 'absolute',
    top: -6,
    right: -6,
    backgroundColor: '#7C3AED',
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#06060B',
  },
  clusterBadgeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '800',
  },
  pinTail: {
    width: 0,
    height: 0,
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderTopWidth: 8,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: 'rgba(255,255,255,0.15)',
    marginTop: -1,
  },

  // ─── Top Bar ───────────────────────────────────────────────
  topBar: {
    position: 'absolute',
    top: 0, left: 0, right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 8,
    zIndex: 10,
  },
  appName: {
    fontSize: 28,
    fontWeight: '900',
    color: '#8B5CF6',
    letterSpacing: -1.5,
  },
  profileBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(13,13,26,0.9)',
    borderWidth: 1.5,
    borderColor: 'rgba(109,40,217,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileEmoji: { fontSize: 20 },

  // ─── Category Chips ────────────────────────────────────────
  categoriesWrapper: {
    position: 'absolute',
    left: 0, right: 0,
    zIndex: 10,
  },
  categoriesScroll: {
    paddingHorizontal: 16,
    gap: 8,
  },
  categoryChip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: 'rgba(13,13,26,0.9)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    marginRight: 8,
  },
  categoryChipActive: {
    backgroundColor: 'rgba(109,40,217,0.25)',
    borderColor: '#7C3AED',
    shadowColor: '#7C3AED',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 4,
  },
  categoryText: { color: '#A1A1B5', fontSize: 12, fontWeight: '600' },
  categoryTextActive: { color: '#C4B5FD', fontWeight: '700' },

  // ─── Bottom Actions ────────────────────────────────────────
  bottomActions: {
    position: 'absolute',
    left: 20, right: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 10,
  },
  actionBtn: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(13,13,26,0.92)',
    borderWidth: 1.5,
    borderColor: 'rgba(109,40,217,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  postBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 16,
    paddingHorizontal: 40,
    borderRadius: 32,
    backgroundColor: '#7C3AED',
    shadowColor: '#7C3AED',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.55,
    shadowRadius: 18,
    elevation: 12,
  },
  postBtnText: { color: '#fff', fontWeight: '800', fontSize: 16 },

  // ─── Spot Detail Panel ─────────────────────────────────────
  spotPanel: {
    position: 'absolute',
    bottom: 100,
    left: 12, right: 12,
    backgroundColor: '#0C0C16',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(109,40,217,0.25)',
    zIndex: 20,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 16,
  },

  // Hero image
  panelHero: {
    width: '100%',
    height: 180,
    backgroundColor: '#12121F',
    justifyContent: 'flex-end',
  },
  panelHeroClose: {
    position: 'absolute',
    top: 12, right: 12,
    width: 30, height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  panelHeroCluster: {
    position: 'absolute',
    top: 12, left: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(109,40,217,0.75)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
  },
  panelHeroClusterText: {
    color: '#C4B5FD',
    fontSize: 11,
    fontWeight: '700',
  },
  panelHeroTitle: {
    padding: 14,
  },

  // No-photo header
  panelHeaderNoPhoto: {
    paddingTop: 10,
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(109,40,217,0.1)',
  },
  panelHandle: {
    width: 36, height: 4, borderRadius: 2,
    backgroundColor: '#3D3D5A',
    alignSelf: 'center',
    marginBottom: 12,
  },
  panelCloseBtn: {
    position: 'absolute',
    top: 10, right: 14,
    width: 28, height: 28, borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center', justifyContent: 'center',
  },
  panelHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  panelCategoryEmoji: { fontSize: 22 },

  panelTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  panelAuthor: {
    color: 'rgba(255,255,255,0.55)',
    fontSize: 12,
    marginTop: 3,
  },

  // Stats row
  panelStats: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 6,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(109,40,217,0.1)',
  },
  panelStatBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  panelStatNum: {
    color: '#A1A1B5',
    fontSize: 13,
    fontWeight: '700',
  },
  panelOpenBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#7C3AED',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    shadowColor: '#7C3AED',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 8,
    elevation: 6,
  },
  panelOpenBtnText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '700',
  },

  // Spotted here
  spottedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 6,
    gap: 10,
  },
  spottedHeaderText: {
    color: '#4B4B6A',
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  spottedHeaderLine: {
    flex: 1,
    height: 1,
    backgroundColor: 'rgba(109,40,217,0.12)',
  },
  spottedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 12,
    marginBottom: 8,
    backgroundColor: '#111120',
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(109,40,217,0.1)',
  },
  spottedRowThumb: {
    width: 60, height: 60,
    backgroundColor: '#0D0D1A',
  },
  spottedRowAuthor: {
    color: '#A1A1B5', fontSize: 11, fontWeight: '600',
  },
  spottedRowTitle: {
    color: '#FFFFFF', fontSize: 13, fontWeight: '700', marginTop: 2,
  },
  spottedRowLikes: {
    color: '#EC4899', fontSize: 11, fontWeight: '700',
  },
  leaderBadge: {
    backgroundColor: 'rgba(124,58,237,0.25)',
    borderRadius: 6,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderWidth: 1,
    borderColor: 'rgba(124,58,237,0.4)',
  },
  leaderBadgeText: {
    color: '#C4B5FD',
    fontSize: 9,
    fontWeight: '800',
    textTransform: 'uppercase',
  },

  panelEmpty: {
    color: '#4B4B6A',
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 18,
  },
});
