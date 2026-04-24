import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  View,
  Text,
  FlatList,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  TextInput,
  ActivityIndicator,
  Modal,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  PanResponder,
  Animated,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { useChat } from '../../context/ChatContext';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../utils/api';

const { width: SCREEN_W } = Dimensions.get('window');

const BG      = '#06060B';
const SURFACE = '#0D0D1A';
const CARD    = '#0C0C16';
const CARD2   = '#12121F';
const BORDER  = 'rgba(255,255,255,0.07)';
const BORDER2 = 'rgba(255,255,255,0.12)';
const PRIMARY = '#7C3AED';
const TEXT    = '#FFFFFF';
const TEXT2   = '#A1A1B5';
const MUTED      = '#4B4B6A';
const ACCENT     = '#7C3AED';
const ACCENT_DIM = 'rgba(124,58,237,0.15)';

const EMOJI_OPTIONS = ['👥', '🔥', '✨', '🎯', '🌊', '🎨', '🎉', '⚡', '🦋'];

// ─── Avatar system ────────────────────────────────────────────────────────────
const AVATAR_COLORS = ['#7C3AED','#EC4899','#10B981','#F59E0B','#3B82F6','#F97316','#6366F1','#14B8A6'];
function avatarColor(name) {
  let h = 0;
  for (let c of (name || '?')) h = (h * 31 + c.charCodeAt(0)) % AVATAR_COLORS.length;
  return AVATAR_COLORS[h];
}
function initials(name) {
  if (!name) return '?';
  return name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
}
function Avatar({ name, size = 48, style }) {
  return (
    <View style={[{
      width: size, height: size, borderRadius: size / 2,
      backgroundColor: avatarColor(name),
      alignItems: 'center', justifyContent: 'center',
    }, style]}>
      <Text style={{ color: '#fff', fontWeight: '800', fontSize: size * 0.35, letterSpacing: -0.5 }}>
        {initials(name)}
      </Text>
    </View>
  );
}
function GroupAvatar({ name = '' }) {
  const words = name.trim().split(/\s+/);
  const a = words[0] ?? 'A';
  const b = words[1] ?? (words[0]?.slice(1) || 'B');
  return (
    <View style={{ width: 52, height: 52, position: 'relative' }}>
      <Avatar name={a} size={36} style={{ position: 'absolute', bottom: 0, left: 0, borderWidth: 2, borderColor: BG }} />
      <Avatar name={b} size={36} style={{ position: 'absolute', top: 0, right: 0, borderWidth: 2, borderColor: BG }} />
    </View>
  );
}

// ─── Time helper ─────────────────────────────────────────────────────────────
function timeShort(dateStr) {
  if (!dateStr) return '';
  const diff = Date.now() - new Date(dateStr).getTime();
  const s = Math.floor(diff / 1000);
  if (s < 60)    return 'now';
  const m = Math.floor(s / 60);
  if (m < 60)    return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24)    return `${h}h`;
  const d = Math.floor(h / 24);
  if (d < 7)     return `${d}d`;
  return new Date(dateStr).toLocaleDateString('en', { month: 'short', day: 'numeric' });
}

// ─── Conversation row ─────────────────────────────────────────────────────────
function ConvRow({ item, onPress }) {
  const hasUnread = (item.unread ?? 0) > 0;
  return (
    <TouchableOpacity style={styles.convRow} onPress={onPress} activeOpacity={0.75}>
      {/* Avatar area */}
      <View style={{ width: 52, height: 52, position: 'relative' }}>
        {item.type === 'group'
          ? <GroupAvatar name={item.name} />
          : <Avatar name={item.name} size={52} />}
        {hasUnread && <View style={styles.unreadDot} />}
      </View>
      {/* Text area */}
      <View style={styles.convContent}>
        <View style={styles.convTop}>
          <Text style={[styles.convName, hasUnread && styles.convNameUnread]} numberOfLines={1}>{item.name}</Text>
          <Text style={[styles.convTime, hasUnread && styles.convTimeUnread]}>{item.time}</Text>
        </View>
        <View style={styles.convBottom}>
          <Text style={[styles.convPreview, hasUnread && styles.convPreviewUnread]} numberOfLines={1}>{item.preview}</Text>
          {hasUnread && (
            <View style={styles.unreadBadge}>
              <Text style={styles.unreadBadgeText}>{item.unread > 99 ? '99+' : item.unread}</Text>
            </View>
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
}

export default function ChatScreen() {
  const router = useRouter();
  const { groups, loadingGroups, createGroup } = useChat();
  const { user } = useAuth();

  const [searchQuery, setSearchQuery]   = useState('');
  const [friends, setFriends]           = useState([]);
  const [loadingFriends, setLoadingFriends] = useState(false);
  const [seenStories, setSeenStories]   = useState({});
  const [showCreate, setShowCreate]     = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupEmoji, setNewGroupEmoji] = useState('👥');
  const [creating, setCreating]         = useState(false);
  const [createError, setCreateError]   = useState('');
  const swipeX = useRef(new Animated.Value(0)).current;
  const swipeHapticTriggered = useRef(false);

  const animateSwipeReset = useCallback(() => {
    Animated.spring(swipeX, {
      toValue: 0,
      useNativeDriver: true,
      tension: 90,
      friction: 12,
    }).start();
  }, [swipeX]);

  const triggerSwipeHaptic = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  }, []);

  // Swipe right → back to map
  const swipe = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => g.dx > 15 && Math.abs(g.dy) < 60 && g.dx > Math.abs(g.dy),
    onPanResponderMove: (_, g) => {
      if (g.dx <= 0) return;
      swipeX.setValue(Math.min(g.dx, SCREEN_W * 0.85));
      if (g.dx > 28 && !swipeHapticTriggered.current) {
        swipeHapticTriggered.current = true;
        triggerSwipeHaptic();
      }
    },
    onPanResponderRelease: (_, g) => {
      const shouldGoBack = g.dx > 90 && g.vx > 0.15;
      swipeHapticTriggered.current = false;
      if (shouldGoBack) {
        Animated.timing(swipeX, {
          toValue: SCREEN_W,
          duration: 180,
          useNativeDriver: true,
        }).start(() => router.push('/'));
        return;
      }
      animateSwipeReset();
    },
    onPanResponderTerminate: () => {
      swipeHapticTriggered.current = false;
      animateSwipeReset();
    },
  })).current;

  const loadFriends = useCallback(async () => {
    setLoadingFriends(true);
    try {
      const data = await apiFetch('/friends');
      setFriends(data.friends ?? []);
    } catch { setFriends([]); }
    finally { setLoadingFriends(false); }
  }, []);

  useEffect(() => { loadFriends(); }, [loadFriends]);

  // Unified conversation list — groups + DMs merged, sorted by recency
  const conversations = useMemo(() => {
    const groupItems = groups.map(g => ({
      id: `g_${g.id}`,
      rawId: g.id,
      type: 'group',
      name: g.name ?? 'Group',
      preview: g.last_message_preview ?? `${g.member_count ?? 0} members`,
      time: timeShort(g.last_message_at),
      unread: g.unread_count ?? 0,
      sortKey: g.last_message_at ? new Date(g.last_message_at).getTime() : 0,
    }));
    const dmItems = friends.map(f => ({
      id: `d_${f.id}`,
      rawId: f.id,
      type: 'dm',
      name: f.display_name ?? f.username ?? 'Friend',
      preview: 'Tap to send a message',
      time: '',
      unread: 0,
      sortKey: 0,
    }));
    const all = [...groupItems, ...dmItems];
    all.sort((a, b) => b.sortKey - a.sortKey);
    return all;
  }, [groups, friends]);

  const q = searchQuery.toLowerCase();
  const filtered = conversations.filter(c =>
    c.name.toLowerCase().includes(q) || c.preview.toLowerCase().includes(q)
  );
  const loading = loadingGroups || loadingFriends;

  const handleCreateGroup = async () => {
    if (!newGroupName.trim()) { setCreateError('Group name is required.'); return; }
    setCreating(true); setCreateError('');
    try {
      await createGroup(newGroupName.trim(), '', newGroupEmoji);
      setShowCreate(false); setNewGroupName(''); setNewGroupEmoji('👥');
    } catch (e) { setCreateError(e?.message ?? 'Failed to create group.'); }
    finally { setCreating(false); }
  };

  const cancelCreate = () => {
    setShowCreate(false); setNewGroupName(''); setNewGroupEmoji('👥'); setCreateError('');
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Animated.View style={{ flex: 1, transform: [{ translateX: swipeX }] }} {...swipe.panHandlers}>

      {/* ── Header ── */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Messages</Text>
        <TouchableOpacity style={styles.composeBtn} onPress={() => setShowCreate(true)} hitSlop={10}>
          <Ionicons name="create-outline" size={20} color={PRIMARY} />
        </TouchableOpacity>
      </View>

      {/* ── Stories row ── */}
      <View style={{ paddingBottom: 16 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.storiesContent}>
          {/* Your story */}
          <View style={styles.storyCell}>
            <View style={styles.yourStoryCircle}>
              <Ionicons name="add" size={22} color={PRIMARY} />
            </View>
            <Text style={styles.storyLabel}>Your story</Text>
          </View>
          {/* Friend stories */}
          {friends.slice(0, 12).map(f => {
            const name = f.display_name ?? f.username ?? '?';
            const seen = !!seenStories[f.id];
            return (
              <TouchableOpacity
                key={f.id}
                style={styles.storyCell}
                onPress={() => {
                  setSeenStories(s => ({ ...s, [f.id]: true }));
                  router.push(`/dm/${f.id}`);
                }}
                activeOpacity={0.8}
              >
                <View style={[styles.storyRing, seen ? styles.storyRingSeen : styles.storyRingUnseen]}>
                  <View style={styles.storyAvatarWrap}>
                    <Avatar name={name} size={50} />
                  </View>
                </View>
                <Text style={[styles.storyLabel, seen && styles.storyLabelSeen]} numberOfLines={1}>
                  {name.split(' ')[0]}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* ── Divider ── */}
      <View style={styles.divider} />

      {/* ── Search bar ── */}
      <View style={styles.searchBar}>
        <Ionicons name="search" size={15} color={MUTED} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search conversations"
          placeholderTextColor={MUTED}
          value={searchQuery}
          onChangeText={setSearchQuery}
          autoCorrect={false}
          autoCapitalize="none"
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={8}>
            <Text style={{ color: MUTED, fontSize: 18, lineHeight: 20 }}>×</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* ── Unified conversation list ── */}
      {loading && conversations.length === 0 ? (
        <ActivityIndicator color={PRIMARY} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={item => item.id}
          renderItem={({ item }) => (
            <ConvRow
              item={item}
              onPress={() => {
                if (item.type === 'group') router.push(`/chat/${item.rawId}`);
                else router.push(`/dm/${item.rawId}`);
              }}
            />
          )}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons name="chatbubble-ellipses-outline" size={48} color={MUTED} />
              <Text style={styles.emptyTitle}>{searchQuery ? 'No results' : 'No conversations yet'}</Text>
              <Text style={styles.emptySub}>Add friends to start chatting</Text>
            </View>
          }
        />
      )}

      {/* ── FAB — create group ── */}
      <TouchableOpacity style={styles.fab} onPress={() => setShowCreate(true)} activeOpacity={0.9}>
        <LinearGradient colors={[PRIMARY, '#EC4899']} style={styles.fabGrad}>
          <Ionicons name="add" size={26} color="#FFFFFF" />
        </LinearGradient>
      </TouchableOpacity>

      {/* ── Create Group Modal ── */}
      <Modal visible={showCreate} transparent animationType="slide" onRequestClose={cancelCreate}>
        <Pressable style={styles.overlay} onPress={cancelCreate}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ width: '100%' }}>
            <Pressable style={styles.sheet}>
              <View style={styles.sheetHandle} />
              <Text style={styles.sheetTitle}>New Group</Text>
              <Text style={styles.sheetLabel}>Icon</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 20 }}>
                <View style={styles.emojiRow}>
                  {EMOJI_OPTIONS.map((e) => (
                    <TouchableOpacity key={e} style={[styles.emojiBtn, newGroupEmoji === e && styles.emojiBtnActive]}
                      onPress={() => setNewGroupEmoji(e)} activeOpacity={0.8}>
                      <Text style={{ fontSize: 22 }}>{e}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </ScrollView>
              <Text style={styles.sheetLabel}>Group Name</Text>
              <TextInput
                style={styles.sheetInput}
                placeholder="e.g. Weekend crew"
                placeholderTextColor={MUTED}
                value={newGroupName}
                onChangeText={setNewGroupName}
                autoCorrect={false}
                maxLength={50}
              />
              {createError ? <Text style={styles.errorText}>{createError}</Text> : null}
              <TouchableOpacity style={[styles.createBtn, creating && { opacity: 0.6 }]}
                onPress={handleCreateGroup} disabled={creating} activeOpacity={0.85}>
                {creating ? <ActivityIndicator color="#FFFFFF" size="small" />
                  : <Text style={styles.createBtnText}>Create Group</Text>}
              </TouchableOpacity>
              <TouchableOpacity style={styles.cancelBtn} onPress={cancelCreate} activeOpacity={0.7}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
            </Pressable>
          </KeyboardAvoidingView>
        </Pressable>
      </Modal>
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#06060B' },

  // Header
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingTop: 8, paddingBottom: 14,
  },
  headerTitle: { color: '#FFFFFF', fontSize: 24, fontWeight: '900', letterSpacing: -1 },
  composeBtn: {
    width: 38, height: 38, borderRadius: 19,
    backgroundColor: 'rgba(124,58,237,0.2)',
    borderWidth: 1, borderColor: 'rgba(124,58,237,0.5)',
    alignItems: 'center', justifyContent: 'center',
  },

  // Stories
  storiesContent: { paddingHorizontal: 20, gap: 14 },
  storyCell: { alignItems: 'center', gap: 6, width: 64 },
  yourStoryCircle: {
    width: 56, height: 56, borderRadius: 28,
    backgroundColor: '#0C0C16',
    borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center', justifyContent: 'center',
  },
  storyRing: { borderRadius: 31 },
  storyRingUnseen: {
    padding: 2.5, borderWidth: 2.5, borderColor: '#7C3AED',
    shadowColor: '#7C3AED', shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.6, shadowRadius: 6,
  },
  storyRingSeen: { padding: 2.5, borderWidth: 2, borderColor: 'rgba(255,255,255,0.1)' },
  storyAvatarWrap: { borderRadius: 27, overflow: 'hidden', borderWidth: 2, borderColor: '#06060B' },
  storyLabel: { color: '#A1A1B5', fontSize: 11, fontWeight: '600', textAlign: 'center', width: 60 },
  storyLabelSeen: { color: '#4B4B6A', fontWeight: '400' },

  // Divider
  divider: { height: 1, backgroundColor: 'rgba(255,255,255,0.06)', marginBottom: 12 },

  // Search
  searchBar: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: '#0D0D1A', borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.07)',
    marginHorizontal: 16, marginBottom: 12, paddingHorizontal: 14, paddingVertical: 10,
  },
  searchInput: { flex: 1, color: '#FFFFFF', fontSize: 14 },

  // List
  list: { paddingBottom: 120 },

  // ConvRow
  convRow: {
    flexDirection: 'row', gap: 14, alignItems: 'center',
    paddingVertical: 13, paddingHorizontal: 20,
    borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.04)',
  },
  unreadDot: {
    position: 'absolute', bottom: 0, right: 0,
    width: 14, height: 14, borderRadius: 7,
    backgroundColor: '#7C3AED', borderWidth: 2, borderColor: '#06060B',
  },
  convContent: { flex: 1 },
  convTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 3 },
  convName: { color: '#FFFFFF', fontSize: 15, fontWeight: '600', flex: 1, marginRight: 8 },
  convNameUnread: { fontWeight: '700' },
  convTime: { color: '#4B4B6A', fontSize: 12, fontWeight: '400' },
  convTimeUnread: { color: '#7C3AED', fontWeight: '700' },
  convBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  convPreview: { color: '#4B4B6A', fontSize: 13, flex: 1, marginRight: 8, fontWeight: '400' },
  convPreviewUnread: { color: '#A1A1B5', fontWeight: '500' },
  unreadBadge: {
    backgroundColor: '#7C3AED', borderRadius: 10,
    minWidth: 20, height: 20, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5,
  },
  unreadBadgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },

  // Empty
  emptyBox: { alignItems: 'center', justifyContent: 'center', paddingTop: 80, paddingHorizontal: 40 },
  emptyTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: '700', marginTop: 16, marginBottom: 8 },
  emptySub: { color: '#4B4B6A', fontSize: 14, textAlign: 'center', lineHeight: 20 },

  // FAB
  fab: {
    position: 'absolute', bottom: 100, right: 20, borderRadius: 18,
    shadowColor: '#7C3AED', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.4, shadowRadius: 10, elevation: 8,
  },
  fabGrad: { width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },

  // Modal sheet
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: '#0D0D1A',
    borderTopLeftRadius: 24, borderTopRightRadius: 24,
    borderTopWidth: 1, borderLeftWidth: 1, borderRightWidth: 1, borderColor: 'rgba(255,255,255,0.07)',
    padding: 24, paddingBottom: 40,
  },
  sheetHandle: { width: 40, height: 4, backgroundColor: '#4B4B6A', borderRadius: 2, alignSelf: 'center', marginBottom: 20 },
  sheetTitle: { color: '#FFFFFF', fontSize: 20, fontWeight: '800', marginBottom: 20 },
  sheetLabel: { color: '#4B4B6A', fontSize: 12, fontWeight: '700', letterSpacing: 0.7, textTransform: 'uppercase', marginBottom: 10 },
  emojiRow: { flexDirection: 'row', gap: 8 },
  emojiBtn: { width: 46, height: 46, borderRadius: 12, backgroundColor: '#0C0C16', borderWidth: 1, borderColor: 'rgba(255,255,255,0.07)', alignItems: 'center', justifyContent: 'center' },
  emojiBtnActive: { backgroundColor: 'rgba(124,58,237,0.15)', borderColor: '#7C3AED' },
  sheetInput: {
    backgroundColor: '#0C0C16', borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.07)',
    paddingHorizontal: 16, paddingVertical: 14, color: '#FFFFFF', fontSize: 15, marginBottom: 16,
  },
  errorText: { color: '#EF4444', fontSize: 13, marginBottom: 12 },
  createBtn: { backgroundColor: '#7C3AED', borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginBottom: 10 },
  createBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 16 },
  cancelBtn: { alignItems: 'center', paddingVertical: 12, backgroundColor: '#0C0C16', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', borderRadius: 14 },
  cancelBtnText: { color: '#A1A1B5', fontSize: 15, fontWeight: '500' },
});
