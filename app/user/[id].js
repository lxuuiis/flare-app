import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, ScrollView, StyleSheet, TouchableOpacity,
  Image, Animated, ActivityIndicator, Alert, Dimensions,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../utils/api';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';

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

const CATEGORY_BG = { food:'#F59E0B', art:'#EC4899', vibe:'#A855F7', nature:'#22C55E', event:'#10B981' };
const CATEGORY_EMOJI = { food:'🍔', art:'🎨', event:'🎉', vibe:'✨', nature:'🌿' };

const STREAK_MILESTONES = [
  { days:3, emoji:'🔥', label:'3d' }, { days:7, emoji:'⚡', label:'7d' },
  { days:14, emoji:'💥', label:'14d' }, { days:30, emoji:'👑', label:'30d' },
  { days:100, emoji:'🌟', label:'100d' },
];
const EXPLORER_MILESTONES = [
  { score:0, label:'🌱 Newbie' }, { score:100, label:'🧭 Explorer' },
  { score:250, label:'🗺️ Pathfinder' }, { score:500, label:'🏕️ Trailblazer' },
  { score:1000, label:'🌍 Legend' }, { score:2500, label:'⭐ Icon' },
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

export default function UserProfileScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user: currentUser } = useAuth();

  const [profileUser, setProfileUser] = useState(null);
  const [posts, setPosts] = useState([]);
  const [isFriend, setIsFriend] = useState(false);
  const [friendRequested, setFriendRequested] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('posts');
  const [avatarUri, setAvatarUri] = useState(null);
  const explorerProgressAnim = useRef(new Animated.Value(0)).current;

  const isOwnProfile = String(id) === String(currentUser?.id);

  useEffect(() => {
    if (!id) return;
    loadProfile();
  }, [id]);

  useEffect(() => {
    if (!profileUser?.id) return;
    AsyncStorage.getItem('avatarUri_' + profileUser.id).then(uri => {
      if (uri) setAvatarUri(uri);
    }).catch(() => {});
  }, [profileUser?.id]);

  useEffect(() => {
    if (!profileUser) return;
    const { progress } = getExplorerRank(profileUser.explorer_score ?? 0);
    Animated.timing(explorerProgressAnim, { toValue: progress, duration: 800, useNativeDriver: false }).start();
  }, [profileUser?.explorer_score]);

  async function loadProfile() {
    setLoading(true);
    try {
      const [userData, postsData, friendsData] = await Promise.all([
        apiFetch('/users/' + id),
        apiFetch('/users/' + id + '/posts?viewerId=' + (currentUser?.id ?? '')),
        currentUser?.id ? apiFetch('/friends?userId=' + currentUser.id) : Promise.resolve([]),
      ]);
      const u = userData.user ?? userData;
      setProfileUser(u);
      const postsList = Array.isArray(postsData) ? postsData : postsData.posts ?? postsData.spots ?? [];
      setPosts(postsList);
      const friendsList = Array.isArray(friendsData) ? friendsData : friendsData.friends ?? [];
      const found = friendsList.some(f =>
        String(f.id) === String(id) || String(f.user_id) === String(id) || String(f.friend_id) === String(id)
      );
      setIsFriend(found);
    } catch {
      Alert.alert('Error', 'Could not load profile.');
    } finally {
      setLoading(false);
    }
  }

  async function handleAddFriend() {
    try {
      await apiFetch('/friends', { method: 'POST', body: JSON.stringify({ addresseeId: Number(id) }) });
      setFriendRequested(true);
    } catch {
      Alert.alert('Error', 'Could not send friend request.');
    }
  }

  if (loading) {
    return <View style={styles.centered}><ActivityIndicator size="large" color={PRIMARY} /></View>;
  }
  if (!profileUser) {
    return <View style={styles.centered}><Text style={styles.errorText}>User not found.</Text></View>;
  }

  const isPrivateBlocked = profileUser.is_private === 1 && !isFriend && !isOwnProfile;
  const sortedPosts = [...posts].sort((a,b) => ((b.like_count??0)+(b.comment_count??0)) - ((a.like_count??0)+(a.comment_count??0)));
  const featuredPost = sortedPosts[0] ?? null;
  const gridPosts = sortedPosts.slice(1);
  const rank = getExplorerRank(profileUser.explorer_score ?? 0);

  function GridItem({ item, index }) {
    const bg = CATEGORY_BG[item.category] ?? '#333';
    const emoji = CATEGORY_EMOJI[item.category] ?? '📍';
    const col = index % 3;
    return (
      <TouchableOpacity onPress={() => router.push('/post/' + item.id)} activeOpacity={0.85}
        style={[styles.gridCell, col > 0 && { marginLeft: GRID_GAP }]}>
        {item.media_url
          ? <Image source={{ uri: item.media_url }} style={styles.gridImage} resizeMode="cover" />
          : <View style={[styles.gridImage, { backgroundColor: bg, alignItems:'center', justifyContent:'center' }]}>
              <Text style={{ fontSize: 28 }}>{emoji}</Text>
            </View>
        }
      </TouchableOpacity>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* ── Header ── */}
        <View style={[styles.header, { paddingTop: insets.top + 56 }]}>
          <TouchableOpacity style={[styles.backBtn, { top: insets.top + 16 }]} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={22} color={TEXT} />
          </TouchableOpacity>

          <View style={styles.avatarWrapper}>
            {avatarUri
              ? <Image source={{ uri: avatarUri }} style={styles.avatarImage} />
              : <Text style={styles.avatarEmoji}>{profileUser.avatar_emoji ?? '🔥'}</Text>
            }
          </View>

          <Text style={styles.displayName}>{profileUser.display_name ?? profileUser.username}</Text>
          <Text style={styles.username}>@{profileUser.username}</Text>
          {profileUser.bio ? <Text style={styles.bio} numberOfLines={2}>{profileUser.bio}</Text> : null}

          <View style={styles.statsRow}>
            <View style={styles.statItem}><Text style={styles.statNumber}>{posts.length}</Text><Text style={styles.statLabel}>Posts</Text></View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}><Text style={styles.statNumber}>{profileUser.friend_count ?? 0}</Text><Text style={styles.statLabel}>Friends</Text></View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}><Text style={styles.statNumber}>{profileUser.streak_count ?? 0}🔥</Text><Text style={styles.statLabel}>Streak</Text></View>
          </View>

          <View style={styles.actionRow}>
            {isOwnProfile ? (
              <TouchableOpacity style={styles.editBtn} onPress={() => router.replace('/(tabs)/profile')}>
                <Text style={styles.editBtnText}>Edit Profile</Text>
              </TouchableOpacity>
            ) : isFriend ? (
              <View style={styles.friendedBadge}>
                <Ionicons name="checkmark-circle" size={16} color={PRIMARY} />
                <Text style={styles.friendedText}>Friends</Text>
              </View>
            ) : friendRequested ? (
              <View style={styles.requestedBadge}>
                <Text style={styles.requestedText}>Request Sent</Text>
              </View>
            ) : (
              <TouchableOpacity style={styles.addFriendBtn} onPress={handleAddFriend}>
                <Ionicons name="person-add" size={16} color={TEXT} />
                <Text style={styles.addFriendBtnText}>Add Friend</Text>
              </TouchableOpacity>
            )}
            {!isOwnProfile && (
              <TouchableOpacity style={styles.messageBtn} onPress={() => router.push('/dm/' + id)}>
                <Ionicons name="chatbubble-outline" size={16} color={TEXT} />
                <Text style={styles.messageBtnText}>Message</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* ── Tabs ── */}
        <View style={styles.tabBar}>
          {[['posts','Posts'],['streak','Streak']].map(([key,label]) => (
            <TouchableOpacity key={key} style={styles.tabItem} onPress={() => setActiveTab(key)} activeOpacity={0.8}>
              <Text style={[styles.tabLabel, activeTab === key && styles.tabLabelActive]}>{label}</Text>
              {activeTab === key && <View style={styles.tabUnderline} />}
            </TouchableOpacity>
          ))}
        </View>

        {/* ── Posts tab ── */}
        {activeTab === 'posts' && (
          <View>
            {isPrivateBlocked ? (
              <View style={styles.privateBlock}>
                <Ionicons name="lock-closed" size={40} color={MUTED} />
                <Text style={styles.privateText}>This account is private</Text>
                <Text style={styles.privateSubText}>Send a friend request to see their posts</Text>
              </View>
            ) : posts.length === 0 ? (
              <View style={styles.emptyState}><Text style={styles.emptyText}>No posts yet</Text></View>
            ) : (
              <>
                {featuredPost && (
                  <TouchableOpacity onPress={() => router.push('/post/' + featuredPost.id)} style={styles.featuredWrapper} activeOpacity={0.9}>
                    {featuredPost.media_url
                      ? <Image source={{ uri: featuredPost.media_url }} style={styles.featuredImage} resizeMode="cover" />
                      : <View style={[styles.featuredImage, { backgroundColor: CATEGORY_BG[featuredPost.category]??'#333', alignItems:'center', justifyContent:'center' }]}>
                          <Text style={{ fontSize: 56 }}>{CATEGORY_EMOJI[featuredPost.category]??'📍'}</Text>
                        </View>
                    }
                    <LinearGradient colors={['transparent','rgba(0,0,0,0.85)']} style={styles.featuredGradient} />
                    <View style={styles.featuredBadge}><Text style={styles.featuredBadgeText}>🏆 Top Post</Text></View>
                    <View style={styles.featuredStats}>
                      <Text style={styles.featuredStatText}>🔥 {featuredPost.like_count??0}</Text>
                      <Text style={styles.featuredStatText}>💬 {featuredPost.comment_count??0}</Text>
                    </View>
                    <View style={styles.featuredTitleWrapper}>
                      <Text style={styles.featuredTitle} numberOfLines={2}>{featuredPost.title}</Text>
                    </View>
                  </TouchableOpacity>
                )}
                {gridPosts.length > 0 && (
                  <View style={styles.gridContainer}>
                    {gridPosts.map((item, index) => <GridItem key={item.id} item={item} index={index} />)}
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
              <Text style={styles.streakBigCount}>{profileUser.streak_count ?? 0}</Text>
              <Text style={styles.streakDayLabel}>day streak</Text>
            </View>
            <View style={styles.explorerCard}>
              <Text style={styles.explorerTitle}>Explorer Score</Text>
              <Text style={styles.explorerRankLabel}>{rank.current.label}</Text>
              <Text style={styles.explorerScoreText}>{profileUser.explorer_score ?? 0} pts</Text>
              <View style={styles.explorerBarBg}>
                <Animated.View style={[styles.explorerBarFill, {
                  width: explorerProgressAnim.interpolate({ inputRange:[0,1], outputRange:['0%','100%'] })
                }]} />
              </View>
              {rank.next && <Text style={styles.explorerNextLabel}>Next: {rank.next.label} at {rank.next.score} pts</Text>}
            </View>
            <Text style={styles.milestonesTitle}>Streak Milestones</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.milestonesRow}
              style={{ marginHorizontal: 16, marginBottom: 24 }}>
              {STREAK_MILESTONES.map(m => {
                const unlocked = (profileUser.streak_count ?? 0) >= m.days;
                return (
                  <View key={m.days} style={styles.milestoneItem}>
                    <View style={[styles.milestoneBadge, unlocked ? styles.milestoneBadgeUnlocked : styles.milestoneBadgeLocked]}>
                      <Text style={[styles.milestoneEmoji, !unlocked && { opacity:0.4 }]}>{m.emoji}</Text>
                      {!unlocked && <View style={styles.milestoneLock}><Ionicons name="lock-closed" size={10} color={TEXT2} /></View>}
                    </View>
                    <Text style={styles.milestoneLabel}>{m.label}</Text>
                  </View>
                );
              })}
            </ScrollView>
          </View>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex:1, backgroundColor:BG },
  centered: { flex:1, backgroundColor:BG, alignItems:'center', justifyContent:'center' },
  errorText: { color:TEXT2, fontSize:16 },
  header: { alignItems:'center', paddingHorizontal:16, paddingBottom:8 },
  backBtn: { position:'absolute', left:16, padding:4, zIndex:10 },
  avatarWrapper: {
    width:96, height:96, borderRadius:48,
    backgroundColor:PRIMARY_DIM,
    borderWidth:2.5, borderColor:PRIMARY,
    alignItems:'center', justifyContent:'center', marginBottom:12,
    shadowColor:PRIMARY, shadowOpacity:0.35, shadowRadius:14, shadowOffset:{width:0,height:0},
  },
  avatarImage: { width:96, height:96, borderRadius:48 },
  avatarEmoji: { fontSize:46 },
  displayName: { color:TEXT, fontSize:22, fontWeight:'800', letterSpacing:-0.3, marginBottom:2 },
  username: { color:TEXT2, fontSize:14, marginBottom:8 },
  bio: { color:TEXT2, fontSize:13, textAlign:'center', lineHeight:19, marginBottom:10, paddingHorizontal:24 },
  statsRow: { flexDirection:'row', alignItems:'center', marginBottom:16 },
  statItem: { alignItems:'center', paddingHorizontal:24 },
  statNumber: { color:TEXT, fontSize:22, fontWeight:'800' },
  statLabel: { color:MUTED, fontSize:11, fontWeight:'500', textTransform:'uppercase', letterSpacing:0.5, marginTop:2 },
  statDivider: { width:1, height:32, backgroundColor:BORDER2 },
  actionRow: { flexDirection:'row', gap:10, marginBottom:4 },
  editBtn: { backgroundColor:PRIMARY, borderRadius:12, paddingHorizontal:24, paddingVertical:11, minWidth:130, alignItems:'center' },
  editBtnText: { color:TEXT, fontSize:14, fontWeight:'700' },
  addFriendBtn: { flexDirection:'row', alignItems:'center', gap:6, backgroundColor:PRIMARY, borderRadius:12, paddingHorizontal:20, paddingVertical:11 },
  addFriendBtnText: { color:TEXT, fontSize:14, fontWeight:'700' },
  messageBtn: { flexDirection:'row', alignItems:'center', gap:6, backgroundColor:CARD, borderRadius:12, paddingHorizontal:20, paddingVertical:11, borderWidth:1, borderColor:BORDER2 },
  messageBtnText: { color:TEXT, fontSize:14, fontWeight:'600' },
  friendedBadge: { flexDirection:'row', alignItems:'center', gap:6, backgroundColor:PRIMARY_DIM, borderRadius:12, paddingHorizontal:18, paddingVertical:11, borderWidth:1, borderColor:'rgba(255,92,0,0.3)' },
  friendedText: { color:PRIMARY, fontSize:14, fontWeight:'700' },
  requestedBadge: { backgroundColor:CARD, borderRadius:12, paddingHorizontal:18, paddingVertical:11, borderWidth:1, borderColor:BORDER2 },
  requestedText: { color:TEXT2, fontSize:14, fontWeight:'600' },
  tabBar: { flexDirection:'row', borderBottomWidth:1, borderBottomColor:BORDER, marginTop:8 },
  tabItem: { flex:1, alignItems:'center', paddingBottom:12 },
  tabLabel: { color:MUTED, fontSize:14, fontWeight:'600', paddingTop:10 },
  tabLabelActive: { color:TEXT, fontWeight:'700' },
  tabUnderline: { height:2, width:'50%', backgroundColor:PRIMARY, borderRadius:2 },
  privateBlock: { alignItems:'center', paddingVertical:60, gap:10 },
  privateText: { color:TEXT, fontSize:18, fontWeight:'700' },
  privateSubText: { color:TEXT2, fontSize:13 },
  emptyState: { alignItems:'center', paddingVertical:60 },
  emptyText: { color:TEXT2, fontSize:15 },
  featuredWrapper: { marginHorizontal:16, marginTop:14, marginBottom:2, borderRadius:16, overflow:'hidden' },
  featuredImage: { width:'100%', height:FEATURED_H },
  featuredGradient: { position:'absolute', bottom:0, left:0, right:0, height:FEATURED_H*0.5 },
  featuredBadge: { position:'absolute', top:12, left:12, backgroundColor:'rgba(0,0,0,0.7)', borderRadius:20, paddingHorizontal:10, paddingVertical:5, borderWidth:1, borderColor:'rgba(255,215,0,0.4)' },
  featuredBadgeText: { color:'#FFD700', fontSize:12, fontWeight:'700' },
  featuredStats: { position:'absolute', bottom:50, right:12, flexDirection:'row', gap:10 },
  featuredStatText: { color:TEXT, fontSize:13, fontWeight:'700' },
  featuredTitleWrapper: { paddingHorizontal:4, paddingTop:8, paddingBottom:10 },
  featuredTitle: { color:TEXT, fontSize:15, fontWeight:'700', lineHeight:20 },
  gridContainer: { flexDirection:'row', flexWrap:'wrap', marginTop:2, paddingHorizontal:16 },
  gridCell: { width:THUMB_SIZE, height:THUMB_SIZE, marginBottom:GRID_GAP, overflow:'hidden' },
  gridImage: { width:'100%', height:'100%' },
  streakContainer: { paddingHorizontal:16, paddingTop:16, paddingBottom:8 },
  streakCard: { backgroundColor:CARD, borderRadius:16, borderWidth:2, borderColor:PRIMARY, alignItems:'center', paddingVertical:28, paddingHorizontal:20, marginBottom:14 },
  streakFlame: { fontSize:64, marginBottom:4 },
  streakBigCount: { color:TEXT, fontSize:56, fontWeight:'800', lineHeight:64 },
  streakDayLabel: { color:PRIMARY, fontSize:16, fontWeight:'700', marginTop:2 },
  explorerCard: { backgroundColor:CARD, borderRadius:16, padding:18, marginBottom:18 },
  explorerTitle: { color:MUTED, fontSize:12, fontWeight:'600', textTransform:'uppercase', letterSpacing:0.5, marginBottom:6 },
  explorerRankLabel: { color:TEXT, fontSize:20, fontWeight:'800', marginBottom:2 },
  explorerScoreText: { color:'#A855F7', fontSize:15, fontWeight:'700', marginBottom:12 },
  explorerBarBg: { height:8, backgroundColor:CARD2, borderRadius:4, overflow:'hidden', marginBottom:8 },
  explorerBarFill: { height:8, backgroundColor:'#A855F7', borderRadius:4 },
  explorerNextLabel: { color:MUTED, fontSize:12, textAlign:'right' },
  milestonesTitle: { color:MUTED, fontSize:12, fontWeight:'600', textTransform:'uppercase', letterSpacing:0.5, marginHorizontal:16, marginBottom:10 },
  milestonesRow: { gap:14, paddingHorizontal:4, paddingBottom:4 },
  milestoneItem: { alignItems:'center', gap:6 },
  milestoneBadge: { width:60, height:60, borderRadius:30, alignItems:'center', justifyContent:'center', backgroundColor:CARD2, borderWidth:2 },
  milestoneBadgeUnlocked: { borderColor:PRIMARY },
  milestoneBadgeLocked: { borderColor:BORDER },
  milestoneEmoji: { fontSize:22 },
  milestoneLock: { position:'absolute', bottom:2, right:2 },
  milestoneLabel: { color:TEXT2, fontSize:11, fontWeight:'700' },
});
