import React from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
} from 'react-native';
import { PanGestureHandler } from 'react-native-gesture-handler';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  useAnimatedGestureHandler,
  withSpring,
  interpolate,
  runOnJS,
  Extrapolation,
} from 'react-native-reanimated';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const CARD_WIDTH = 340;
const CARD_HEIGHT = 480;
const IMAGE_HEIGHT = Math.round(CARD_HEIGHT * 0.6);
const SWIPE_THRESHOLD = 120;

const CATEGORY_EMOJI = {
  food: '🍔',
  art: '🎨',
  event: '🎉',
  vibe: '✨',
  nature: '🌿',
};

function haversineDistance(loc1, loc2) {
  if (!loc1 || !loc2) return null;
  const R = 6371;
  const toRad = (v) => (v * Math.PI) / 180;
  const dLat = toRad(loc2.latitude - loc1.latitude);
  const dLon = toRad(loc2.longitude - loc1.longitude);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(loc1.latitude)) *
      Math.cos(toRad(loc2.latitude)) *
      Math.sin(dLon / 2) ** 2;
  const km = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return km < 1 ? `${Math.round(km * 1000)}m` : `${km.toFixed(1)}km`;
}

export default function SwipeCard({ spot, onLike, onSkip, isTop, userLocation }) {
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);

  const gestureHandler = useAnimatedGestureHandler({
    onStart: (_, ctx) => {
      ctx.startX = translateX.value;
      ctx.startY = translateY.value;
    },
    onActive: (event, ctx) => {
      translateX.value = ctx.startX + event.translationX;
      translateY.value = ctx.startY + event.translationY;
    },
    onEnd: () => {
      if (translateX.value > SWIPE_THRESHOLD) {
        runOnJS(onLike)(spot.id);
        translateX.value = withSpring(SCREEN_WIDTH * 1.5);
      } else if (translateX.value < -SWIPE_THRESHOLD) {
        runOnJS(onSkip)();
        translateX.value = withSpring(-SCREEN_WIDTH * 1.5);
      } else {
        translateX.value = withSpring(0);
        translateY.value = withSpring(0);
      }
    },
  });

  const cardStyle = useAnimatedStyle(() => {
    const rotate = interpolate(
      translateX.value,
      [-200, 0, 200],
      [-15, 0, 15],
      Extrapolation.CLAMP
    );
    return {
      transform: [
        { translateX: translateX.value },
        { translateY: translateY.value },
        { rotate: `${rotate}deg` },
      ],
    };
  });

  const likeOverlayStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      translateX.value,
      [0, SWIPE_THRESHOLD],
      [0, 1],
      Extrapolation.CLAMP
    ),
  }));

  const skipOverlayStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      translateX.value,
      [-SWIPE_THRESHOLD, 0],
      [1, 0],
      Extrapolation.CLAMP
    ),
  }));

  const spotLoc =
    spot.latitude != null && spot.longitude != null
      ? { latitude: spot.latitude, longitude: spot.longitude }
      : null;
  const distance = haversineDistance(userLocation, spotLoc);
  const categoryKey = spot.category?.toLowerCase();
  const categoryEmoji = CATEGORY_EMOJI[categoryKey] ?? '📍';
  const categoryLabel = spot.category
    ? spot.category.charAt(0).toUpperCase() + spot.category.slice(1).toLowerCase()
    : 'Spot';

  const cardContent = (
    <>
      {/* Image area */}
      <View style={styles.imageContainer}>
        {spot.media_url ? (
          <Image
            source={{ uri: spot.media_url }}
            style={styles.image}
            resizeMode="cover"
          />
        ) : (
          <View style={[styles.image, styles.imagePlaceholder]} />
        )}

        {/* Bottom gradient overlay */}
        <View style={styles.gradientOverlay} />

        {/* Category badge */}
        <View style={styles.categoryBadge}>
          <Text style={styles.categoryText}>
            {categoryEmoji} {categoryLabel}
          </Text>
        </View>
      </View>

      {/* Content area */}
      <View style={styles.content}>
        <Text style={styles.title} numberOfLines={1}>
          {spot.title ?? spot.name ?? 'Unnamed Spot'}
        </Text>

        {distance != null && (
          <Text style={styles.distance}>📍 {distance} away</Text>
        )}

        <Text style={styles.description} numberOfLines={2}>
          {spot.description ?? ''}
        </Text>

        <Text style={styles.likeCount}>
          🔥 {spot.like_count ?? 0} flares
        </Text>
      </View>

      {/* Action buttons */}
      <View style={styles.actions}>
        <TouchableOpacity
          style={styles.skipButton}
          onPress={onSkip}
          activeOpacity={0.8}
        >
          <Text style={styles.actionButtonText}>❌</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.likeButton}
          onPress={() => onLike(spot.id)}
          activeOpacity={0.8}
        >
          <Text style={styles.actionButtonText}>🔥</Text>
        </TouchableOpacity>
      </View>
    </>
  );

  if (!isTop) {
    return <View style={styles.card}>{cardContent}</View>;
  }

  return (
    <PanGestureHandler onGestureEvent={gestureHandler}>
      <Animated.View style={[styles.card, cardStyle]}>
        {/* LIKE overlay */}
        <Animated.View
          style={[styles.overlay, styles.likeOverlay, likeOverlayStyle]}
          pointerEvents="none"
        >
          <Text style={styles.overlayText}>FLARE! 🔥</Text>
        </Animated.View>

        {/* SKIP overlay */}
        <Animated.View
          style={[styles.overlay, styles.skipOverlay, skipOverlayStyle]}
          pointerEvents="none"
        >
          <Text style={styles.overlayText}>SKIP</Text>
        </Animated.View>

        {cardContent}
      </Animated.View>
    </PanGestureHandler>
  );
}

const styles = StyleSheet.create({
  card: {
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    backgroundColor: '#1A1A1A',
    borderRadius: 24,
    overflow: 'hidden',
  },

  // Image
  imageContainer: {
    width: '100%',
    height: IMAGE_HEIGHT,
    position: 'relative',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  imagePlaceholder: {
    backgroundColor: '#2A2A2A',
  },
  gradientOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 80,
    backgroundColor: 'transparent',
    // Simulate a gradient using multiple opacity layers
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    // Achieve fade with a solid-to-transparent look
    opacity: 0.6,
    backgroundColor: '#1A1A1A',
  },
  categoryBadge: {
    position: 'absolute',
    top: 12,
    left: 12,
    backgroundColor: 'rgba(0,0,0,0.7)',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  categoryText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },

  // Swipe overlays
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
    borderRadius: 24,
  },
  likeOverlay: {
    backgroundColor: 'rgba(34, 197, 94, 0.35)',
  },
  skipOverlay: {
    backgroundColor: 'rgba(239, 68, 68, 0.35)',
  },
  overlayText: {
    color: '#FFFFFF',
    fontSize: 36,
    fontWeight: '900',
    letterSpacing: 2,
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 4,
  },

  // Content
  content: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 4,
    gap: 4,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '700',
  },
  distance: {
    color: '#9CA3AF',
    fontSize: 14,
  },
  description: {
    color: '#9CA3AF',
    fontSize: 14,
    lineHeight: 20,
  },
  likeCount: {
    color: '#FF5C00',
    fontSize: 14,
    fontWeight: '600',
    marginTop: 2,
  },

  // Action buttons
  actions: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 32,
    paddingBottom: 16,
    paddingTop: 4,
  },
  skipButton: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#2A2A2A',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 6,
  },
  likeButton: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(255, 107, 53, 0.15)',
    borderWidth: 2,
    borderColor: '#FF5C00',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#FF5C00',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 6,
  },
  actionButtonText: {
    fontSize: 24,
  },
});
