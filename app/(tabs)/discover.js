import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Dimensions,
  ActivityIndicator,
  RefreshControl,
  Image,
  PanResponder,
  Animated,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import * as Location from 'expo-location';
import { useSpots } from '../../context/SpotsContext';
import { useAuth } from '../../context/AuthContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { apiFetch } from '../../utils/api';

const { width: W, height: H } = Dimensions.get('window');

const CATEGORY_EMOJI = { food: '🍔', art: '🎨', event: '🎉', vibe: '✨', nature: '🌿' };
const CATEGORY_COLORS = {
  food: '#F59E0B', art: '#EC4899', event: '#8B5CF6', vibe: '#7C3AED', nature: '#10B981',
};

const MOOD_TAG_CONFIG = {
  vibes:      { label: 'Vibes only 🌙', color: '#A855F7' },
  must_go:    { label: 'Must go 🚀',    color: '#22C55E' },
  hidden_gem: { label: 'Hidden gem 🤫', color: '#10B981' },
  late_night: { label: 'Late night 🦉', color: '#6366F1' },
  overhyped:  { label: 'Overhyped 🙄',  color: '#EF4444' },
};

function haversine(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat/2)**2 + Math.cos(lat1*Math.PI/180)*Math.cos(lat2*Math.PI/180)*Math.sin(dLon/2)**2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
}

const MOCK_IMAGES = [
  'https://picsum.photos/seed/feed1/600/900',
  'https://picsum.photos/seed/feed2/600/900',
  'https://picsum.photos/seed/feed3/600/900',
  'https://picsum.photos/seed/feed4/600/900',
  'https://picsum.photos/seed/feed5/600/900',
  'https://picsum.photos/seed/feed6/600/900',
  'https://picsum.photos/seed/feed7/600/900',
  'https://picsum.photos/seed/feed8/600/900',
];

// ─── FeedCard (outside component so it never re-creates on parent re-render) ──

const FeedCard = React.memo(function FeedCard({ item, liked, insets, user, avatarUri, onLike, onNavigate, onComment, onAuthor, onLongPress }) {
  const catColor = CATEGORY_COLORS[item.category?.toLowerCase()] || '#8C8C8C';
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const longPressTimer = useRef(null);
  const holdProgress = useRef(new Animated.Value(0)).current;

  function handlePressIn() {
    Animated.spring(scaleAnim, { toValue: 0.975, useNativeDriver: true, tension: 200, friction: 10 }).start();
    Animated.timing(holdProgress, { toValue: 1, duration: 600, useNativeDriver: false }).start();
    longPressTimer.current = [
      setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light), 200),
      setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium), 400),
      setTimeout(() => {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        onLongPress();
      }, 600),
    ];
  }

  function handlePressOut() {
    longPressTimer.current?.forEach?.(t => clearTimeout(t));
    Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true, tension: 120, friction: 8 }).start();
    Animated.timing(holdProgress, { toValue: 0, duration: 200, useNativeDriver: false }).start();
  }

  const ringStroke = holdProgress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });

  return (
    <Animated.View
      style={[styles.card, { transform: [{ scale: scaleAnim }] }]}
      onTouchStart={handlePressIn}
      onTouchEnd={handlePressOut}
      onTouchCancel={handlePressOut}
    >
      <Image source={{ uri: item.mockImage }} style={styles.cardImage} resizeMode="cover" />
      <LinearGradient
        colors={['transparent', 'rgba(6,6,11,0.55)', 'rgba(6,6,11,0.95)']}
        style={StyleSheet.absoluteFillObject}
        pointerEvents="none"
      />

      {/* Category */}
      <View style={[styles.categoryBadge, { backgroundColor: catColor + '33', borderColor: catColor }]}>
        <Text style={[styles.categoryBadgeText, { color: catColor }]}>
          {CATEGORY_EMOJI[item.category?.toLowerCase()] || '📍'} {item.category || 'vibe'}
        </Text>
      </View>

      {item.mood_tag && MOOD_TAG_CONFIG[item.mood_tag] && (
        <View style={{
          position: 'absolute', top: 104, left: 16,
          paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12,
          backgroundColor: MOOD_TAG_CONFIG[item.mood_tag].color + '33',
        }}>
          <Text style={{ fontSize: 12, fontWeight: '700', color: MOOD_TAG_CONFIG[item.mood_tag].color }}>
            {MOOD_TAG_CONFIG[item.mood_tag].label}
          </Text>
        </View>
      )}

      {item.is_trending === 1 && (
        <View style={{ position: 'absolute', top: 12, left: 12 }}>
          <View style={{ backgroundColor: 'rgba(109,40,217,0.85)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20 }}>
            <Text style={{ color: '#C4B5FD', fontSize: 12, fontWeight: '800' }}>🔥 Trending</Text>
          </View>
        </View>
      )}

      {/* Hold-to-open hint ring */}
      <Animated.View style={[styles.holdHint, {
        borderColor: holdProgress.interpolate({ inputRange: [0, 1], outputRange: ['rgba(124,58,237,0.0)', 'rgba(124,58,237,0.9)'] }),
        opacity: holdProgress.interpolate({ inputRange: [0, 0.05, 1], outputRange: [0, 1, 1] }),
      }]} pointerEvents="none" />

      <View style={[styles.cardContent, { paddingBottom: insets.bottom + 80 }]}>
        <Text style={styles.cardTitle}>{item.title}</Text>
        {item.description ? (
          <Text style={styles.cardDescription} numberOfLines={2}>{item.description}</Text>
        ) : null}
        <View style={styles.cardMeta}>
          <TouchableOpacity
            style={styles.cardAuthorRow}
            onPress={onAuthor}
            activeOpacity={item.is_anonymous ? 1 : 0.75}
          >
            {item.user_id === user?.id && avatarUri && !item.is_anonymous
              ? <Image source={{ uri: avatarUri }} style={styles.cardAvatarImg} />
              : <View style={styles.cardAvatarEmoji}>
                  <Text style={{ fontSize: 14 }}>{item.is_anonymous ? '👻' : (item.author?.avatar_emoji || '🔥')}</Text>
                </View>
            }
            <Text style={styles.cardAuthor}>
              {item.is_anonymous ? 'Anonymous 👻' : `@${item.author?.username || 'unknown'}`}
            </Text>
          </TouchableOpacity>
          <View style={styles.cardDist}>
            <Ionicons name="location-outline" size={12} color="#A1A1B5" />
            <Text style={styles.cardDistText}>{item.dist} km</Text>
          </View>
        </View>
      </View>

      <View style={[styles.rightActions, { paddingBottom: insets.bottom + 100 }]}>
        <TouchableOpacity style={styles.actionItem} onPress={onLike}>
          <Ionicons name={liked ? 'heart' : 'heart-outline'} size={28} color={liked ? '#EC4899' : '#fff'} />
          <Text style={styles.actionCount}>{(item.like_count || 0) + (liked ? 1 : 0)}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.actionItem} onPress={onComment}>
          <Ionicons name="chatbubble-outline" size={26} color="#fff" />
          <Text style={styles.actionCount}>{item.comment_count || 0}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.actionItem} onPress={onNavigate}>
          <Ionicons name="navigate-outline" size={26} color="#fff" />
          <Text style={styles.actionCount}>Go</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.actionItem}>
          <Ionicons name="share-outline" size={26} color="#fff" />
          <Text style={styles.actionCount}>Share</Text>
        </TouchableOpacity>
      </View>
    </Animated.View>
  );
});

export default function DiscoverScreen() {
  const router = useRouter();
  const { likeSpot } = useSpots();
  const { user, avatarUri } = useAuth();
  const insets = useSafeAreaInsets();

  const [feedSpots, setFeedSpots] = useState([]);
  const [userLocation, setUserLocation] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [likedIds, setLikedIds] = useState(new Set());
  const { focusId } = useLocalSearchParams();
  const feedListRef = useRef(null);
  // Track seen spot IDs so they get deprioritized on next fetch
  const seenIdsRef = useRef(new Set());
  const fetchingRef = useRef(false);

  // Swipe right → back to map
  const swipePan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) =>
      Math.abs(g.dx) > Math.abs(g.dy) * 1.5 && Math.abs(g.dx) > 12,
    onPanResponderRelease: (_, g) => {
      if (g.dx > 60 && Math.abs(g.dy) < 100) {
        router.replace('/');
      }
    },
  })).current;

  useEffect(() => {
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return;
      const loc = await Location.getCurrentPositionAsync({});
      setUserLocation({ latitude: loc.coords.latitude, longitude: loc.coords.longitude });
    })();
  }, []);

  // Fetch feed from smart ranking API
  const fetchFeed = useCallback(async (reset = false, pinnedId = null) => {
    if (fetchingRef.current) return;
    fetchingRef.current = true;
    try {
      if (reset) seenIdsRef.current = new Set();
      const seenParam = [...seenIdsRef.current].slice(0, 200).join(',');
      const params = new URLSearchParams({ limit: '20' });
      if (user?.id) params.append('userId', String(user.id));
      if (userLocation) {
        params.append('lat', String(userLocation.latitude));
        params.append('lng', String(userLocation.longitude));
      }
      if (seenParam) params.append('seen', seenParam);

      // Fetch ranked feed + optionally the pinned spot in parallel
      const feedPromise = apiFetch(`/spots/feed?${params.toString()}`);
      const pinnedPromise = pinnedId
        ? apiFetch(`/spots/${pinnedId}${user?.id ? `?userId=${user.id}` : ''}`)
        : Promise.resolve(null);

      const [data, pinnedSpot] = await Promise.all([feedPromise, pinnedPromise]);

      const enriched = (data || []).map((s, i) => ({
        ...s,
        dist: s._dist_km != null ? Number(s._dist_km).toFixed(1) : '?',
        mockImage: s.media_url || MOCK_IMAGES[i % MOCK_IMAGES.length],
      }));

      // Prepend pinned spot at index 0, removing it from the rest if present
      let finalFeed = enriched;
      if (pinnedSpot && pinnedSpot.id) {
        const pinDist = userLocation && pinnedSpot.lat
          ? haversine(userLocation.latitude, userLocation.longitude, pinnedSpot.lat, pinnedSpot.lng).toFixed(1)
          : '?';
        const pinEnriched = {
          ...pinnedSpot,
          dist: pinDist,
          mockImage: pinnedSpot.media_url || MOCK_IMAGES[0],
        };
        finalFeed = [
          pinEnriched,
          ...enriched.filter((s) => s.id !== pinnedSpot.id),
        ];
      }

      if (reset) {
        setFeedSpots(finalFeed);
      } else {
        setFeedSpots((prev) => {
          const existingIds = new Set(prev.map((s) => s.id));
          return [...prev, ...finalFeed.filter((s) => !existingIds.has(s.id))];
        });
      }
      finalFeed.forEach((s) => seenIdsRef.current.add(s.id));
    } catch (e) {
      console.error('fetchFeed failed', e);
    } finally {
      fetchingRef.current = false;
    }
  }, [user, userLocation]);

  // Initial load — if focusId present, pin that spot first
  useEffect(() => {
    fetchFeed(true, focusId ? String(focusId) : null);
  }, [userLocation]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchFeed(true);
    setRefreshing(false);
  }, [fetchFeed]);

  const onEndReached = useCallback(async () => {
    if (loadingMore) return;
    setLoadingMore(true);
    await fetchFeed(false);
    setLoadingMore(false);
  }, [loadingMore, fetchFeed]);

  function toggleLike(spot) {
    setLikedIds(prev => {
      const next = new Set(prev);
      if (next.has(spot.id)) next.delete(spot.id);
      else next.add(spot.id);
      return next;
    });
    likeSpot(spot.id);
  }

  if (feedSpots.length === 0) {
    return (
      <View style={[styles.empty, { paddingTop: insets.top }]}>
        <ActivityIndicator size="large" color="#7C3AED" />
      </View>
    );
  }

  return (
    <View style={styles.container} {...swipePan.panHandlers}>
      {!!focusId && (
        <TouchableOpacity
          style={[styles.backBtn, { top: insets.top + 12 }]}
          onPress={() => router.back()}
          activeOpacity={0.85}
        >
          <Ionicons name="chevron-back" size={22} color="#FFFFFF" />
        </TouchableOpacity>
      )}
      <FlatList
        ref={feedListRef}
        data={feedSpots}
        keyExtractor={i => String(i.id)}
        renderItem={({ item }) => (
          <FeedCard
            item={item}
            liked={likedIds.has(item.id)}
            insets={insets}
            user={user}
            avatarUri={avatarUri}
            onLike={() => toggleLike(item)}
            onComment={() => router.push(`/post/${item.id}`)}
            onNavigate={() => router.push(`/navigate/${item.id}`)}
            onAuthor={() => { if (!item.is_anonymous && item.user_id) router.push(`/user/${item.user_id}`); }}
            onLongPress={() => router.push(`/post/${item.id}`)}
          />
        )}
        pagingEnabled
        snapToInterval={H}
        decelerationRate="fast"
        showsVerticalScrollIndicator={false}
        getItemLayout={(_, index) => ({ length: H, offset: H * index, index })}
        onScrollToIndexFailed={() => {}}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#7C3AED" />}
        onEndReached={onEndReached}
        onEndReachedThreshold={0.4}
        ListFooterComponent={loadingMore ? <ActivityIndicator color="#7C3AED" style={{ paddingVertical: 20 }} /> : null}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#06060B' },
  backBtn: {
    position: 'absolute', left: 16, zIndex: 50,
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: 'rgba(13,13,26,0.75)',
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: 'rgba(109,40,217,0.3)',
  },
  empty: { flex: 1, backgroundColor: '#06060B', alignItems: 'center', justifyContent: 'center' },
  card: { width: W, height: H, backgroundColor: '#06060B' },
  cardImage: { ...StyleSheet.absoluteFillObject, width: W, height: H },
  categoryBadge: {
    position: 'absolute', top: 60, left: 16,
    paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20, borderWidth: 1,
  },
  categoryBadgeText: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase' },
  cardContent: { position: 'absolute', bottom: 0, left: 0, right: 80, padding: 20 },
  cardTitle: { color: '#FFFFFF', fontSize: 28, fontWeight: '900', letterSpacing: -0.8, marginBottom: 6 },
  cardDescription: { color: '#A1A1B5', fontSize: 15, lineHeight: 22, marginBottom: 10 },
  cardMeta: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cardAuthorRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cardAvatarImg: { width: 22, height: 22, borderRadius: 11, borderWidth: 1, borderColor: 'rgba(255,255,255,0.13)' },
  cardAvatarEmoji: { width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(109,40,217,0.2)', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(109,40,217,0.3)' },
  cardAuthor: { color: 'rgba(255,255,255,0.85)', fontSize: 13, fontWeight: '600' },
  cardDist: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  cardDistText: { color: '#A1A1B5', fontSize: 12 },
  rightActions: { position: 'absolute', right: 12, bottom: 0, alignItems: 'center', gap: 20 },
  actionItem: { alignItems: 'center', gap: 4, backgroundColor: 'rgba(13,13,26,0.7)', borderRadius: 30, padding: 14, borderWidth: 1, borderColor: 'rgba(109,40,217,0.2)' },
  actionCount: { color: '#fff', fontSize: 12, fontWeight: '600' },
  holdHint: {
    ...StyleSheet.absoluteFillObject,
    borderWidth: 3,
    borderRadius: 0,
    margin: 8,
    borderRadius: 16,
  },
});
