import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View, Text, ScrollView, StyleSheet, TouchableOpacity,
  TextInput, Modal, Alert, RefreshControl,
  Image, Dimensions, Animated,
} from 'react-native';
import { PanGestureHandler, State } from 'react-native-gesture-handler';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { useSpots } from '../../context/SpotsContext';
import { apiFetch } from '../../utils/api';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const { width: W } = Dimensions.get('window');
const GRID_GAP = 2;
const THUMB_SIZE = (W - GRID_GAP * 2) / 3;
const FEATURED_H = Math.round(W * 9 / 16);

const BG = '#000000';
const CARD = '#111111';
const CARD2 = '#1A1A1A';
const BORDER = 'rgba(255,255,255,0.08)';
const BORDER2 = 'rgba(255,255,255,0.15)';
const PRIMARY = '#FF5C00';
const PRIMARY_DIM = 'rgba(255,92,0,0.15)';
const TEXT = '#FFFFFF';
const TEXT2 = '#9CA3AF';
const MUTED = '#6B7280';

const CATEGORY_BG = { food: '#F59E0B', art: '#EC4899', vibe: '#A855F7', nature: '#22C55E', event: '#10B981' };
const CATEGORY_EMOJI = { food: '🍔', art: '🎨', event: '🎉', vibe: '✨', nature: '🌿' };
const EMOJI_OPTIONS = ['🔥', '✨', '🎯', '🌊', '🌙', '💫', '⚡', '🦁', '🐺', '🦊', '🎨', '🎭', '👑', '💎', '🌈'];

const STREAK_MILESTONES = [
  { days: 3, emoji: '🔥', label: '3d' },
  { days: 7, emoji: '⚡', label: '7d' },
  { days: 14, emoji: '💥', label: '14d' },
  { days: 30, emoji: '👑', label: '30d' },
  { days: 100, emoji: '🌟', label: '100d' },
];
const EXPLORER_MILESTONES = [
  { score: 0, label: '🌱 Newbie' },
  { score: 100, label: '🧭 Explorer' },
  { score: 250, label: '🗺️ Pathfinder' },
  { score: 500, label: '🏕️ Trailblazer' },
  { score: 1000, label: '🌍 Legend' },
  { score: 2500, label: '⭐ Icon' },
];

function getExplorerRank(score) {
  let idx = 0;
  for (let i = 0; i < EXPLORER_MILESTONES.length - 1; i++) {
    if (score >= EXPLORER_MILESTONES[i].score) idx = i;
  }
  const current = EXPLORER_MILESTONES[idx];
  if (idx === EXPLORER_MILESTONES.length - 1) return { current, next: null, progress: 1 };
  const next = EXPLORER_MILESTONES[idx + 1];
  return { current, next, progress: (score - current.score) / (next.score - current.score) };
}

const ACHIEVEMENTS = (userSpots) => [
  { id: 1, title: 'First Flare', emoji: '🔥', unlocked: userSpots.length > 0 },
  { id: 2, title: 'Explorer', emoji: '🧭', unlocked: userSpots.length >= 5 },
  { id: 3, title: 'Social Butterfly', emoji: '🦋', unlocked: false },
  { id: 4, title: 'Foodie', emoji: '🍔', unlocked: userSpots.filter(s => s.category === 'food').length >= 3 },
  { id: 5, title: 'Artist', emoji: '🎨', unlocked: userSpots.filter(s => s.category === 'art').length >= 3 },
  { id: 6, title: 'Night Owl', emoji: '🦉', unlocked: false },
];

export default function ProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, logout, updateUser } = useAuth();
  const { spots, refreshSpots } = useSpots();

  const [editMode, setEditMode] = useState(false);
  const [displayName, setDisplayName] = useState(user?.display_name ?? '');
  const [bio, setBio] = useState(user?.bio ?? '');
  const [selectedEmoji, setSelectedEmoji] = useState(user?.avatar_emoji ?? '🔥');
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState('posts');
  const [friendCount, setFriendCount] = useState(0);
  const [avatarUri, setAvatarUri] = useState(null);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [userStats, setUserStats] = useState({ streak_count: 0, explorer_score: 0 });
  const [isPrivate, setIsPrivate] = useState(user?.is_private === 1);
  const explorerProgressAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (user?.id) {
      AsyncStorage.getItem('avatarUri_' + user.id)
        .then(uri => { if (uri) setAvatarUri(uri); })
        .catch(() => {});
    }
  }, [user?.id]);

  const handleSwipeBack = useCallback(({ nativeEvent }) => {
    if (editMode) return;
    if (
      nativeEvent.state === State.END &&
      nativeEvent.translationX < -60 &&
      Math.abs(nativeEvent.translationY) < 120 &&
      nativeEvent.velocityX < -80
    ) {
      router.replace('/');
    }
  }, [editMode, router]);

  async function pickImage() {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Please allow photo access in Settings.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!result.canceled && result.assets?.[0]?.uri) setAvatarUri(result.assets[0].uri);
  }

  const userSpots = spots.filter(s => s.user_id === user?.id);
  const totalLikes = userSpots.reduce((sum, s) => sum + (s.like_count ?? 0), 0);
  const sortedSpots = [...userSpots].sort(
    (a, b) => ((b.like_count ?? 0) + (b.comment_count ?? 0)) - ((a.like_count ?? 0) + (a.comment_count ?? 0))
  );
  const featuredSpot = sortedSpots[0] ?? null;
  const gridSpots = sortedSpots.slice(1);

  useEffect(() => {
    if (user?.id) {
      apiFetch('/friends?userId=' + user.id)
        .then(d => setFriendCount((d.friends ?? d)?.length ?? 0))
        .catch(() => {});
      apiFetch('/users/' + user.id)
        .then(d => {
          const u = d.user ?? d;
          setUserStats({ streak_count: u.streak_count ?? 0, explorer_score: u.explorer_score ?? 0 });
        })
        .catch(() => {});
    }
  }, [user?.id]);

  useEffect(() => {
    const { progress } = getExplorerRank(userStats.explorer_score);
    Animated.timing(explorerProgressAnim, {
      toValue: progress,
      duration: 800,
      useNativeDriver: false,
    }).start();
  }, [userStats.explorer_score]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refreshSpots();
    setRefreshing(false);
  }, [refreshSpots]);

  async function handleTogglePrivacy() {
    const newVal = !isPrivate;
    setIsPrivate(newVal);
    try {
      await apiFetch('/users/' + user.id, {
        method: 'PUT',
        body: JSON.stringify({ is_private: newVal ? 1 : 0 }),
      });
    } catch {
      setIsPrivate(!newVal);
    }
  }

  async function handleSaveProfile() {
    try {
      const data = await apiFetch('/users/' + user.id, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ display_name: displayName, bio, avatar_emoji: selectedEmoji }),
      });
      updateUser(data.user ?? { display_name: displayName, bio, avatar_emoji: selectedEmoji });
      if (user?.id && avatarUri) await AsyncStorage.setItem('avatarUri_' + user.id, avatarUri);
      setEditMode(false);
    } catch {
      Alert.alert('Error', 'Failed to save profile.');
    }
  }

  const achievements = ACHIEVEMENTS(userSpots);

  function GridItem({ item, index }) {
    const bg = CATEGORY_BG[item.category] ?? '#333';
    const emoji = CATEGORY_EMOJI[item.category] ?? '📍';
    const col = index % 3;
    return (
      <TouchableOpacity
        onPress={() => router.push('/post/' + item.id)}
        activeOpacity={0.85}
        style={[styles.gridCell, col > 0 && { marginLeft: GRID_GAP }]}
      >
        {item.media_url
          ? <Image source={{ uri: item.media_url }} style={styles.gridImage} resizeMode="cover" />
          : (
            <View style={[styles.gridImage, { backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }]}>
              <Text style={{ fontSize: 28 }}>{emoji}</Text>
            </View>
          )
        }
      </TouchableOpacity>
    );
  }

  return (
    <PanGestureHandler
      onHandlerStateChange={handleSwipeBack}
      activeOffsetX={[-15, 999]}
      failOffsetY={[-80, 80]}
    >
      <View style={styles.container}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={PRIMARY} />}
        >
          {/* ── Header ── */}
          <View style={[styles.header, { paddingTop: insets.top + 56 }]}>
            <TouchableOpacity
              style={[styles.settingsBtn, { top: insets.top + 16 }]}
              onPress={() => setSettingsVisible(true)}
            >
              <Ionicons name="settings-outline" size={22} color={TEXT2} />
            </TouchableOpacity>

            <TouchableOpacity style={styles.avatarWrapper} onPress={() => setEditMode(true)} activeOpacity={0.85}>
              {avatarUri
                ? <Image source={{ uri: avatarUri }} style={styles.avatarImage} />
                : <Text style={styles.avatarEmoji}>{user?.avatar_emoji ?? '🔥'}</Text>
              }
              <View style={styles.cameraEditBadge}>
                <Ionicons name="camera" size={12} color="#fff" />
              </View>
            </TouchableOpacity>

            <Text style={styles.displayName}>{user?.display_name ?? user?.username ?? 'User'}</Text>
            <Text style={styles.username}>@{user?.username ?? ''}</Text>
            {user?.bio ? <Text style={styles.bio} numberOfLines={2}>{user.bio}</Text> : null}
            {user?.friend_code ? (
              <View style={styles.friendCodeBadge}>
                <Text style={styles.friendCodeText}>🔗 {user.friend_code}</Text>
              </View>
            ) : null}

            <View style={styles.statsRow}>
              <View style={styles.statItem}>
                <Text style={styles.statNumber}>{userSpots.length}</Text>
                <Text style={styles.statLabel}>Posts</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statItem}>
                <Text style={styles.statNumber}>{friendCount}</Text>
                <Text style={styles.statLabel}>Friends</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statItem}>
                <Text style={styles.statNumber}>{totalLikes}</Text>
                <Text style={styles.statLabel}>Likes</Text>
              </View>
            </View>

            <View style={styles.actionRow}>
              <TouchableOpacity style={styles.editBtn} onPress={() => setEditMode(true)}>
                <Text style={styles.editBtnText}>Edit Profile</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.friendsBtn} onPress={() => router.push('/friends')}>
                <Ionicons name="people" size={16} color={TEXT} />
                <Text style={styles.friendsBtnText}>Friends</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* ── Tabs ── */}
          <View style={styles.tabBar}>
            {[['posts', 'Posts'], ['streak', 'Streak'], ['achievements', 'Badges']].map(([key, label]) => (
              <TouchableOpacity key={key} style={styles.tabItem} onPress={() => setActiveTab(key)} activeOpacity={0.8}>
                <Text style={[styles.tabLabel, activeTab === key && styles.tabLabelActive]}>{label}</Text>
                {activeTab === key && <View style={styles.tabUnderline} />}
              </TouchableOpacity>
            ))}
          </View>

          {/* ── Posts tab ── */}
          {activeTab === 'posts' && (
            <View>
              {userSpots.length === 0 ? (
                <View style={styles.emptyState}>
                  <Text style={styles.emptyText}>{'No flares yet 🔥\nPost your first moment!'}</Text>
                </View>
              ) : (
                <>
                  {featuredSpot && (
                    <TouchableOpacity
                      onPress={() => router.push('/post/' + featuredSpot.id)}
                      style={styles.featuredWrapper}
                      activeOpacity={0.9}
                    >
                      {featuredSpot.media_url
                        ? <Image source={{ uri: featuredSpot.media_url }} style={styles.featuredImage} resizeMode="cover" />
                        : (
                          <View style={[styles.featuredImage, {
                            backgroundColor: CATEGORY_BG[featuredSpot.category] ?? '#333',
                            alignItems: 'center', justifyContent: 'center',
                          }]}>
                            <Text style={{ fontSize: 56 }}>{CATEGORY_EMOJI[featuredSpot.category] ?? '📍'}</Text>
                          </View>
                        )
                      }
                      <LinearGradient
                        colors={['transparent', 'rgba(0,0,0,0.85)']}
                        style={styles.featuredGradient}
                      />
                      <View style={styles.featuredBadge}>
                        <Text style={styles.featuredBadgeText}>🏆 Top Post</Text>
                      </View>
                      <View style={styles.featuredStats}>
                        <Text style={styles.featuredStatText}>🔥 {featuredSpot.like_count ?? 0}</Text>
                        <Text style={styles.featuredStatText}>💬 {featuredSpot.comment_count ?? 0}</Text>
                      </View>
                      <View style={styles.featuredTitleWrapper}>
                        <Text style={styles.featuredTitle} numberOfLines={2}>{featuredSpot.title}</Text>
                      </View>
                    </TouchableOpacity>
                  )}
                  {gridSpots.length > 0 && (
                    <View style={styles.gridContainer}>
                      {gridSpots.map((item, index) => (
                        <GridItem key={item.id} item={item} index={index} />
                      ))}
                    </View>
                  )}
                </>
              )}
            </View>
          )}

          {/* ── Streak tab ── */}
          {activeTab === 'streak' && (
            <View style={styles.streakContainer}>
              <View style={styles.streakCard}>
                <Text style={styles.streakFlame}>🔥</Text>
                <Text style={styles.streakBigCount}>{userStats.streak_count}</Text>
                <Text style={styles.streakDayLabel}>day streak</Text>
                <Text style={styles.streakSubText}>
                  {userStats.streak_count > 0 ? 'Post every day to keep your streak!' : 'Start your streak today!'}
                </Text>
              </View>

              {(() => {
                const rank = getExplorerRank(userStats.explorer_score);
                return (
                  <View style={styles.explorerCard}>
                    <Text style={styles.explorerTitle}>Explorer Score</Text>
                    <Text style={styles.explorerRankLabel}>{rank.current.label}</Text>
                    <Text style={styles.explorerScoreText}>{userStats.explorer_score} pts</Text>
                    <View style={styles.explorerBarBg}>
                      <Animated.View style={[styles.explorerBarFill, {
                        width: explorerProgressAnim.interpolate({
                          inputRange: [0, 1], outputRange: ['0%', '100%'],
                        }),
                      }]} />
                    </View>
                    {rank.next && (
                      <Text style={styles.explorerNextLabel}>
                        Next: {rank.next.label} at {rank.next.score} pts
                      </Text>
                    )}
                  </View>
                );
              })()}

              <Text style={styles.milestonesTitle}>Streak Milestones</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.milestonesRow}
                style={{ marginHorizontal: 16, marginBottom: 16 }}
              >
                {STREAK_MILESTONES.map(m => {
                  const unlocked = userStats.streak_count >= m.days;
                  return (
                    <View key={m.days} style={styles.milestoneItem}>
                      <View style={[styles.milestoneBadge, unlocked ? styles.milestoneBadgeUnlocked : styles.milestoneBadgeLocked]}>
                        <Text style={[styles.milestoneEmoji, !unlocked && { opacity: 0.4 }]}>{m.emoji}</Text>
                        {!unlocked && (
                          <View style={styles.milestoneLock}>
                            <Ionicons name="lock-closed" size={10} color={TEXT2} />
                          </View>
                        )}
                      </View>
                      <Text style={styles.milestoneLabel}>{m.label}</Text>
                    </View>
                  );
                })}
              </ScrollView>
            </View>
          )}

          {/* ── Achievements tab ── */}
          {activeTab === 'achievements' && (
            <View style={styles.achievementsGrid}>
              {achievements.map(a => (
                <View
                  key={a.id}
                  style={[styles.achievementCard, a.unlocked ? styles.achievementUnlocked : styles.achievementLocked]}
                >
                  <Text style={[styles.achievementEmoji, !a.unlocked && { opacity: 0.35 }]}>{a.emoji}</Text>
                  {!a.unlocked && (
                    <View style={styles.lockOverlay}>
                      <Ionicons name="lock-closed" size={13} color={MUTED} />
                    </View>
                  )}
                  <Text style={[styles.achievementTitle, !a.unlocked && { opacity: 0.35 }]} numberOfLines={2}>
                    {a.title}
                  </Text>
                </View>
              ))}
            </View>
          )}

          <View style={{ height: 40 }} />
        </ScrollView>

        {/* ── Edit Modal ── */}
        <Modal visible={editMode} animationType="slide" onRequestClose={() => setEditMode(false)}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => setEditMode(false)}>
                <Text style={styles.modalCancel}>Cancel</Text>
              </TouchableOpacity>
              <Text style={styles.modalTitle}>Edit Profile</Text>
              <TouchableOpacity onPress={handleSaveProfile}>
                <Text style={styles.modalSave}>Save</Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
              <Text style={styles.inputLabel}>Profile Photo</Text>
              <TouchableOpacity style={styles.photoPickerBtn} onPress={pickImage} activeOpacity={0.8}>
                <View style={styles.photoPickerPreview}>
                  {avatarUri
                    ? <Image source={{ uri: avatarUri }} style={{ width: 80, height: 80, borderRadius: 40 }} />
                    : <Text style={{ fontSize: 40 }}>{selectedEmoji}</Text>
                  }
                </View>
                <View style={styles.photoPickerLabel}>
                  <Ionicons name="camera-outline" size={20} color={PRIMARY} />
                  <Text style={styles.photoPickerText}>{avatarUri ? 'Change Photo' : 'Add Photo'}</Text>
                </View>
              </TouchableOpacity>

              <Text style={styles.inputLabel}>Avatar Emoji</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.emojiPicker}>
                {EMOJI_OPTIONS.map(emoji => (
                  <TouchableOpacity
                    key={emoji}
                    style={[styles.emojiOption, selectedEmoji === emoji && styles.emojiOptionSelected]}
                    onPress={() => setSelectedEmoji(emoji)}
                  >
                    <Text style={styles.emojiOptionText}>{emoji}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <Text style={styles.inputLabel}>Display Name</Text>
              <TextInput
                style={styles.input}
                value={displayName}
                onChangeText={setDisplayName}
                placeholder="Your name"
                placeholderTextColor={MUTED}
                maxLength={50}
              />

              <Text style={styles.inputLabel}>Bio</Text>
              <TextInput
                style={[styles.input, styles.inputMultiline]}
                value={bio}
                onChangeText={setBio}
                placeholder="Tell people about yourself..."
                placeholderTextColor={MUTED}
                multiline
                numberOfLines={4}
                maxLength={160}
              />
            </ScrollView>
          </View>
        </Modal>

        {/* ── Settings Modal ── */}
        <Modal
          visible={settingsVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setSettingsVisible(false)}
        >
          <TouchableOpacity
            style={styles.settingsOverlay}
            activeOpacity={1}
            onPress={() => setSettingsVisible(false)}
          >
            <TouchableOpacity activeOpacity={1} style={styles.settingsSheet}>
              <View style={styles.settingsHandle} />
              <View style={styles.settingsUserRow}>
                {avatarUri
                  ? <Image source={{ uri: avatarUri }} style={styles.settingsAvatar} />
                  : (
                    <View style={styles.settingsAvatarEmoji}>
                      <Text style={{ fontSize: 26 }}>{user?.avatar_emoji ?? '🔥'}</Text>
                    </View>
                  )
                }
                <View>
                  <Text style={styles.settingsUserName}>{user?.display_name ?? user?.username}</Text>
                  <Text style={styles.settingsUserSub}>@{user?.username}</Text>
                </View>
              </View>
              <View style={styles.settingsDivider} />
              <TouchableOpacity
                style={styles.settingsItem}
                onPress={() => { setSettingsVisible(false); setEditMode(true); }}
              >
                <Ionicons name="person-outline" size={20} color={TEXT} />
                <Text style={styles.settingsItemText}>Edit Profile</Text>
                <Ionicons name="chevron-forward" size={16} color={MUTED} style={{ marginLeft: 'auto' }} />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.settingsItem}
                onPress={() => { setSettingsVisible(false); router.push('/friends'); }}
              >
                <Ionicons name="people-outline" size={20} color={TEXT} />
                <Text style={styles.settingsItemText}>Friends</Text>
                <Ionicons name="chevron-forward" size={16} color={MUTED} style={{ marginLeft: 'auto' }} />
              </TouchableOpacity>
              <TouchableOpacity style={styles.settingsItem} onPress={handleTogglePrivacy}>
                <Ionicons name={isPrivate ? 'eye-off-outline' : 'eye-outline'} size={20} color={TEXT} />
                <Text style={styles.settingsItemText}>{isPrivate ? 'Private Profile' : 'Public Profile'}</Text>
                <View style={[styles.privacyToggle, !isPrivate && styles.privacyToggleOn]}>
                  <View style={[styles.privacyToggleThumb, !isPrivate && styles.privacyToggleThumbOn]} />
                </View>
              </TouchableOpacity>
              <View style={styles.settingsDivider} />
              <TouchableOpacity
                style={styles.settingsItem}
                onPress={async () => {
                  setSettingsVisible(false);
                  await logout();
                  router.replace('/auth');
                }}
              >
                <Ionicons name="log-out-outline" size={20} color="#EF4444" />
                <Text style={[styles.settingsItemText, { color: '#EF4444' }]}>Log Out</Text>
              </TouchableOpacity>
            </TouchableOpacity>
          </TouchableOpacity>
        </Modal>
      </View>
    </PanGestureHandler>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: BG },
  header: { alignItems: 'center', paddingHorizontal: 16, paddingBottom: 8 },
  settingsBtn: { position: 'absolute', right: 16, padding: 4, zIndex: 10 },
  avatarWrapper: {
    width: 96, height: 96, borderRadius: 48,
    backgroundColor: PRIMARY_DIM,
    borderWidth: 2.5, borderColor: PRIMARY,
    alignItems: 'center', justifyContent: 'center', marginBottom: 12,
    shadowColor: PRIMARY, shadowOpacity: 0.35, shadowRadius: 14, shadowOffset: { width: 0, height: 0 },
  },
  avatarImage: { width: 96, height: 96, borderRadius: 48 },
  avatarEmoji: { fontSize: 46 },
  cameraEditBadge: {
    position: 'absolute', bottom: 2, right: 2,
    width: 26, height: 26, borderRadius: 13,
    backgroundColor: PRIMARY, alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: BG,
  },
  displayName: { color: TEXT, fontSize: 22, fontWeight: '800', letterSpacing: -0.3, marginBottom: 2 },
  username: { color: TEXT2, fontSize: 14, marginBottom: 8 },
  bio: { color: TEXT2, fontSize: 13, textAlign: 'center', lineHeight: 19, marginBottom: 10, paddingHorizontal: 24 },
  friendCodeBadge: {
    backgroundColor: PRIMARY_DIM, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 5,
    marginBottom: 16, borderWidth: 1, borderColor: 'rgba(255,92,0,0.3)',
  },
  friendCodeText: { color: PRIMARY, fontSize: 12, fontWeight: '600' },
  statsRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  statItem: { alignItems: 'center', paddingHorizontal: 24 },
  statNumber: { color: TEXT, fontSize: 22, fontWeight: '800' },
  statLabel: { color: MUTED, fontSize: 11, fontWeight: '500', textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 2 },
  statDivider: { width: 1, height: 32, backgroundColor: BORDER2 },
  actionRow: { flexDirection: 'row', gap: 10, marginBottom: 4 },
  editBtn: { backgroundColor: PRIMARY, borderRadius: 12, paddingHorizontal: 24, paddingVertical: 11, minWidth: 130, alignItems: 'center' },
  editBtnText: { color: TEXT, fontSize: 14, fontWeight: '700' },
  friendsBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: CARD, borderRadius: 12, paddingHorizontal: 20, paddingVertical: 11, borderWidth: 1, borderColor: BORDER2 },
  friendsBtnText: { color: TEXT, fontSize: 14, fontWeight: '600' },
  tabBar: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: BORDER, marginTop: 8 },
  tabItem: { flex: 1, alignItems: 'center', paddingBottom: 12 },
  tabLabel: { color: MUTED, fontSize: 14, fontWeight: '600', paddingTop: 10 },
  tabLabelActive: { color: TEXT, fontWeight: '700' },
  tabUnderline: { height: 2, width: '50%', backgroundColor: PRIMARY, borderRadius: 2 },
  emptyState: { alignItems: 'center', paddingVertical: 60 },
  emptyText: { color: TEXT2, fontSize: 15, textAlign: 'center', lineHeight: 24 },
  featuredWrapper: { marginHorizontal: 16, marginTop: 14, marginBottom: 2, borderRadius: 16, overflow: 'hidden' },
  featuredImage: { width: '100%', height: FEATURED_H },
  featuredGradient: { position: 'absolute', bottom: 0, left: 0, right: 0, height: FEATURED_H * 0.5 },
  featuredBadge: {
    position: 'absolute', top: 12, left: 12,
    backgroundColor: 'rgba(0,0,0,0.7)', borderRadius: 20,
    paddingHorizontal: 10, paddingVertical: 5,
    borderWidth: 1, borderColor: 'rgba(255,215,0,0.4)',
  },
  featuredBadgeText: { color: '#FFD700', fontSize: 12, fontWeight: '700' },
  featuredStats: { position: 'absolute', bottom: 50, right: 12, flexDirection: 'row', gap: 10 },
  featuredStatText: { color: TEXT, fontSize: 13, fontWeight: '700' },
  featuredTitleWrapper: { paddingHorizontal: 4, paddingTop: 8, paddingBottom: 10 },
  featuredTitle: { color: TEXT, fontSize: 15, fontWeight: '700', lineHeight: 20 },
  gridContainer: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 2, paddingHorizontal: 16 },
  gridCell: { width: THUMB_SIZE, height: THUMB_SIZE, marginBottom: GRID_GAP, overflow: 'hidden' },
  gridImage: { width: '100%', height: '100%' },
  streakContainer: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8 },
  streakCard: {
    backgroundColor: CARD, borderRadius: 16, borderWidth: 2, borderColor: PRIMARY,
    alignItems: 'center', paddingVertical: 28, paddingHorizontal: 20, marginBottom: 14,
  },
  streakFlame: { fontSize: 64, marginBottom: 4 },
  streakBigCount: { color: TEXT, fontSize: 56, fontWeight: '800', lineHeight: 64 },
  streakDayLabel: { color: PRIMARY, fontSize: 16, fontWeight: '700', marginTop: 2, marginBottom: 6 },
  streakSubText: { color: TEXT2, fontSize: 13, textAlign: 'center' },
  explorerCard: { backgroundColor: CARD, borderRadius: 16, padding: 18, marginBottom: 18 },
  explorerTitle: { color: MUTED, fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 },
  explorerRankLabel: { color: TEXT, fontSize: 20, fontWeight: '800', marginBottom: 2 },
  explorerScoreText: { color: '#A855F7', fontSize: 15, fontWeight: '700', marginBottom: 12 },
  explorerBarBg: { height: 8, backgroundColor: CARD2, borderRadius: 4, overflow: 'hidden', marginBottom: 8 },
  explorerBarFill: { height: 8, backgroundColor: '#A855F7', borderRadius: 4 },
  explorerNextLabel: { color: MUTED, fontSize: 12, textAlign: 'right' },
  milestonesTitle: { color: MUTED, fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5, marginHorizontal: 16, marginBottom: 10 },
  milestonesRow: { gap: 14, paddingHorizontal: 4, paddingBottom: 4 },
  milestoneItem: { alignItems: 'center', gap: 6 },
  milestoneBadge: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: CARD2, borderWidth: 2 },
  milestoneBadgeUnlocked: { borderColor: PRIMARY },
  milestoneBadgeLocked: { borderColor: BORDER },
  milestoneEmoji: { fontSize: 22 },
  milestoneLock: { position: 'absolute', bottom: 2, right: 2 },
  milestoneLabel: { color: TEXT2, fontSize: 11, fontWeight: '700' },
  achievementsGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 16, paddingTop: 16, gap: 10 },
  achievementCard: { width: 88, height: 88, backgroundColor: CARD, borderRadius: 16, alignItems: 'center', justifyContent: 'center', padding: 8, borderWidth: 1, borderColor: BORDER },
  achievementUnlocked: { borderColor: 'rgba(255,92,0,0.4)', backgroundColor: PRIMARY_DIM },
  achievementLocked: { opacity: 0.35 },
  achievementEmoji: { fontSize: 30, marginBottom: 4 },
  lockOverlay: { position: 'absolute', bottom: 6, right: 6 },
  achievementTitle: { color: TEXT, fontSize: 10, fontWeight: '700', textAlign: 'center' },
  modalContainer: { flex: 1, backgroundColor: '#0D0D0D' },
  modalHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingTop: 60, paddingHorizontal: 16, paddingBottom: 16,
    borderBottomWidth: 1, borderBottomColor: BORDER,
  },
  modalTitle: { color: TEXT, fontSize: 16, fontWeight: '700' },
  modalCancel: { color: TEXT2, fontSize: 16 },
  modalSave: { color: PRIMARY, fontSize: 16, fontWeight: '700' },
  modalBody: { flex: 1, paddingHorizontal: 16, paddingTop: 20 },
  inputLabel: { color: TEXT2, fontSize: 12, fontWeight: '600', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 },
  emojiPicker: { marginBottom: 24 },
  emojiOption: { width: 50, height: 50, borderRadius: 25, backgroundColor: CARD, alignItems: 'center', justifyContent: 'center', marginRight: 8, borderWidth: 1, borderColor: BORDER },
  emojiOptionSelected: { backgroundColor: PRIMARY_DIM, borderWidth: 2, borderColor: PRIMARY },
  emojiOptionText: { fontSize: 24 },
  input: { backgroundColor: CARD, color: TEXT, borderRadius: 12, padding: 14, fontSize: 15, marginBottom: 20, borderWidth: 1, borderColor: BORDER2 },
  inputMultiline: { height: 100, textAlignVertical: 'top' },
  photoPickerBtn: { flexDirection: 'row', alignItems: 'center', gap: 16, backgroundColor: CARD, borderRadius: 14, padding: 16, marginBottom: 24, borderWidth: 1, borderColor: BORDER },
  photoPickerPreview: { width: 80, height: 80, borderRadius: 40, backgroundColor: CARD2, alignItems: 'center', justifyContent: 'center' },
  photoPickerLabel: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  photoPickerText: { color: PRIMARY, fontSize: 15, fontWeight: '600' },
  settingsOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  settingsSheet: { backgroundColor: '#0F0F0F', borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingBottom: 40 },
  settingsHandle: { width: 36, height: 4, backgroundColor: BORDER2, borderRadius: 2, alignSelf: 'center', marginTop: 12, marginBottom: 8 },
  settingsUserRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 14 },
  settingsAvatar: { width: 48, height: 48, borderRadius: 24 },
  settingsAvatarEmoji: { width: 48, height: 48, borderRadius: 24, backgroundColor: CARD, alignItems: 'center', justifyContent: 'center' },
  settingsUserName: { color: TEXT, fontSize: 16, fontWeight: '700' },
  settingsUserSub: { color: TEXT2, fontSize: 13 },
  settingsDivider: { height: 1, backgroundColor: BORDER, marginHorizontal: 20, marginVertical: 4 },
  settingsItem: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 14 },
  settingsItemText: { color: TEXT, fontSize: 15, fontWeight: '500', flex: 1 },
  privacyToggle: { width: 44, height: 26, borderRadius: 13, backgroundColor: CARD2, justifyContent: 'center', paddingHorizontal: 3 },
  privacyToggleOn: { backgroundColor: PRIMARY },
  privacyToggleThumb: { width: 20, height: 20, borderRadius: 10, backgroundColor: TEXT, alignSelf: 'flex-start' },
  privacyToggleThumbOn: { alignSelf: 'flex-end' },
});
