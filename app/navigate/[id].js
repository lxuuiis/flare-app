import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Platform,
  Animated,
  Dimensions,
} from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_DEFAULT } from 'react-native-maps';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { apiFetch } from '../../utils/api';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

const PRIMARY = '#FF5C00';
const BG = '#0A0A0A';
const CARD = '#1A1A1A';
const COLLAPSED_HEIGHT = 120;
const EXPANDED_HEIGHT = 320;
const ARRIVE_THRESHOLD = 50; // metres

const DARK_MAP_STYLE = [
  { elementType: 'geometry', stylers: [{ color: '#212121' }] },
  { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#757575' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#212121' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#373737' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#000000' }] },
];

const CATEGORY_EMOJI = {
  food: '🍔',
  art: '🎨',
  event: '🎉',
  vibe: '✨',
  nature: '🌿',
};

function formatDistance(m) {
  return m < 1000 ? Math.round(m) + 'm' : (m / 1000).toFixed(1) + 'km';
}

function formatDuration(s) {
  return s < 60 ? Math.round(s) + 's' : Math.round(s / 60) + ' min';
}

function haversineMetres(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function fetchRoute(fromLat, fromLng, toLat, toLng) {
  const url = `https://router.project-osrm.org/route/v1/foot/${fromLng},${fromLat};${toLng},${toLat}?steps=true&geometries=geojson&overview=full`;
  const res = await fetch(url);
  const data = await res.json();
  if (data.code !== 'Ok') throw new Error('Route not found');
  const route = data.routes[0];
  const coords = route.geometry.coordinates.map(([lng, lat]) => ({
    latitude: lat,
    longitude: lng,
  }));
  const steps = route.legs[0].steps.map((s) => ({
    instruction: s.maneuver.type + (s.name ? ' ' + s.name : ''),
    distance: Math.round(s.distance) + 'm',
    type: s.maneuver.type,
  }));
  return { coords, steps, distance: route.distance, duration: route.duration };
}

function stepIcon(type) {
  switch (type) {
    case 'turn':
      return 'arrow-back';
    case 'depart':
      return 'navigate';
    case 'arrive':
      return 'location';
    default:
      return 'arrow-forward';
  }
}

function stepIconForInstruction(instruction, type) {
  const lower = instruction.toLowerCase();
  if (lower.includes('left')) return 'arrow-back';
  if (lower.includes('right')) return 'arrow-forward';
  return stepIcon(type);
}

export default function NavigateScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();

  const [spot, setSpot] = useState(null);
  const [userLocation, setUserLocation] = useState(null);
  const [routeCoords, setRouteCoords] = useState([]);
  const [steps, setSteps] = useState([]);
  const [distance, setDistance] = useState(null);
  const [duration, setDuration] = useState(null);
  const [loading, setLoading] = useState(true);
  const [navigating, setNavigating] = useState(false);
  const [bottomSheetExpanded, setBottomSheetExpanded] = useState(false);
  const [arrived, setArrived] = useState(false);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);

  const mapRef = useRef(null);
  const watchSubscription = useRef(null);
  const sheetAnim = useRef(new Animated.Value(COLLAPSED_HEIGHT)).current;
  const footAnim = useRef(new Animated.Value(0)).current;
  const footInterval = useRef(null);

  // Animated foot toggle for header
  useEffect(() => {
    footInterval.current = setInterval(() => {
      Animated.sequence([
        Animated.timing(footAnim, { toValue: 1, duration: 300, useNativeDriver: true }),
        Animated.timing(footAnim, { toValue: 0, duration: 300, useNativeDriver: true }),
      ]).start();
    }, 700);
    return () => clearInterval(footInterval.current);
  }, []);

  // Load location + spot + route
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') {
          setLoading(false);
          return;
        }
        const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
        const userCoords = {
          latitude: loc.coords.latitude,
          longitude: loc.coords.longitude,
        };
        if (cancelled) return;
        setUserLocation(userCoords);

        const spotData = await apiFetch(`/spots/${id}`);
        if (cancelled) return;
        setSpot(spotData);

        const routeData = await fetchRoute(
          userCoords.latitude,
          userCoords.longitude,
          spotData.latitude,
          spotData.longitude
        );
        if (cancelled) return;
        setRouteCoords(routeData.coords);
        setSteps(routeData.steps);
        setDistance(routeData.distance);
        setDuration(routeData.duration);

        // Fit map to route
        if (mapRef.current && routeData.coords.length > 0) {
          mapRef.current.fitToCoordinates(routeData.coords, {
            edgePadding: { top: 100, right: 40, bottom: EXPANDED_HEIGHT + 60, left: 40 },
            animated: true,
          });
        }
      } catch (e) {
        console.error('Navigation load error:', e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  // Bottom sheet animation
  useEffect(() => {
    Animated.spring(sheetAnim, {
      toValue: bottomSheetExpanded ? EXPANDED_HEIGHT : COLLAPSED_HEIGHT,
      useNativeDriver: false,
      damping: 20,
      stiffness: 200,
    }).start();
  }, [bottomSheetExpanded]);

  // Watch position while navigating
  async function startNavigation() {
    setNavigating(true);
    setCurrentStepIndex(0);
    const sub = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.High, distanceInterval: 5 },
      (loc) => {
        const coords = {
          latitude: loc.coords.latitude,
          longitude: loc.coords.longitude,
        };
        setUserLocation(coords);
        if (spot) {
          const dist = haversineMetres(
            coords.latitude,
            coords.longitude,
            spot.latitude,
            spot.longitude
          );
          setDistance(dist);
          if (dist < ARRIVE_THRESHOLD) {
            setArrived(true);
          }
        }
      }
    );
    watchSubscription.current = sub;
  }

  function stopNavigation() {
    if (watchSubscription.current) {
      watchSubscription.current.remove();
      watchSubscription.current = null;
    }
    setNavigating(false);
    setArrived(false);
    setCurrentStepIndex(0);
  }

  const destinationCoords =
    spot ? { latitude: spot.latitude, longitude: spot.longitude } : null;

  const spotEmoji = spot ? (CATEGORY_EMOJI[spot.category?.toLowerCase()] || '📍') : '📍';
  const currentStep = steps[currentStepIndex] || null;

  const footLeft = footAnim.interpolate({ inputRange: [0, 1], outputRange: [1.1, 1] });
  const footRight = footAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.1] });

  return (
    <View style={styles.container}>
      {/* MAP */}
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFillObject}
        provider={PROVIDER_DEFAULT}
        mapType={Platform.OS === 'ios' ? 'mutedStandard' : 'standard'}
        customMapStyle={DARK_MAP_STYLE}
        showsUserLocation={false}
        showsCompass={false}
        showsMyLocationButton={false}
      >
        {userLocation && (
          <Marker coordinate={userLocation} anchor={{ x: 0.5, y: 0.5 }}>
            <View style={styles.userDot}>
              <View style={styles.userDotInner} />
            </View>
          </Marker>
        )}

        {destinationCoords && (
          <Marker coordinate={destinationCoords} anchor={{ x: 0.5, y: 1 }}>
            <View style={styles.destMarker}>
              <Text style={styles.destEmoji}>{spotEmoji}</Text>
            </View>
          </Marker>
        )}

        {routeCoords.length > 1 && (
          <Polyline
            coordinates={routeCoords}
            strokeColor={PRIMARY}
            strokeWidth={4}
            lineDashPattern={navigating ? undefined : [8, 4]}
          />
        )}
      </MapView>

      {/* HEADER */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => { stopNavigation(); router.back(); }}>
          <Ionicons name="arrow-back" size={22} color="#fff" />
        </TouchableOpacity>

        <View style={styles.headerCenter}>
          {loading ? (
            <ActivityIndicator color={PRIMARY} size="small" />
          ) : (
            <>
              <Text style={styles.headerDist}>
                {distance != null ? formatDistance(distance) : '—'}
                {duration != null ? `  ·  ~${formatDuration(duration)} walk` : ''}
              </Text>
              {spot && (
                <Text style={styles.headerSpot} numberOfLines={1}>
                  {spotEmoji} {spot.title}
                </Text>
              )}
            </>
          )}
        </View>

        {/* Walking animation */}
        <View style={styles.walkIcon}>
          <Animated.Text style={[styles.footEmoji, { transform: [{ scale: footLeft }] }]}>
            🦶
          </Animated.Text>
          <Animated.Text style={[styles.footEmoji, { transform: [{ scale: footRight }] }]}>
            👣
          </Animated.Text>
        </View>
      </View>

      {/* BOTTOM SHEET */}
      <Animated.View style={[styles.bottomSheet, { height: sheetAnim }]}>
        {/* Handle */}
        <TouchableOpacity
          style={styles.handleArea}
          onPress={() => setBottomSheetExpanded((v) => !v)}
          activeOpacity={0.7}
        >
          <View style={styles.handle} />
        </TouchableOpacity>

        {arrived ? (
          <View style={styles.arrivedContainer}>
            <Text style={styles.arrivedText}>Arrived! 🎉</Text>
            <Text style={styles.arrivedSub}>You've reached {spot?.title}</Text>
          </View>
        ) : (
          <>
            {/* Current Step */}
            {currentStep && (
              <View style={styles.currentStep}>
                <View style={[styles.stepIconCircle, { backgroundColor: PRIMARY }]}>
                  <Ionicons
                    name={stepIconForInstruction(currentStep.instruction, currentStep.type)}
                    size={20}
                    color="#fff"
                  />
                </View>
                <View style={styles.currentStepText}>
                  <Text style={styles.currentInstruction} numberOfLines={2}>
                    {currentStep.instruction}
                  </Text>
                  <Text style={styles.currentDist}>{currentStep.distance}</Text>
                </View>
              </View>
            )}

            {/* Expanded steps list */}
            {bottomSheetExpanded && steps.length > 0 && (
              <ScrollView
                style={styles.stepsList}
                showsVerticalScrollIndicator={false}
              >
                {steps.map((step, i) => (
                  <View
                    key={i}
                    style={[
                      styles.stepRow,
                      i === currentStepIndex && styles.stepRowActive,
                    ]}
                  >
                    <View style={[
                      styles.stepIconSmall,
                      i === currentStepIndex && { backgroundColor: PRIMARY },
                    ]}>
                      <Ionicons
                        name={stepIconForInstruction(step.instruction, step.type)}
                        size={14}
                        color={i === currentStepIndex ? '#fff' : '#999'}
                      />
                    </View>
                    <Text style={[
                      styles.stepInstruction,
                      i === currentStepIndex && { color: '#fff' },
                    ]} numberOfLines={2}>
                      {step.instruction}
                    </Text>
                    <Text style={styles.stepDist}>{step.distance}</Text>
                  </View>
                ))}
              </ScrollView>
            )}
          </>
        )}

        {/* Start / Stop button */}
        <TouchableOpacity
          style={[
            styles.navBtn,
            navigating ? styles.navBtnStop : styles.navBtnStart,
          ]}
          onPress={navigating ? stopNavigation : startNavigation}
          disabled={loading || (!spot && !navigating)}
        >
          <Text style={styles.navBtnText}>
            {navigating ? 'Stop Navigation' : 'Start Walking 🔥'}
          </Text>
        </TouchableOpacity>
      </Animated.View>

      {/* Full-screen loading overlay */}
      {loading && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator color={PRIMARY} size="large" />
          <Text style={styles.loadingText}>Getting route…</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BG,
  },

  // Header
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingTop: Platform.OS === 'ios' ? 56 : 36,
    paddingBottom: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(10,10,10,0.82)',
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  headerCenter: {
    flex: 1,
  },
  headerDist: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  headerSpot: {
    color: '#aaa',
    fontSize: 12,
    marginTop: 2,
  },
  walkIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 8,
    gap: 2,
  },
  footEmoji: {
    fontSize: 18,
  },

  // Map markers
  userDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(59,130,246,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  userDotInner: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#3B82F6',
    borderWidth: 2,
    borderColor: '#fff',
  },
  destMarker: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: CARD,
    borderWidth: 2,
    borderColor: PRIMARY,
    alignItems: 'center',
    justifyContent: 'center',
  },
  destEmoji: {
    fontSize: 20,
  },

  // Bottom Sheet
  bottomSheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: CARD,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingBottom: Platform.OS === 'ios' ? 28 : 16,
    paddingHorizontal: 16,
    overflow: 'hidden',
  },
  handleArea: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 6,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#444',
  },

  // Current step
  currentStep: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    gap: 12,
  },
  stepIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  currentStepText: {
    flex: 1,
  },
  currentInstruction: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 20,
  },
  currentDist: {
    color: '#888',
    fontSize: 13,
    marginTop: 2,
  },

  // Steps list
  stepsList: {
    marginTop: 12,
    maxHeight: EXPANDED_HEIGHT - COLLAPSED_HEIGHT - 20,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#2A2A2A',
    gap: 10,
  },
  stepRowActive: {
    backgroundColor: 'rgba(255,107,53,0.08)',
    borderRadius: 8,
    paddingHorizontal: 6,
  },
  stepIconSmall: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#2A2A2A',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  stepInstruction: {
    flex: 1,
    color: '#aaa',
    fontSize: 13,
    lineHeight: 18,
  },
  stepDist: {
    color: '#666',
    fontSize: 12,
    flexShrink: 0,
  },

  // Arrived
  arrivedContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  arrivedText: {
    color: '#fff',
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  arrivedSub: {
    color: '#aaa',
    fontSize: 14,
    marginTop: 4,
  },

  // Nav button
  navBtn: {
    marginTop: 12,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navBtnStart: {
    backgroundColor: PRIMARY,
  },
  navBtnStop: {
    backgroundColor: '#2A2A2A',
  },
  navBtnText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.3,
  },

  // Loading overlay
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(10,10,10,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    color: '#aaa',
    fontSize: 15,
  },
});
