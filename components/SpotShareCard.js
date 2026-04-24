import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Linking,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { apiFetch } from '../utils/api';

const CATEGORY_META = {
  vibe:    { color: '#FF5C00', icon: 'sparkles-outline',   label: 'Vibe' },
  food:    { color: '#F59E0B', icon: 'restaurant-outline', label: 'Food' },
  art:     { color: '#EC4899', icon: 'color-palette-outline', label: 'Art' },
  music:   { color: '#3B82F6', icon: 'musical-notes-outline', label: 'Music' },
  sport:   { color: '#10B981', icon: 'football-outline',   label: 'Sport' },
  nature:  { color: '#34D399', icon: 'leaf-outline',       label: 'Nature' },
  general: { color: '#6B7280', icon: 'location-outline',   label: 'Place' },
};

export default function SpotShareCard({ spotId }) {
  const router = useRouter();
  const [spot, setSpot]     = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]   = useState(false);

  useEffect(() => {
    if (!spotId) { setLoading(false); return; }
    apiFetch(`/spots/${spotId}`)
      .then((data) => setSpot(data))
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, [spotId]);

  const handleNavigate = () => {
    if (!spot) return;
    const { lat, lng, title } = spot;
    const label = encodeURIComponent(title ?? 'Spot');
    const url = Platform.OS === 'ios'
      ? `maps://app?daddr=${lat},${lng}&q=${label}`
      : `geo:${lat},${lng}?q=${lat},${lng}(${label})`;
    Linking.openURL(url).catch(() =>
      Linking.openURL(`https://maps.google.com/?q=${lat},${lng}`)
    );
  };

  if (loading) {
    return (
      <View style={styles.skeleton}>
        <ActivityIndicator size="small" color="#FF5C00" />
        <Text style={styles.skeletonText}>Loading spot…</Text>
      </View>
    );
  }

  if (error || !spot) {
    return (
      <View style={styles.errorCard}>
        <Ionicons name="alert-circle-outline" size={15} color="#6B7280" />
        <Text style={styles.errorText}>Spot unavailable</Text>
      </View>
    );
  }

  const meta = CATEGORY_META[spot.category] ?? CATEGORY_META.general;
  const accent = meta.color;

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={() => router.push(`/post/${spotId}`)}
      activeOpacity={0.88}
    >
      {/* Left accent stripe */}
      <View style={[styles.stripe, { backgroundColor: accent }]} />

      <View style={styles.body}>
        {/* Header row */}
        <View style={styles.headerRow}>
          <View style={[styles.iconCircle, { backgroundColor: accent + '22' }]}>
            <Ionicons name={meta.icon} size={14} color={accent} />
          </View>
          <View style={styles.headerText}>
            <Text style={styles.title} numberOfLines={1}>{spot.title ?? 'Spot'}</Text>
            <View style={[styles.badge, { backgroundColor: accent + '20' }]}>
              <Text style={[styles.badgeText, { color: accent }]}>{meta.label}</Text>
            </View>
          </View>
        </View>

        {/* Description */}
        {!!spot.description && (
          <Text style={styles.desc} numberOfLines={2}>{spot.description}</Text>
        )}

        {/* Actions */}
        <View style={styles.actions}>
          <TouchableOpacity
            style={styles.navBtn}
            onPress={handleNavigate}
            hitSlop={8}
            activeOpacity={0.8}
          >
            <Ionicons name="navigate-outline" size={12} color={accent} />
            <Text style={[styles.navText, { color: accent }]}>Navigate</Text>
          </TouchableOpacity>
          <Text style={styles.viewHint}>Tap to view →</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  skeleton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#1A1A1A',
    borderRadius: 12,
    padding: 14,
    marginVertical: 4,
    minWidth: 160,
  },
  skeletonText: { color: '#4B5563', fontSize: 12 },
  errorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#1A1A1A',
    borderRadius: 12,
    padding: 12,
    marginVertical: 4,
  },
  errorText: { color: '#6B7280', fontSize: 13 },
  card: {
    flexDirection: 'row',
    backgroundColor: '#1A1A1A',
    borderRadius: 14,
    marginVertical: 4,
    overflow: 'hidden',
    maxWidth: 270,
    borderWidth: 1,
    borderColor: '#262626',
  },
  stripe: {
    width: 4,
    borderTopLeftRadius: 14,
    borderBottomLeftRadius: 14,
  },
  body: { flex: 1, padding: 12, gap: 8 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconCircle: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: { flex: 1, gap: 4 },
  title: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  badge: {
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    alignSelf: 'flex-start',
  },
  badgeText: { fontSize: 10, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.3 },
  desc: { color: '#9CA3AF', fontSize: 12, lineHeight: 17 },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  navBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(168,85,247,0.1)',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  navText: { fontSize: 11, fontWeight: '700' },
  viewHint: { color: '#374151', fontSize: 11 },
});
