import React from 'react';
import { View, Text, Image, TouchableOpacity, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

const CATEGORY_EMOJI = {
  food: '🍔', art: '🎨', music: '🎵', nature: '🌿',
  sports: '⚽', nightlife: '🌙', shopping: '🛍️', coffee: '☕',
  event: '🎉', vibe: '✨',
};

export default function SpotCard({ spot, onPress, style }) {
  const categoryEmoji = CATEGORY_EMOJI[spot?.category] ?? '📍';
  return (
    <TouchableOpacity activeOpacity={0.85} onPress={onPress} style={[styles.card, style]}>
      <Image source={{ uri: spot?.media_url }} style={styles.image} resizeMode="cover" />
      <LinearGradient colors={['transparent', 'rgba(6,6,11,0.95)']} style={styles.gradient} />
      {spot?.category ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{categoryEmoji}</Text>
        </View>
      ) : null}
      <View style={styles.content}>
        <Text style={styles.title} numberOfLines={2}>{spot?.title ?? 'Untitled'}</Text>
        <View style={styles.statsRow}>
          <Text style={styles.stat}>🔥 {spot?.like_count ?? 0}</Text>
          <Text style={styles.stat}>💬 {spot?.comment_count ?? 0}</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 18, overflow: 'hidden',
    backgroundColor: '#12121F', flex: 1,
    borderWidth: 1, borderColor: 'rgba(109,40,217,0.12)',
    minHeight: 160,
  },
  image: { width: '100%', height: '100%', position: 'absolute', backgroundColor: '#0D0D1A' },
  gradient: {
    position: 'absolute', bottom: 0, left: 0, right: 0, height: 100,
  },
  badge: {
    position: 'absolute', top: 8, right: 8,
    backgroundColor: 'rgba(13,13,26,0.85)',
    borderRadius: 12, width: 28, height: 28,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: 'rgba(109,40,217,0.2)',
  },
  badgeText: { fontSize: 14 },
  content: { position: 'absolute', bottom: 0, left: 0, right: 0, padding: 10 },
  title: { color: '#FFFFFF', fontSize: 13, fontWeight: '700', marginBottom: 4, letterSpacing: -0.2 },
  statsRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stat: { color: '#A1A1B5', fontSize: 11, fontWeight: '600' },
});
