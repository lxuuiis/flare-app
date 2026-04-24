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
const GRID_PADDING = 16;
const THUMB_SIZE = (W - GRID_PADDING * 2 - GRID_GAP * 2) / 3;
const FEATURED_H = 180;

// ─── Design tokens ────────────────────────────────────────────────────────────
const T = {
  bg:      '#06060B',
  card:    '#0C0C16',
  surface: '#0D0D1A',
  card2:   '#12121F',
  border:  'rgba(255,255,255,0.07)',
  borderP: 'rgba(124,58,237,0.35)',
  accent:  '#7C3AED',
  accentL: '#A855F7',
  text:    '#FFFFFF',
  text2:   '#A1A1B5',
  muted:   '#4B4B6A',
  gold:    '#FFD700',
  track:   '#1A1A2E',
};

// Keep for category colours (used in grid placeholders)
const CATEGORY_BG = { food: '#F59E0B', art: '#EC4899', vibe: '#A855F7', nature: '#22C55E', event: '#10B981' };
const CATEGORY_ICON = { food: 'fast-food-outline', art: 'color-palette-outline', event: 'calendar-outline', vibe: 'sparkles-outline', nature: 'leaf-outline' };

// ─── Avatar colour system ─────────────────────────────────────────────────────
const AVATAR_COLORS = ['#7C3AED','#EC4899','#10B981','#F59E0B','#3B82F6','#F97316','#6366F1','#14B8A6'];
function avatarColor(name = '') {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % AVATAR_COLORS.length;
  return AVATAR_COLORS[h];
}
function initials(name = '') {
  return name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase() || '?';
}

// ─── Streak milestones ────────────────────────────────────────────────────────
const STREAK_MILESTONES = [
  { days: 3,   label: '3d'   },
  { days: 7,   label: '7d'   },
  { days: 14,  label: '14d'  },
  { days: 30,  label: '30d'  },
  { days: 100, label: '100d' },
];

const EXPLORER_MILESTONES = [
  { score: 0,    label: 'Newbie'      },
  { score: 100,  label: 'Explorer'    },
  { score: 250,  label: 'Pathfinder'  },
  { score: 500,  label: 'Trailblazer' },
  { score: 1000, label: 'Legend'      },
  { score: 2500, label: 'Icon'        },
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
  { id: 1, icon: 'flame-outline',      title: 'First Flare',  subtitle: 'Post your first spot',  unlocked: userSpots.length > 0 },
  { id: 2, icon: 'compass-outline',    title: 'Explorer',      subtitle: 'Visit 5 spots',          unlocked: userSpots.length >= 5 },
  { id: 3, icon: 'people-outline',     title: 'Social',        subtitle: 'Add 10 friends',          unlocked: false },
  { id: 4, icon: 'restaurant-outline', title: 'Foodie',        subtitle: '3 food spots',            unlocked: userSpots.filter(s => s.category === 'food').length >= 3 },
  { id: 5, icon: 'brush-outline',      title: 'Artist',        subtitle: '3 art spots',             unlocked: userSpots.filter(s => s.category === 'art').length >= 3 },
  { id: 6, icon: 'moon-outline',       title: 'Night Owl',     subtitle: 'Post after midnight',     unlocked: false },
];

// ─── Circle Progress Ring (no SVG needed) ─────────────────────────────────────
// Two-segment border-rotation technique
function CircleRing({ value, max, size = 100, strokeWidth = 7, color = '#7C3AED' }) {
  const pct = Math.min(Math.max(value / max, 0), 1);
  const r = size / 2;
  const rot1 = `${Math.min(pct * 2, 1) * 180 - 180}deg`;
  const rot2 = pct > 0.5 ? `${(pct * 2 - 1) * 180 - 180}deg` : '-180deg';
  const ringBase = {
    position: 'absolute', width: size, height: size,
    borderRadius: r, borderWidth: strokeWidth,
  };
  return (
    <View style={{ width: size, height: size }}>
      {/* Track */}
      <View style={[ringBase, { borderColor: T.track, left: 0, top: 0 }]} />
      {/* Right segment (0 → 50%) */}
      <View style={{ position: 'absolute', right: 0, top: 0, width: r, height: size, overflow: 'hidden' }}>
        <View style={[ringBase, { right: 0, top: 0, borderColor: color, borderLeftColor: 'transparent', transform: [{ rotate: rot1 }] }]} />
      </View>
      {/* Left segment (50% → 100%) */}
      <View style={{ position: 'absolute', left: 0, top: 0, width: r, height: size, overflow: 'hidden' }}>
        <View style={[ringBase, { left: 0, top: 0, borderColor: pct > 0.5 ? color : 'transparent', borderRightColor: 'transparent', transform: [{ rotate: rot2 }] }]} />
      </View>
    </View>
  );
}

export default function ProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, logout, updateUser } = useAuth();
  const { spots, refreshSpots } = useSpots();

  const [editMode, setEditMode] = useState(false);
  const [displayName, setDisplayName] = useState(user?.display_name ?? '');
  const [bio, setBio] = useState(user?.bio ?? '');
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState('posts');
  const [friendCount, setFriendCount] = useState(0);
  const [avatarUri, setAvatarUri] = useState(null);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [userStats, setUserStats] = useState({ streak_count: 0, explorer_score: 0 });
  const [isPrivate, setIsPrivate] = useState(user?.is_private === 1);
  const explorerProgressAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(0)).current;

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
      nativeEvent.translationX > 60 &&
      Math.abs(nativeEvent.translationY) < 120 &&
      nativeEvent.velocityX > 80
    ) {
      Animated.timing(slideAnim, {
        toValue: 420,
        duration: 220,
        useNativeDriver: true,
      }).start(() => router.replace('/'));
    }
  }, [editMode, router, slideAnim]);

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
        body: JSON.stringify({ display_name: displayName, bio }),
      });
      updateUser(data.user ?? { display_name: displayName, bio });
      if (user?.id && avatarUri) await AsyncStorage.setItem('avatarUri_' + user.id, avatarUri);
      setEditMode(false);
    } catch {
      Alert.alert('Error', 'Failed to save profile.');
    }
  }

  const achievements = ACHIEVEMENTS(userSpots);
  const aColor = avatarColor(user?.display_name ?? user?.username ?? '');
  const rank = getExplorerRank(userStats.explorer_score);
  const streakDays = userStats.streak_count;
  const nextMilestone = STREAK_MILESTONES.find(m => m.days > streakDays);
  const streakMax = nextMilestone ? nextMilestone.days : 100;

  function GridItem({ item, index }) {
    const bg = CATEGORY_BG[item.category] ?? '#333';
    const iconName = CATEGORY_ICON[item.category] ?? 'location-outline';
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
              <Ionicons name={iconName} size={26} color="rgba(255,255,255,0.7)" />
            </View>
          )
        }
      </TouchableOpacity>
    );
  }

  return (
    <PanGestureHandler
      onHandlerStateChange={handleSwipeBack}
      activeOffsetX={[-999, 15]}
      failOffsetY={[-80, 80]}
    >
      <Animated.View style={[styles.container, { transform: [{ translateX: slideAnim }] }]}>

        {/* ── Full-screen top glow behind navbar ── */}
        <LinearGradient
          colors={[aColor + '28', 'transparent']}
          start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top + 280 }}
          pointerEvents="none"
        />

        {/* ── Sticky Top Nav ── */}
        <View style={[styles.topNav, { paddingTop: insets.top + 8 }]}>
          <TouchableOpacity style={styles.navBack} onPress={() => router.replace('/')}>
            <Ionicons name="chevron-back" size={22} color={T.text2} />
          </TouchableOpacity>
          <Text style={styles.navTitle}>Profile</Text>
          <TouchableOpacity style={styles.navEditBtn} onPress={() => setEditMode(true)}>
            <Ionicons name="create-outline" size={18} color={T.accent} />
          </TouchableOpacity>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={T.accent} />}
        >
          {/* ── Avatar & Identity ── */}
          <View style={styles.identitySection}>
            {/* Avatar */}
            <TouchableOpacity onPress={() => setEditMode(true)} activeOpacity={0.85} style={styles.avatarOuter}>
              <View style={[styles.avatarCircle, { backgroundColor: aColor }]}>
                {avatarUri
                  ? <Image source={{ uri: avatarUri }} style={styles.avatarImage} />
                  : <Text style={styles.avatarInitials}>{initials(user?.display_name ?? user?.username ?? '')}</Text>
                }
              </View>
              <View style={styles.editBadge}>
                <Ionicons name="create-outline" size={11} color="#fff" />
              </View>
            </TouchableOpacity>

            <Text style={styles.displayName}>{user?.display_name ?? user?.username ?? 'User'}</Text>
            <Text style={styles.usernameRow}>
              @{user?.username ?? ''}{user?.friend_code ? ` · ${user.friend_code}` : ''}
            </Text>
            {user?.bio ? <Text style={styles.bio} numberOfLines={3}>{user.bio}</Text> : null}
          </View>

          {/* ── Stats Band ── */}
          <View style={styles.statsBand}>
            <View style={styles.statCell}>
              <Text style={styles.statNumber}>{userSpots.length}</Text>
              <Text style={styles.statLabel}>POSTS</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statCell}>
              <Text style={styles.statNumber}>{friendCount}</Text>
              <Text style={styles.statLabel}>FRIENDS</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statCell}>
              <Text style={styles.statNumber}>{totalLikes}</Text>
              <Text style={styles.statLabel}>LIKES</Text>
            </View>
          </View>

          {/* ── Action Row ── */}
          <View style={styles.actionRow}>
            <TouchableOpacity style={styles.friendsBtn} onPress={() => router.push('/friends')}>
              <Ionicons name="people-outline" size={16} color={T.text2} />
              <Text style={styles.friendsBtnText}>Friends</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.settingsIconBtn} onPress={() => setSettingsVisible(true)}>
              <Ionicons name="settings-outline" size={18} color={T.text2} />
            </TouchableOpacity>
          </View>

          {/* ── Tab Bar ── */}
          <View style={styles.tabBar}>
            {[['posts', 'Posts'], ['streak', 'Streak'], ['achievements', 'Badges']].map(([key, label]) => (
              <TouchableOpacity key={key} style={styles.tabItem} onPress={() => setActiveTab(key)} activeOpacity={0.8}>
                <Text style={[styles.tabLabel, activeTab === key && styles.tabLabelActive]}>{label}</Text>
                {activeTab === key && <View style={styles.tabUnderline} />}
              </TouchableOpacity>
            ))}
          </View>

          {/* ── Posts Tab ── */}
          {activeTab === 'posts' && (
            <View>
              {userSpots.length === 0 ? (
                <View style={styles.emptyState}>
                  <Ionicons name="flame-outline" size={40} color={T.muted} />
                  <Text style={styles.emptyText}>No flares yet{'\n'}Post your first moment!</Text>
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
                            <Ionicons name={CATEGORY_ICON[featuredSpot.category] ?? 'location-outline'} size={52} color="rgba(255,255,255,0.6)" />
                          </View>
                        )
                      }
                      <LinearGradient
                        colors={['transparent', 'rgba(6,6,11,0.9)']}
                        style={styles.featuredGradient}
                      />
                      <View style={styles.featuredBadge}>
                        <Text style={styles.featuredBadgeText}>Top Post</Text>
                      </View>
                      <View style={styles.featuredTitleWrapper}>
                        <Text style={styles.featuredTitle} numberOfLines={2}>{featuredSpot.title}</Text>
                        <Text style={styles.featuredMeta}>{featuredSpot.like_count ?? 0} likes · {featuredSpot.comment_count ?? 0} comments</Text>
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

          {/* ── Streak Tab ── */}
          {activeTab === 'streak' && (
            <View style={styles.streakContainer}>

              {/* Streak Hero Card */}
              <View style={styles.streakHeroCard}>
                <View style={styles.streakRingWrap}>
                  <CircleRing value={streakDays} max={streakMax} size={100} strokeWidth={7} color={T.accent} />
                  <View style={styles.streakRingCenter}>
                    <Text style={styles.streakCountText}>{streakDays}</Text>
                    <Text style={styles.streakDaysLabel}>days</Text>
                  </View>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.streakHeroTitle}>Active Streak</Text>
                  <Text style={styles.streakHeroSub}>Post every day to keep your streak going</Text>
                  {nextMilestone && (
                    <View style={styles.streakGoalPill}>
                      <Text style={styles.streakGoalText}>Next goal: {nextMilestone.label}</Text>
                    </View>
                  )}
                </View>
              </View>

              {/* Explorer Score Card */}
              <View style={styles.explorerCard}>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
                  <Text style={styles.explorerSectionLabel}>EXPLORER SCORE</Text>
                  <Text style={[styles.explorerScoreNum, { marginLeft: 'auto' }]}>{userStats.explorer_score}</Text>
                </View>
                <Text style={styles.explorerRankName}>{rank.current.label}</Text>
                <View style={styles.explorerBarBg}>
                  <Animated.View style={[styles.explorerBarFill, {
                    width: explorerProgressAnim.interpolate({
                      inputRange: [0, 1], outputRange: ['0%', '100%'],
                    }),
                  }]} />
                </View>
                {rank.next && (
                  <Text style={styles.explorerNextLabel}>Next rank at {rank.next.score} pts</Text>
                )}
              </View>

              {/* Milestone Track */}
              <View style={styles.milestoneCard}>
                <Text style={styles.milestoneSectionLabel}>STREAK MILESTONES</Text>
                <View style={styles.milestoneTrackOuter}>
                  {/* Track line */}
                  <View style={styles.milestoneTrackBg} />
                  {/* Progress line */}
                  <View style={[styles.milestoneTrackFill, {
                    width: `${Math.min(streakDays / 100, 1) * 100}%`,
                  }]} />
                  {/* Dots */}
                  <View style={styles.milestoneDotsRow}>
                    {STREAK_MILESTONES.map(m => {
                      const done = streakDays >= m.days;
                      return (
                        <View key={m.days} style={styles.milestoneDotWrap}>
                          <View style={[styles.milestoneDot, done ? styles.milestoneDotDone : styles.milestoneDotPending]}>
                            {done
                              ? <Ionicons name="checkmark" size={14} color="#fff" />
                              : <Text style={styles.milestoneDotNum}>{m.days}</Text>
                            }
                          </View>
                          <Text style={[styles.milestoneDotLabel, done && { color: T.accent }]}>{m.label}</Text>
                        </View>
                      );
                    })}
                  </View>
                </View>
              </View>

            </View>
          )}

          {/* ── Achievements Tab ── */}
          {activeTab === 'achievements' && (
            <View style={styles.achievementsGrid}>
              {achievements.map(a => (
                <View
                  key={a.id}
                  style={[styles.achievementCard, a.unlocked ? styles.achievementUnlocked : styles.achievementLocked]}
                >
                  <View style={styles.achievementTopRow}>
                    <View style={[styles.achievementIconBox, a.unlocked ? styles.achievementIconBoxOn : styles.achievementIconBoxOff]}>
                      <Ionicons name={a.icon} size={22} color={a.unlocked ? T.accent : T.muted} />
                    </View>
                    {!a.unlocked && <Ionicons name="lock-closed-outline" size={14} color={T.muted} />}
                  </View>
                  <Text style={[styles.achievementTitle, !a.unlocked && { color: T.muted }]}>{a.title}</Text>
                  <Text style={styles.achievementSub}>{a.subtitle}</Text>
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
                <View style={[styles.photoPickerPreview, { backgroundColor: aColor }]}>
                  {avatarUri
                    ? <Image source={{ uri: avatarUri }} style={{ width: 80, height: 80, borderRadius: 40 }} />
                    : <Text style={styles.photoPickerInitials}>{initials(user?.display_name ?? user?.username ?? '')}</Text>
                  }
                </View>
                <View style={styles.photoPickerLabel}>
                  <Ionicons name="camera-outline" size={20} color={T.accent} />
                  <Text style={styles.photoPickerText}>{avatarUri ? 'Change Photo' : 'Add Photo'}</Text>
                </View>
              </TouchableOpacity>

              <Text style={styles.inputLabel}>Display Name</Text>
              <TextInput
                style={styles.input}
                value={displayName}
                onChangeText={setDisplayName}
                placeholder="Your name"
                placeholderTextColor={T.muted}
                maxLength={50}
              />

              <Text style={styles.inputLabel}>Bio</Text>
              <TextInput
                style={[styles.input, styles.inputMultiline]}
                value={bio}
                onChangeText={setBio}
                placeholder="Tell people about yourself..."
                placeholderTextColor={T.muted}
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
                <View style={[styles.settingsAvatarCircle, { backgroundColor: aColor }]}>
                  {avatarUri
                    ? <Image source={{ uri: avatarUri }} style={{ width: 48, height: 48, borderRadius: 24 }} />
                    : <Text style={styles.settingsAvatarInitials}>{initials(user?.display_name ?? user?.username ?? '')}</Text>
                  }
                </View>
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
                <Ionicons name="person-outline" size={20} color={T.text} />
                <Text style={styles.settingsItemText}>Edit Profile</Text>
                <Ionicons name="chevron-forward" size={16} color={T.muted} style={{ marginLeft: 'auto' }} />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.settingsItem}
                onPress={() => { setSettingsVisible(false); router.push('/friends'); }}
              >
                <Ionicons name="people-outline" size={20} color={T.text} />
                <Text style={styles.settingsItemText}>Friends</Text>
                <Ionicons name="chevron-forward" size={16} color={T.muted} style={{ marginLeft: 'auto' }} />
              </TouchableOpacity>
              <TouchableOpacity style={styles.settingsItem} onPress={handleTogglePrivacy}>
                <Ionicons name={isPrivate ? 'eye-off-outline' : 'eye-outline'} size={20} color={T.text} />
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

      </Animated.View>
    </PanGestureHandler>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: T.bg },

  // Top Nav
  topNav: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 20, paddingBottom: 12,
    backgroundColor: 'transparent',
    zIndex: 20,
  },
  navBack: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  navTitle: { flex: 1, color: T.text, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  navEditBtn: {
    width: 34, height: 34, borderRadius: 10,
    backgroundColor: 'rgba(124,58,237,0.18)',
    borderWidth: 1, borderColor: 'rgba(124,58,237,0.4)',
    alignItems: 'center', justifyContent: 'center',
  },

  // Identity section
  identitySection: { alignItems: 'center', paddingTop: 28, paddingBottom: 20, paddingHorizontal: 24 },
  headerGlow: { position: 'absolute', top: 0, left: 0, right: 0, height: 220 },
  avatarOuter: { marginBottom: 14, position: 'relative' },
  avatarCircle: {
    width: 88, height: 88, borderRadius: 44,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: T.accent, shadowOpacity: 0.3, shadowRadius: 14, shadowOffset: { width: 0, height: 0 },
  },
  avatarImage: { width: 88, height: 88, borderRadius: 44 },
  avatarInitials: { color: '#fff', fontWeight: '800', fontSize: 31, letterSpacing: -1 },
  editBadge: {
    position: 'absolute', bottom: 2, right: 2,
    width: 26, height: 26, borderRadius: 13,
    backgroundColor: T.accent, alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: T.bg,
  },
  displayName: { color: T.text, fontSize: 22, fontWeight: '900', letterSpacing: -0.5, marginBottom: 4 },
  usernameRow: { color: T.muted, fontSize: 13, marginBottom: 8 },
  bio: { color: T.text2, fontSize: 13, textAlign: 'center', lineHeight: 21, maxWidth: 240 },

  // Stats Band
  statsBand: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: T.card, borderRadius: 16,
    borderWidth: 1, borderColor: T.border,
    marginHorizontal: 16, marginBottom: 12,
    overflow: 'hidden',
  },
  statCell: { flex: 1, paddingVertical: 14, alignItems: 'center' },
  statNumber: { color: T.text, fontSize: 24, fontWeight: '900', letterSpacing: -1 },
  statLabel: { color: T.muted, fontSize: 10, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 2 },
  statDivider: { width: 1, height: 36, backgroundColor: T.border },

  // Action Row
  actionRow: { flexDirection: 'row', gap: 10, marginHorizontal: 16, marginBottom: 4 },
  friendsBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    backgroundColor: T.surface, borderRadius: 12, paddingVertical: 12,
    borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.12)',
  },
  friendsBtnText: { color: T.text, fontSize: 14, fontWeight: '600' },
  settingsIconBtn: {
    width: 44, height: 44, borderRadius: 12,
    backgroundColor: T.surface, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.12)',
  },

  // Tab Bar
  tabBar: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: T.border, marginTop: 8 },
  tabItem: { flex: 1, alignItems: 'center', paddingBottom: 13 },
  tabLabel: { color: T.muted, fontSize: 14, fontWeight: '500', paddingTop: 11 },
  tabLabelActive: { color: T.text, fontWeight: '700' },
  tabUnderline: { height: 2, width: '50%', backgroundColor: T.accent, borderRadius: 2 },

  // Empty state
  emptyState: { alignItems: 'center', paddingVertical: 60, gap: 12 },
  emptyText: { color: T.text2, fontSize: 15, textAlign: 'center', lineHeight: 24 },

  // Featured post
  featuredWrapper: { marginHorizontal: 16, marginTop: 14, marginBottom: 2, borderRadius: 16, overflow: 'hidden' },
  featuredImage: { width: '100%', height: FEATURED_H },
  featuredGradient: { position: 'absolute', bottom: 0, left: 0, right: 0, height: FEATURED_H * 0.55 },
  featuredBadge: {
    position: 'absolute', top: 12, left: 12,
    backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 20,
    paddingHorizontal: 10, paddingVertical: 5,
    borderWidth: 1, borderColor: 'rgba(255,215,0,0.4)',
  },
  featuredBadgeText: { color: T.gold, fontSize: 11, fontWeight: '700' },
  featuredTitleWrapper: { position: 'absolute', bottom: 0, left: 0, right: 0, padding: 14 },
  featuredTitle: { color: T.text, fontSize: 15, fontWeight: '800' },
  featuredMeta: { color: T.text2, fontSize: 12, marginTop: 3 },

  // Grid
  gridContainer: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 2, paddingHorizontal: 16 },
  gridCell: { width: THUMB_SIZE, height: THUMB_SIZE, marginBottom: GRID_GAP, overflow: 'hidden' },
  gridImage: { width: '100%', height: '100%' },

  // Streak tab
  streakContainer: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8, gap: 14 },
  streakHeroCard: {
    backgroundColor: T.card, borderRadius: 20,
    borderWidth: 1, borderColor: 'rgba(124,58,237,0.4)',
    padding: 20, flexDirection: 'row', alignItems: 'center', gap: 20,
  },
  streakRingWrap: { position: 'relative', width: 100, height: 100 },
  streakRingCenter: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    alignItems: 'center', justifyContent: 'center',
  },
  streakCountText: { color: T.text, fontSize: 28, fontWeight: '900', letterSpacing: -1 },
  streakDaysLabel: { color: T.muted, fontSize: 10, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  streakHeroTitle: { color: T.text, fontSize: 18, fontWeight: '800', marginBottom: 4 },
  streakHeroSub: { color: T.text2, fontSize: 13, lineHeight: 19, marginBottom: 10 },
  streakGoalPill: {
    alignSelf: 'flex-start', backgroundColor: 'rgba(124,58,237,0.2)',
    borderRadius: 20, paddingHorizontal: 12, paddingVertical: 4,
  },
  streakGoalText: { color: T.accent, fontSize: 12, fontWeight: '700' },

  // Explorer card
  explorerCard: {
    backgroundColor: T.card, borderRadius: 20,
    borderWidth: 1, borderColor: T.border,
    padding: 18,
  },
  explorerSectionLabel: { color: T.muted, fontSize: 11, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.8 },
  explorerScoreNum: { color: T.accentL, fontSize: 24, fontWeight: '900' },
  explorerRankName: { color: T.text, fontSize: 22, fontWeight: '900', marginBottom: 12 },
  explorerBarBg: { height: 6, backgroundColor: T.track, borderRadius: 3, overflow: 'hidden', marginBottom: 6 },
  explorerBarFill: {
    height: 6, borderRadius: 3,
    backgroundColor: T.accentL,
  },
  explorerNextLabel: { color: T.muted, fontSize: 11, textAlign: 'right' },

  // Milestone track
  milestoneCard: {
    backgroundColor: T.card, borderRadius: 20,
    borderWidth: 1, borderColor: T.border,
    padding: 18, paddingBottom: 24,
  },
  milestoneSectionLabel: { color: T.muted, fontSize: 11, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 20 },
  milestoneTrackOuter: { position: 'relative' },
  milestoneTrackBg: {
    position: 'absolute', top: 19, left: '5%', right: '5%', height: 2,
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
  milestoneTrackFill: {
    position: 'absolute', top: 19, left: '5%', height: 2,
    backgroundColor: T.accent,
  },
  milestoneDotsRow: { flexDirection: 'row', justifyContent: 'space-between' },
  milestoneDotWrap: { alignItems: 'center', gap: 6 },
  milestoneDot: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  milestoneDotDone: { backgroundColor: T.accent },
  milestoneDotPending: { backgroundColor: T.card2, borderWidth: 1, borderColor: T.border },
  milestoneDotNum: { color: T.text2, fontSize: 12, fontWeight: '700' },
  milestoneDotLabel: { color: T.muted, fontSize: 10, fontWeight: '600' },

  // Achievements
  achievementsGrid: { flexDirection: 'row', flexWrap: 'wrap', padding: 16, gap: 10 },
  achievementCard: {
    width: (W - 32 - 10) / 2,
    borderRadius: 18, padding: 16,
    borderWidth: 1,
  },
  achievementUnlocked: {
    backgroundColor: 'rgba(124,58,237,0.12)',
    borderColor: 'rgba(124,58,237,0.5)',
  },
  achievementLocked: {
    backgroundColor: '#0A0A12',
    borderColor: 'rgba(255,255,255,0.05)',
    opacity: 0.5,
  },
  achievementTopRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  achievementIconBox: {
    width: 44, height: 44, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center', marginRight: 'auto',
  },
  achievementIconBoxOn: { backgroundColor: 'rgba(124,58,237,0.25)' },
  achievementIconBoxOff: { backgroundColor: 'rgba(255,255,255,0.05)' },
  achievementTitle: { color: T.text, fontSize: 13, fontWeight: '700', marginBottom: 3 },
  achievementSub: { color: T.muted, fontSize: 11, lineHeight: 16 },

  // Edit modal
  modalContainer: { flex: 1, backgroundColor: T.surface },
  modalHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingTop: 60, paddingHorizontal: 16, paddingBottom: 16,
    borderBottomWidth: 1, borderBottomColor: T.border,
  },
  modalTitle: { color: T.text, fontSize: 16, fontWeight: '700' },
  modalCancel: { color: T.text2, fontSize: 16 },
  modalSave: { color: T.accent, fontSize: 16, fontWeight: '700' },
  modalBody: { flex: 1, paddingHorizontal: 16, paddingTop: 20 },
  inputLabel: { color: T.text2, fontSize: 12, fontWeight: '600', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 },
  input: { backgroundColor: T.card, color: T.text, borderRadius: 12, padding: 14, fontSize: 15, marginBottom: 20, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  inputMultiline: { height: 100, textAlignVertical: 'top' },
  photoPickerBtn: { flexDirection: 'row', alignItems: 'center', gap: 16, backgroundColor: T.card, borderRadius: 14, padding: 16, marginBottom: 24, borderWidth: 1, borderColor: T.border },
  photoPickerPreview: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center' },
  photoPickerInitials: { color: '#fff', fontWeight: '800', fontSize: 28 },
  photoPickerLabel: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  photoPickerText: { color: T.accent, fontSize: 15, fontWeight: '600' },

  // Settings modal
  settingsOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  settingsSheet: { backgroundColor: '#0F0F0F', borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingBottom: 40 },
  settingsHandle: { width: 36, height: 4, backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: 2, alignSelf: 'center', marginTop: 12, marginBottom: 8 },
  settingsUserRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 14 },
  settingsAvatarCircle: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  settingsAvatarInitials: { color: '#fff', fontWeight: '800', fontSize: 17 },
  settingsUserName: { color: T.text, fontSize: 16, fontWeight: '700' },
  settingsUserSub: { color: T.text2, fontSize: 13 },
  settingsDivider: { height: 1, backgroundColor: T.border, marginHorizontal: 20, marginVertical: 4 },
  settingsItem: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 14 },
  settingsItemText: { color: T.text, fontSize: 15, fontWeight: '500', flex: 1 },
  privacyToggle: { width: 44, height: 26, borderRadius: 13, backgroundColor: T.card2, justifyContent: 'center', paddingHorizontal: 3 },
  privacyToggleOn: { backgroundColor: T.accent },
  privacyToggleThumb: { width: 20, height: 20, borderRadius: 10, backgroundColor: T.text, alignSelf: 'flex-start' },
  privacyToggleThumbOn: { alignSelf: 'flex-end' },
});
