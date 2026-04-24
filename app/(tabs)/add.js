import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useFocusEffect } from 'expo-router';
import {
  View, Text, StyleSheet, TouchableOpacity, Pressable,
  TextInput, ScrollView, KeyboardAvoidingView,
  Platform, Image, ActivityIndicator, Animated, Dimensions,
} from 'react-native';
import { CameraView, useCameraPermissions, useMicrophonePermissions } from 'expo-camera';
import { Video, ResizeMode } from 'expo-av';
import { GestureDetector, Gesture } from 'react-native-gesture-handler';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { apiFetch } from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import { useSpots } from '../../context/SpotsContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const { width: W, height: H } = Dimensions.get('window');

const CATEGORIES = [
  { key: 'food', label: 'Food', emoji: '🍔' },
  { key: 'art', label: 'Art', emoji: '🎨' },
  { key: 'event', label: 'Event', emoji: '🎉' },
  { key: 'vibe', label: 'Vibe', emoji: '✨' },
  { key: 'nature', label: 'Nature', emoji: '🌿' },
];

const MOOD_TAGS = [
  { key: 'vibes', label: 'Vibes only', emoji: '🌙', color: '#A855F7' },
  { key: 'must_go', label: 'Must go 🚀', emoji: '🚀', color: '#FF5C00' },
  { key: 'hidden_gem', label: 'Hidden gem', emoji: '🤫', color: '#10B981' },
  { key: 'late_night', label: 'Late night', emoji: '🦉', color: '#6366F1' },
  { key: 'overhyped', label: 'Overhyped', emoji: '🙄', color: '#EF4444' },
];

export default function AddScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { addSpot } = useSpots();
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const [micPermission, requestMicPermission] = useMicrophonePermissions();

  const [step, setStep] = useState('camera'); // 'camera' | 'preview' | 'form' | 'success'
  const [photoUri, setPhotoUri] = useState(null);
  const [mediaMode, setMediaMode] = useState('photo'); // 'photo' | 'video'
  const [videoUri, setVideoUri] = useState(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0); // 0-15
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('vibe');
  const [visibility, setVisibility] = useState(0);
  const [location, setLocation] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [facing, setFacing] = useState('back');
  const [flash, setFlash] = useState('off'); // 'off' | 'on' | 'auto'
  const [zoomLabel, setZoomLabel] = useState('1x'); // '0.5x' | '1x'
  const [zoomValue, setZoomValue] = useState(0); // 0=natural(1x), positive=zoomed in
  const [nearbySpot, setNearbySpot] = useState(null); // {id, title, distance_meters}
  const [mentionQuery, setMentionQuery] = useState(null); // string after '@'
  const [mentionSuggestions, setMentionSuggestions] = useState([]);
  const [mentionLoading, setMentionLoading] = useState(false);
  const [moodTag, setMoodTag] = useState(null);
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [closeFriendsOnly, setCloseFriendsOnly] = useState(false);

  const cameraRef = useRef(null);
  const isCapturing = useRef(false);
  const isRecordingRef = useRef(false);
  const recordPressTimer = useRef(null);
  const recordTickInterval = useRef(null);
  const recordStartTime = useRef(0);
  const stopWhenReady = useRef(false);
  const recordProgressAnim = useRef(new Animated.Value(0)).current;
  const pinchStartZoom = useRef(0);
  const successScale = useRef(new Animated.Value(0)).current;
  const successOpacity = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const anonKnob = useRef(new Animated.Value(0)).current;
  const closeFriendsKnob = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    requestMicPermission();
  }, []);

  useEffect(() => {
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return;
      try {
        const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        const coords = { lat: loc.coords.latitude, lng: loc.coords.longitude };
        setLocation(coords);
        // Check for nearby spots (~10min walk = 800m)
        try {
          const data = await apiFetch(`/spots/nearby?lat=${coords.lat}&lng=${coords.lng}&radius=30`);
          if (data?.nearby) {
            setNearbySpot(data.nearby);
          }
        } catch (_) {}
      } catch (_) {}
    })();
  }, []);

  // Reset to camera when re-entering the screen after a successful post
  useFocusEffect(
    useCallback(() => {
      setStep(s => (s === 'success' ? 'camera' : s));
    }, [])
  );

  // Pulse animation for success screen
  useEffect(() => {
    if (step === 'success') {
      // Entrance animation
      Animated.parallel([
        Animated.spring(successScale, { toValue: 1, useNativeDriver: true, tension: 60, friction: 7 }),
        Animated.timing(successOpacity, { toValue: 1, duration: 400, useNativeDriver: true }),
      ]).start();
      // Pulse the flame
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, { toValue: 1.2, duration: 600, useNativeDriver: true }),
          Animated.timing(pulseAnim, { toValue: 1, duration: 600, useNativeDriver: true }),
        ])
      ).start();
      // Auto-navigate back to map after 2.5s
      const timer = setTimeout(() => {
        router.replace('/(tabs)');
      }, 2500);
      return () => clearTimeout(timer);
    }
  }, [step]);

  function resetForm() {
    setStep('camera');
    setPhotoUri(null);
    setVideoUri(null);
    setMediaMode('photo');
    setIsRecording(false);
    isRecordingRef.current = false;
    setRecordSeconds(0);
    recordProgressAnim.setValue(0);
    clearInterval(recordTickInterval.current);
    setTitle('');
    setDescription('');
    setCategory('vibe');
    setVisibility(0);
    setError(null);
    setLoading(false);
    successScale.setValue(0);
    successOpacity.setValue(0);
    pulseAnim.setValue(1);
    setMoodTag(null);
    setIsAnonymous(false);
    setCloseFriendsOnly(false);
    anonKnob.setValue(0);
    closeFriendsKnob.setValue(0);
  }

  function toggleZoom() {
    if (zoomLabel === '1x') {
      setZoomLabel('2x');
      setZoomValue(0.3);    // mild zoom-in
    } else {
      setZoomLabel('1x');
      setZoomValue(0);      // natural (no zoom)
    }
  }

  function cycleFlash() {
    setFlash(f => f === 'off' ? 'on' : f === 'on' ? 'auto' : 'off');
  }

  function toggleAnon() {
    const next = !isAnonymous;
    Animated.timing(anonKnob, { toValue: next ? 20 : 0, duration: 200, useNativeDriver: true }).start();
    setIsAnonymous(next);
  }

  function toggleCloseFriends() {
    const next = !closeFriendsOnly;
    Animated.timing(closeFriendsKnob, { toValue: next ? 20 : 0, duration: 200, useNativeDriver: true }).start();
    setCloseFriendsOnly(next);
  }

  const pinchGesture = Gesture.Pinch()
    .onStart(() => { pinchStartZoom.current = zoomValue; })
    .onUpdate(e => {
      const newZoom = Math.min(1, Math.max(0, pinchStartZoom.current + (e.scale - 1) * 0.3));
      setZoomValue(newZoom);
    });

  async function takePicture() {
    if (!cameraRef.current || isCapturing.current) return;
    isCapturing.current = true;
    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.85, base64: false });
      setPhotoUri(photo.uri);
      setMediaMode('photo');
      setStep('preview');
    } catch (e) {
      setError('Failed to take photo');
    } finally {
      isCapturing.current = false;
    }
  }

  async function startRecording() {
    if (!cameraRef.current || isCapturing.current) return;
    stopWhenReady.current = false;
    isCapturing.current = true;
    isRecordingRef.current = true;
    recordStartTime.current = Date.now();
    setIsRecording(true);
    setRecordSeconds(0);
    recordProgressAnim.setValue(0);
    Animated.timing(recordProgressAnim, {
      toValue: 1,
      duration: 15000,
      useNativeDriver: false,
    }).start();
    recordTickInterval.current = setInterval(() => {
      setRecordSeconds(s => s + 1);
    }, 1000);
    try {
      const result = await cameraRef.current.recordAsync({ maxDuration: 15 });
      if (result?.uri) {
        setVideoUri(result.uri);
        setMediaMode('video');
        setStep('preview');
      }
    } catch (e) {
      // ignore – user stopped or permission issue
    } finally {
      isCapturing.current = false;
      isRecordingRef.current = false;
      stopWhenReady.current = false;
      setIsRecording(false);
      setRecordSeconds(0);
      recordProgressAnim.setValue(0);
      clearInterval(recordTickInterval.current);
    }
  }

  function stopRecording() {
    if (!isRecordingRef.current) return;
    // Ensure at least 600ms of recording so the native layer has time to start
    const elapsed = Date.now() - recordStartTime.current;
    const minMs = 600;
    if (elapsed < minMs) {
      stopWhenReady.current = true;
      setTimeout(() => {
        if (stopWhenReady.current && cameraRef.current) {
          cameraRef.current.stopRecording();
        }
      }, minMs - elapsed);
    } else {
      cameraRef.current?.stopRecording();
    }
  }

  function handleShutterPressIn() {
    // Hold 400ms → start video recording
    recordPressTimer.current = setTimeout(() => {
      recordPressTimer.current = null;
      startRecording();
    }, 400);
  }

  function handleShutterPressOut() {
    if (recordPressTimer.current) {
      // Released before 400ms → quick tap → take photo
      clearTimeout(recordPressTimer.current);
      recordPressTimer.current = null;
      takePicture();
      return;
    }
    // Released after recording triggered → stop recording
    stopRecording();
  }

  async function handlePost() {
    if (!title.trim()) {
      setError('Add a title first');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const mediaUrl = videoUri || photoUri || `https://picsum.photos/seed/${Math.floor(Math.random() * 99999)}/800/1422`;
      const body = {
        title: title.trim(),
        description: description.trim(),
        media_url: mediaUrl,
        media_type: mediaMode === 'video' ? 'video' : 'image',
        lat: location?.lat ?? null,
        lng: location?.lng ?? null,
        category,
        visibility: parseInt(visibility) || 0,
        mood_tag: moodTag,
        is_anonymous: isAnonymous ? 1 : 0,
        close_friends_only: closeFriendsOnly ? 1 : 0,
      };
      if (nearbySpot) {
        body.parent_spot_id = nearbySpot.id;
      }
      const data = await apiFetch('/spots', { method: 'POST', body });
      if (data?.id) {
        // Only add to map if it's a root spot (no parent)
        if (!data.parent_spot) addSpot(data);
        else addSpot(data.parent_spot); // refresh parent's spotted_count
      }
      setStep('success');
    } catch (err) {
      setError(err.message ?? 'Failed to post. Try again.');
    } finally {
      setLoading(false);
    }
  }

  // -- PERMISSION SCREEN
  if (!permission) {
    return <View style={styles.container} />;
  }
  if (!permission.granted) {
    return (
      <View style={[styles.container, styles.center]}>
        <Ionicons name="camera-outline" size={56} color="#7C3AED" />
        <Text style={styles.permTitle}>Camera Access</Text>
        <Text style={styles.permSub}>Flare needs your camera to post moments</Text>
        <TouchableOpacity style={styles.permBtn} onPress={requestPermission}>
          <Text style={styles.permBtnText}>Allow Camera</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // -- CAMERA SCREEN
  if (step === 'camera') {
    const flashIcon = flash === 'on' ? 'flash' : flash === 'auto' ? 'flash-outline' : 'flash-off-outline';
    const flashColor = flash === 'off' ? '#6B7280' : '#FBBF24';
    return (
      <View style={{ flex: 1, backgroundColor: '#06060B' }}>
        <GestureDetector gesture={pinchGesture}>
          <CameraView
            ref={cameraRef}
            style={StyleSheet.absoluteFillObject}
            facing={facing}
            flash={flash}
            zoom={zoomValue}
            mode="video"
          />
        </GestureDetector>

        {/* Corner guides */}
        <View pointerEvents="none" style={StyleSheet.absoluteFillObject}>
          <View style={[styles.corner, styles.cornerTL]} />
          <View style={[styles.corner, styles.cornerTR]} />
          <View style={[styles.corner, styles.cornerBL]} />
          <View style={[styles.corner, styles.cornerBR]} />
        </View>

        {/* Top controls */}
        <View style={[styles.camHeader, { paddingTop: insets.top + 8 }]}>
          <TouchableOpacity onPress={() => router.replace('/(tabs)')} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
            <Ionicons name="close" size={28} color="#fff" />
          </TouchableOpacity>
          <TouchableOpacity onPress={cycleFlash} style={styles.flashBtn}>
            <Ionicons name={flashIcon} size={26} color={flashColor} />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.camControlBtn}
            onPress={() => setFacing(f => f === 'back' ? 'front' : 'back')}
          >
            <Ionicons name="camera-reverse-outline" size={28} color="#fff" />
          </TouchableOpacity>
        </View>

        {/* Bottom controls */}
        <View style={[styles.camBottomWrapper, { paddingBottom: insets.bottom + 24 }]}>
          {/* Zoom selector */}
          <View style={styles.zoomRow}>
            <TouchableOpacity
              style={[styles.zoomBtn, zoomLabel === '1x' && styles.zoomBtnActive]}
              onPress={() => { setZoomLabel('1x'); setZoomValue(0); }}
            >
              <Text style={[styles.zoomBtnText, zoomLabel === '1x' && styles.zoomBtnTextActive]}>1x</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.zoomBtn, zoomLabel === '2x' && styles.zoomBtnActive]}
              onPress={() => { setZoomLabel('2x'); setZoomValue(0.3); }}
            >
              <Text style={[styles.zoomBtnText, zoomLabel === '2x' && styles.zoomBtnTextActive]}>2x</Text>
            </TouchableOpacity>
          </View>

          {/* Shutter row */}
          <View style={styles.camBottom}>
            {/* Recording progress ring */}
            <View style={styles.shutterWrapper}>
              {isRecording && (
                <Animated.View
                  style={[
                    styles.recordRing,
                    {
                      borderTopColor: recordProgressAnim.interpolate({
                        inputRange: [0, 0.25, 0.5, 0.75, 1],
                        outputRange: ['#FF3B30', '#FF3B30', '#FF3B30', '#FF3B30', '#FF3B30'],
                      }),
                      opacity: 1,
                      transform: [{
                        rotate: recordProgressAnim.interpolate({
                          inputRange: [0, 1],
                          outputRange: ['0deg', '360deg'],
                        }),
                      }],
                    },
                  ]}
                />
              )}
              <Pressable
                style={[styles.shutterBtn, isRecording && styles.shutterBtnRecording]}
                onPressIn={handleShutterPressIn}
                onPressOut={handleShutterPressOut}
              >
                {isRecording ? (
                  <View style={styles.shutterStop}>
                    <Text style={styles.recordCountdown}>{15 - recordSeconds}</Text>
                  </View>
                ) : (
                  <View style={styles.shutterInner} />
                )}
              </Pressable>
            </View>
          </View>
          {/* Hold hint */}
          <Text style={styles.shutterHint}>
            {isRecording ? '🔴 Aufnahme läuft – loslassen zum Speichern' : 'Tippen = Foto · Halten = Video (15s)'}
          </Text>
        </View>
      </View>
    );
  }

  // -- PREVIEW SCREEN
  if (step === 'preview') {
    const isVideo = mediaMode === 'video' && videoUri;
    return (
      <View style={{ flex: 1, backgroundColor: '#06060B' }}>
        {isVideo ? (
          <Video
            source={{ uri: videoUri }}
            style={StyleSheet.absoluteFillObject}
            resizeMode={ResizeMode.COVER}
            shouldPlay
            isLooping
            isMuted={false}
          />
        ) : (
          <Image source={{ uri: photoUri }} style={StyleSheet.absoluteFillObject} resizeMode="cover" />
        )}

        {/* Video badge */}
        {isVideo && (
          <View style={styles.videoBadge}>
            <Ionicons name="videocam" size={14} color="#fff" />
            <Text style={styles.videoBadgeText}>Video</Text>
          </View>
        )}

        {/* Top */}
        <View style={[styles.camHeader, { paddingTop: insets.top + 8 }]}>
          <TouchableOpacity onPress={() => { setStep('camera'); setVideoUri(null); setMediaMode('photo'); }}>
            <Ionicons name="arrow-back" size={26} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.camTitle}>Vorschau</Text>
          <View style={{ width: 28 }} />
        </View>

        {/* Bottom */}
        <View style={[styles.camBottomWrapper, { paddingBottom: insets.bottom + 24 }]}>
          <View style={[styles.camBottom, { gap: 16 }]}>
            <TouchableOpacity
              style={styles.retakeBtn}
              onPress={() => { setStep('camera'); setVideoUri(null); setMediaMode('photo'); }}
            >
              <Ionicons name="camera-reverse-outline" size={20} color="#fff" />
              <Text style={styles.retakeBtnText}>Neu</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.usePhotoBtn} onPress={() => setStep('form')}>
              <Text style={styles.usePhotoBtnText}>{isVideo ? 'Video verwenden' : 'Foto verwenden'}</Text>
              <Ionicons name="arrow-forward" size={20} color="#fff" />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  }

  // -- SUCCESS SCREEN
  if (step === 'success') {
    const isSpotted = !!nearbySpot;
    const successMedia = videoUri || photoUri;
    return (
      <View style={[styles.container, styles.center, { backgroundColor: '#06060B' }]}>
        {successMedia && (
          <Image source={{ uri: videoUri ? undefined : photoUri }} style={styles.successBg} resizeMode="cover" blurRadius={20} />
        )}
        {photoUri && !videoUri && (
          <Image source={{ uri: photoUri }} style={styles.successBg} resizeMode="cover" blurRadius={20} />
        )}
        <View style={styles.successOverlay} />
        <Animated.View style={[styles.successCard, { opacity: successOpacity, transform: [{ scale: successScale }] }]}>
          <Animated.Text style={[styles.successFlame, { transform: [{ scale: pulseAnim }] }]}>
            {isSpotted ? '📍' : '🔥'}
          </Animated.Text>
          <Text style={styles.successTitle}>{isSpotted ? 'Spotted!' : 'Flare Posted!'}</Text>
          <Text style={styles.successSub}>
            {isSpotted
              ? `Added under "${nearbySpot.title}"`
              : 'Your moment is live on the map'}
          </Text>
          {isSpotted && (
            <View style={styles.successSpottedBadge}>
              <Text style={styles.successSpottedText}>
                #{(nearbySpot.spotted_count ?? 0) + 1} to spot this location 🔥
              </Text>
            </View>
          )}
          {videoUri ? (
            <Video
              source={{ uri: videoUri }}
              style={styles.successThumb}
              resizeMode={ResizeMode.COVER}
              shouldPlay
              isLooping
              isMuted
            />
          ) : photoUri ? (
            <Image source={{ uri: photoUri }} style={styles.successThumb} resizeMode="cover" />
          ) : null}
        </Animated.View>
      </View>
    );
  }

  // -- FORM SCREEN
  return (
    <View style={styles.container}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={styles.formScroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={[styles.formHeader, { paddingTop: insets.top + 8 }]}>
            <TouchableOpacity onPress={() => setStep('preview')} style={styles.backBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="arrow-back" size={22} color="#fff" />
            </TouchableOpacity>
            <Text style={styles.screenTitle}>New Flare</Text>
            <View style={{ width: 28 }} />
          </View>

          {(videoUri || photoUri) && (
            <View style={styles.photoStrip}>
              {mediaMode === 'video' && videoUri ? (
                <Video
                  source={{ uri: videoUri }}
                  style={styles.photoStripImg}
                  resizeMode={ResizeMode.COVER}
                  shouldPlay
                  isLooping
                  isMuted
                />
              ) : (
                <Image source={{ uri: photoUri }} style={styles.photoStripImg} resizeMode="cover" />
              )}
              <TouchableOpacity style={styles.photoStripRetake} onPress={() => { setStep('camera'); setVideoUri(null); setMediaMode('photo'); }}>
                <Ionicons name="camera-reverse-outline" size={16} color="#fff" />
                <Text style={{ color: '#fff', fontSize: 12, marginLeft: 4 }}>Neu</Text>
              </TouchableOpacity>
            </View>
          )}

          <TextInput
            style={styles.input}
            placeholder="What's happening here? 🔥"
            placeholderTextColor="#4B5563"
            value={title}
            onChangeText={setTitle}
            maxLength={100}
          />

          <View style={{ marginHorizontal: 16, marginBottom: 12 }}>
            <TextInput
              style={[styles.input, styles.multilineInput, { marginHorizontal: 0, marginBottom: 0 }]}
              placeholder="Tell people more... @mention"
              placeholderTextColor="#4B5563"
              value={description}
              onChangeText={async (text) => {
                setDescription(text);
                // Detect @mention: find last word starting with @
                const match = text.match(/@(\w*)$/);
                if (match) {
                  const q = match[1];
                  setMentionQuery(q);
                  if (q.length >= 1) {
                    setMentionLoading(true);
                    try {
                      const data = await apiFetch(`/users/search?q=${encodeURIComponent(q)}`);
                      setMentionSuggestions((data.users ?? data).slice(0, 5));
                    } catch { setMentionSuggestions([]); }
                    setMentionLoading(false);
                  } else {
                    setMentionSuggestions([]);
                  }
                } else {
                  setMentionQuery(null);
                  setMentionSuggestions([]);
                }
              }}
              multiline
              numberOfLines={3}
              maxLength={300}
              textAlignVertical="top"
            />
            {mentionQuery !== null && mentionSuggestions.length > 0 && (
              <View style={styles.mentionList}>
                {mentionSuggestions.map(u => (
                  <TouchableOpacity
                    key={u.id}
                    style={styles.mentionItem}
                    onPress={() => {
                      // Replace the trailing @query with @username
                      const replaced = description.replace(/@(\w*)$/, `@${u.username} `);
                      setDescription(replaced);
                      setMentionQuery(null);
                      setMentionSuggestions([]);
                    }}
                  >
                    <Text style={styles.mentionEmoji}>{u.avatar_emoji || '👤'}</Text>
                    <View>
                      <Text style={styles.mentionName}>{u.display_name || u.username}</Text>
                      <Text style={styles.mentionUsername}>@{u.username}</Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>

          <Text style={styles.sectionLabel}>Category</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsRow} contentContainerStyle={{ paddingHorizontal: 4, gap: 8 }}>
            {CATEGORIES.map(cat => (
              <TouchableOpacity
                key={cat.key}
                style={[styles.chip, category === cat.key && styles.chipSelected]}
                onPress={() => setCategory(cat.key)}
              >
                <Text style={styles.chipEmoji}>{cat.emoji}</Text>
                <Text style={[styles.chipText, category === cat.key && styles.chipTextSelected]}>{cat.label}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {/* Mood Tag Picker */}
          <Text style={styles.sectionLabel}>Vibe check</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginLeft: 12, marginBottom: 16 }} contentContainerStyle={{ paddingHorizontal: 4, gap: 8 }}>
            {MOOD_TAGS.map(tag => {
              const selected = moodTag === tag.key;
              return (
                <TouchableOpacity
                  key={tag.key}
                  onPress={() => setMoodTag(selected ? null : tag.key)}
                  style={{
                    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20,
                    backgroundColor: selected ? tag.color + '22' : '#12121F',
                    borderWidth: 1.5,
                    borderColor: selected ? '#7C3AED' : 'rgba(255,255,255,0.07)',
                    marginRight: 8,
                  }}
                >
                  <Text style={{ fontSize: 14, color: selected ? tag.color : '#A1A1B5' }}>
                    {tag.emoji} {tag.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Anonymous + Close Friends toggles */}
          <View style={{ backgroundColor: '#12121F', borderRadius: 20, marginBottom: 12, marginHorizontal: 16, paddingHorizontal: 16, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(109,40,217,0.1)' }}>
            {/* Anonymous Toggle */}
            <TouchableOpacity
              style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 14, borderBottomWidth: 0.5, borderBottomColor: 'rgba(255,255,255,0.07)' }}
              onPress={toggleAnon}
              activeOpacity={0.8}
            >
              <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: isAnonymous ? 'rgba(109,40,217,0.15)' : 'rgba(255,255,255,0.05)', alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
                <Ionicons name="person-outline" size={18} color={isAnonymous ? '#8B5CF6' : '#4B4B6A'} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '600' }}>Post anonymously</Text>
                <Text style={{ color: '#A1A1B5', fontSize: 12, marginTop: 2 }}>Your name won't be shown</Text>
              </View>
              <View style={{ width: 46, height: 26, borderRadius: 13, backgroundColor: isAnonymous ? '#7C3AED' : 'rgba(255,255,255,0.07)', justifyContent: 'center', padding: 2 }}>
                <Animated.View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff', transform: [{ translateX: anonKnob }] }} />
              </View>
            </TouchableOpacity>

            {/* Close Friends Toggle */}
            <TouchableOpacity
              style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 14 }}
              onPress={toggleCloseFriends}
              activeOpacity={0.8}
            >
              <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: closeFriendsOnly ? 'rgba(109,40,217,0.15)' : 'rgba(255,255,255,0.05)', alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
                <Ionicons name="people-outline" size={18} color={closeFriendsOnly ? '#8B5CF6' : '#4B4B6A'} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '600' }}>Close Friends only</Text>
                <Text style={{ color: '#A1A1B5', fontSize: 12, marginTop: 2 }}>Only your friends can see this</Text>
              </View>
              <View style={{ width: 46, height: 26, borderRadius: 13, backgroundColor: closeFriendsOnly ? '#7C3AED' : 'rgba(255,255,255,0.07)', justifyContent: 'center', padding: 2 }}>
                <Animated.View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff', transform: [{ translateX: closeFriendsKnob }] }} />
              </View>
            </TouchableOpacity>
          </View>

          <View style={styles.locationRow}>
            <Ionicons name="location-outline" size={14} color={location ? '#8B5CF6' : '#4B4B6A'} />
            <Text style={[styles.locationText, { color: location ? '#8B5CF6' : '#4B4B6A' }]}>
              {location ? 'Using current location' : 'Location unavailable'}
            </Text>
          </View>

          {/* Nearby spot – silent auto-group, no UI */}

          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          <TouchableOpacity
            style={[styles.postBtn, (loading || !title.trim()) && styles.postBtnDisabled]}
            onPress={handlePost}
            disabled={loading || !title.trim()}
            activeOpacity={0.85}
          >
            {loading ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <>
                <Text style={styles.postBtnText}>Post to Flare</Text>
                <Text style={{ fontSize: 18 }}>{'🔥'}</Text>
              </>
            )}
          </TouchableOpacity>

          <View style={{ height: insets.bottom + 20 }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#06060B' },
  center: { alignItems: 'center', justifyContent: 'center' },
  permTitle: { color: '#fff', fontSize: 22, fontWeight: '800', marginTop: 16, marginBottom: 8 },
  permSub: { color: '#4B4B6A', fontSize: 14, textAlign: 'center', paddingHorizontal: 40, marginBottom: 24 },
  permBtn: { backgroundColor: '#7C3AED', paddingHorizontal: 32, paddingVertical: 14, borderRadius: 30, shadowColor: '#7C3AED', shadowOpacity: 0.5, shadowRadius: 12, elevation: 8 },
  permBtnText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  camHeader: {
    position: 'absolute', top: 0, left: 0, right: 0,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingBottom: 12,
    zIndex: 10,
  },
  camTitle: { color: '#fff', fontSize: 17, fontWeight: '700' },
  flashBtn: {
    padding: 8,
    backgroundColor: 'rgba(13,13,26,0.85)',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(109,40,217,0.25)',
  },
  camControlBtn: {
    padding: 6,
    backgroundColor: 'rgba(13,13,26,0.85)',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(109,40,217,0.25)',
  },
  corner: { position: 'absolute', width: 32, height: 32, borderColor: 'rgba(255,255,255,0.7)', borderWidth: 2.5 },
  cornerTL: { top: 100, left: 20, borderRightWidth: 0, borderBottomWidth: 0, borderTopLeftRadius: 5 },
  cornerTR: { top: 100, right: 20, borderLeftWidth: 0, borderBottomWidth: 0, borderTopRightRadius: 5 },
  cornerBL: { bottom: 180, left: 20, borderRightWidth: 0, borderTopWidth: 0, borderBottomLeftRadius: 5 },
  cornerBR: { bottom: 180, right: 20, borderLeftWidth: 0, borderTopWidth: 0, borderBottomRightRadius: 5 },
  camBottom: {
    alignItems: 'center', justifyContent: 'center', flexDirection: 'row',
    paddingTop: 16,
    zIndex: 10,
  },
  camBottomWrapper: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    alignItems: 'center',
    zIndex: 10,
  },
  zoomRow: {
    flexDirection: 'row', gap: 8, marginBottom: 18,
  },
  zoomBtn: {
    paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20,
    backgroundColor: 'rgba(13,13,26,0.85)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.07)',
  },
  zoomBtnActive: { backgroundColor: 'rgba(109,40,217,0.85)', borderColor: '#7C3AED' },
  zoomBtnText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  zoomBtnTextActive: { color: '#fff' },
  shutterBtn: {
    width: 76, height: 76, borderRadius: 38,
    borderWidth: 3, borderColor: '#7C3AED',
    alignItems: 'center', justifyContent: 'center',
    shadowColor: '#7C3AED', shadowOpacity: 0.4, shadowRadius: 12, elevation: 6,
  },
  shutterBtnRecording: {
    borderColor: '#FF3B30',
    shadowColor: '#FF3B30',
    shadowOpacity: 0.6,
    shadowRadius: 16,
  },
  shutterWrapper: {
    width: 92, height: 92,
    alignItems: 'center', justifyContent: 'center',
  },
  recordRing: {
    position: 'absolute',
    width: 88, height: 88, borderRadius: 44,
    borderWidth: 3,
    borderColor: 'transparent',
    borderTopColor: '#FF3B30',
  },
  shutterStop: {
    width: 36, height: 36, borderRadius: 8,
    backgroundColor: '#FF3B30',
    alignItems: 'center', justifyContent: 'center',
  },
  recordCountdown: {
    color: '#fff', fontWeight: '900', fontSize: 16,
  },
  shutterHint: {
    color: 'rgba(255,255,255,0.55)',
    fontSize: 11, fontWeight: '500',
    marginTop: 8, textAlign: 'center',
  },
  videoBadge: {
    position: 'absolute', top: 90, left: 16,
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: 'rgba(255,59,48,0.85)',
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20,
    zIndex: 20,
  },
  videoBadgeText: { color: '#fff', fontWeight: '700', fontSize: 12 },
  shutterInner: { width: 60, height: 60, borderRadius: 30, backgroundColor: '#7C3AED' },
  retakeBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 20, paddingVertical: 12,
    backgroundColor: 'rgba(13,13,26,0.9)', borderRadius: 30,
    borderWidth: 1, borderColor: 'rgba(109,40,217,0.25)',
  },
  retakeBtnText: { color: '#fff', fontWeight: '600', fontSize: 14 },
  usePhotoBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 28, paddingVertical: 12,
    backgroundColor: '#7C3AED', borderRadius: 30,
    shadowColor: '#7C3AED', shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.55, shadowRadius: 20, elevation: 12,
  },
  usePhotoBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  successBg: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  successOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(6,6,11,0.8)' },
  successCard: {
    alignItems: 'center', backgroundColor: 'rgba(13,13,26,0.97)',
    borderRadius: 28, padding: 32, marginHorizontal: 24,
    borderWidth: 1, borderColor: 'rgba(109,40,217,0.35)',
  },
  successFlame: { fontSize: 56, marginBottom: 8 },
  successTitle: { color: '#8B5CF6', fontSize: 26, fontWeight: '900', marginBottom: 6 },
  successSub: { color: '#A1A1B5', fontSize: 14, marginBottom: 16 },
  successThumb: { width: W - 96, height: (W - 96) * (16 / 9) / 3, borderRadius: 12 },
  formHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingBottom: 12,
  },
  backBtn: {
    padding: 8,
    backgroundColor: 'rgba(13,13,26,0.9)',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(109,40,217,0.25)',
  },
  screenTitle: { color: '#fff', fontSize: 18, fontWeight: '800' },
  photoStrip: {
    marginHorizontal: 16, marginBottom: 16, borderRadius: 16, overflow: 'hidden',
    aspectRatio: 9 / 16, position: 'relative',
  },
  photoStripImg: { width: '100%', height: '100%' },
  photoStripRetake: {
    position: 'absolute', bottom: 10, right: 10,
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.7)', borderRadius: 20,
    paddingHorizontal: 12, paddingVertical: 6,
  },
  formScroll: { paddingTop: 8 },
  input: {
    backgroundColor: '#12121F', color: '#fff', borderRadius: 14,
    paddingHorizontal: 16, paddingVertical: 14, fontSize: 15,
    marginHorizontal: 16, marginBottom: 12,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)',
  },
  multilineInput: { height: 90, paddingTop: 14 },
  sectionLabel: { color: '#4B4B6A', fontSize: 12, fontWeight: '600', marginLeft: 20, marginBottom: 8, letterSpacing: 0.5, textTransform: 'uppercase' },
  chipsRow: { marginLeft: 12, marginBottom: 16 },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20,
    backgroundColor: 'rgba(13,13,26,0.9)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.07)', marginRight: 8,
  },
  chipSelected: { backgroundColor: '#7C3AED', borderColor: '#7C3AED' },
  chipEmoji: { fontSize: 14 },
  chipText: { color: '#A1A1B5', fontSize: 13, fontWeight: '600' },
  chipTextSelected: { color: '#FFFFFF' },
  locationRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: 20, marginBottom: 10 },
  locationText: { fontSize: 13 },
  mentionList: {
    backgroundColor: '#12121F',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(109,40,217,0.2)',
    overflow: 'hidden',
    marginTop: 4,
  },
  mentionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.07)',
  },
  mentionEmoji: { fontSize: 20 },
  mentionName: { color: '#fff', fontSize: 14, fontWeight: '600' },
  mentionUsername: { color: '#8B5CF6', fontSize: 12 },
  nearbyBanner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    marginHorizontal: 16, marginBottom: 16, padding: 14,
    borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.07)',
    backgroundColor: '#12121F',
  },
  nearbyBannerActive: { borderColor: 'rgba(109,40,217,0.35)', backgroundColor: 'rgba(109,40,217,0.1)' },
  nearbyBannerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  nearbyBannerEmoji: { fontSize: 22 },
  nearbyBannerTitle: { color: '#fff', fontSize: 13, fontWeight: '700' },
  nearbyBannerSub: { color: '#A1A1B5', fontSize: 11, marginTop: 2, maxWidth: W - 130 },
  nearbyToggle: {
    width: 40, height: 22, borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.07)', justifyContent: 'center', paddingHorizontal: 2,
  },
  nearbyToggleOn: { backgroundColor: '#7C3AED' },
  nearbyToggleThumb: { width: 18, height: 18, borderRadius: 9, backgroundColor: '#fff', alignSelf: 'flex-start' },
  nearbyToggleThumbOn: { alignSelf: 'flex-end' },
  successSpottedBadge: {
    backgroundColor: 'rgba(109,40,217,0.15)', borderRadius: 20, borderWidth: 1, borderColor: 'rgba(109,40,217,0.35)',
    paddingHorizontal: 14, paddingVertical: 6, marginBottom: 16,
  },
  successSpottedText: { color: '#8B5CF6', fontSize: 13, fontWeight: '700' },
  errorText: { color: '#EF4444', fontSize: 13, marginHorizontal: 16, marginBottom: 12 },
  postBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    marginHorizontal: 16, paddingVertical: 16, borderRadius: 30,
    backgroundColor: '#7C3AED',
    shadowColor: '#7C3AED', shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.55, shadowRadius: 20, elevation: 12,
  },
  postBtnDisabled: { opacity: 0.4 },
  postBtnText: { color: '#fff', fontSize: 17, fontWeight: '800' },
});
