import React, { useState, useEffect, useCallback, useRef } from 'react';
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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useChat } from '../../context/ChatContext';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../utils/api';

const BG      = '#06060B';
const SURFACE = '#0D0D1A';
const CARD    = '#12121F';
const CARD2   = '#17172B';
const BORDER  = 'rgba(255,255,255,0.07)';
const BORDER2 = 'rgba(255,255,255,0.12)';
const ACCENT  = '#7C3AED';
const PRIMARY = '#7C3AED';
const TEXT    = '#FFFFFF';
const TEXT2   = '#A1A1B5';
const MUTED   = '#4B4B6A';
const ACCENT_DIM = 'rgba(109,40,217,0.12)';

const EMOJI_OPTIONS = ['👥', '🔥', '✨', '🎯', '🌊', '🎨', '🎉', '⚡', '🦋'];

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

function ConvRow({ emoji, name, subtitle, time, unread, onPress }) {
  return (
    <TouchableOpacity style={styles.convRow} onPress={onPress} activeOpacity={0.75}>
      <View style={styles.convAvatar}>
        <Text style={styles.convAvatarEmoji}>{emoji}</Text>
        {unread > 0 && <View style={styles.onlineDot} />}
      </View>
      <View style={styles.convContent}>
        <View style={styles.convTop}>
          <Text style={styles.convName} numberOfLines={1}>{name}</Text>
          {time ? <Text style={styles.convTime}>{time}</Text> : null}
        </View>
        <View style={styles.convBottom}>
          <Text style={[styles.convSub, unread > 0 && styles.convSubUnread]} numberOfLines={1}>{subtitle}</Text>
          {unread > 0 && (
            <View style={styles.unreadBadge}>
              <Text style={styles.unreadBadgeText}>{unread > 99 ? '99+' : unread}</Text>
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

  const [tab, setTab]                         = useState('groups');
  const [searchQuery, setSearchQuery]         = useState('');
  const [showCreate, setShowCreate]           = useState(false);
  const [newGroupName, setNewGroupName]       = useState('');
  const [newGroupEmoji, setNewGroupEmoji]     = useState('👥');
  const [creating, setCreating]               = useState(false);
  const [createError, setCreateError]         = useState('');

  // Swipe right → back to map
  const swipe = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => g.dx > 15 && Math.abs(g.dy) < 60 && g.dx > Math.abs(g.dy),
    onPanResponderRelease: (_, g) => { if (g.dx > 80) router.push('/'); },
  })).current;
  const [friends, setFriends]                 = useState([]);
  const [loadingFriends, setLoadingFriends]   = useState(false);

  const loadFriends = useCallback(async () => {
    setLoadingFriends(true);
    try {
      const data = await apiFetch('/friends');
      setFriends(data.friends ?? []);
    } catch { setFriends([]); }
    finally { setLoadingFriends(false); }
  }, []);

  useEffect(() => {
    if (tab === 'dms' && friends.length === 0) loadFriends();
  }, [tab, loadFriends]);

  const handleCreateGroup = async () => {
    if (!newGroupName.trim()) { setCreateError('Group name is required.'); return; }
    setCreating(true);
    setCreateError('');
    try {
      await createGroup(newGroupName.trim(), '', newGroupEmoji);
      setShowCreate(false);
      setNewGroupName('');
      setNewGroupEmoji('👥');
    } catch (e) { setCreateError(e?.message ?? 'Failed to create group.'); }
    finally { setCreating(false); }
  };

  const cancelCreate = () => {
    setShowCreate(false);
    setNewGroupName('');
    setNewGroupEmoji('👥');
    setCreateError('');
  };

  const q = searchQuery.toLowerCase();
  const filteredGroups  = groups.filter(g => g.name?.toLowerCase().includes(q));
  const filteredFriends = friends.filter(f => (f.display_name ?? f.username ?? '').toLowerCase().includes(q));

  return (
    <SafeAreaView style={styles.safe} edges={['top']} {...swipe.panHandlers}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Messages</Text>
        <TouchableOpacity style={styles.composeBtn} onPress={() => { tab === 'groups' ? setShowCreate(true) : null }} hitSlop={10}>
          <Ionicons name={tab === 'groups' ? 'create-outline' : 'person-add-outline'} size={22} color={PRIMARY} />
        </TouchableOpacity>
      </View>

      {/* Search */}
      <View style={styles.searchBar}>
        <Ionicons name="search" size={16} color={MUTED} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search conversations…"
          placeholderTextColor={MUTED}
          value={searchQuery}
          onChangeText={setSearchQuery}
          autoCorrect={false}
          autoCapitalize="none"
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={8}>
            <Ionicons name="close-circle" size={16} color={MUTED} />
          </TouchableOpacity>
        )}
      </View>

      {/* Stories — friends quick-access DMs */}
      {tab === 'dms' && friends.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stories} style={styles.storiesWrap}>
          {friends.slice(0, 12).map((f) => (
            <TouchableOpacity key={f.id} style={styles.storyItem} onPress={() => router.push(`/dm/${f.id}`)} activeOpacity={0.8}>
              <LinearGradient colors={[ACCENT, '#EC4899']} style={styles.storyRing}>
                <View style={styles.storyInner}>
                  <Text style={styles.storyEmoji}>{f.avatar_emoji ?? '🔥'}</Text>
                </View>
              </LinearGradient>
              <Text style={styles.storyName} numberOfLines={1}>{(f.display_name ?? f.username ?? '?').split(' ')[0]}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      {/* Tab Toggle */}
      <View style={styles.tabToggle}>
        {[
          { key: 'groups', label: 'Groups',   count: groups.length },
          { key: 'dms',    label: 'Messages', count: friends.length },
        ].map((t) => (
          <TouchableOpacity key={t.key} style={[styles.toggleBtn, tab === t.key && styles.toggleBtnActive]}
            onPress={() => setTab(t.key)} activeOpacity={0.8}>
            <Text style={[styles.toggleText, tab === t.key && styles.toggleTextActive]}>{t.label}</Text>
            {t.count > 0 && <View style={[styles.countBubble, tab === t.key && styles.countBubbleActive]}>
              <Text style={[styles.countText, tab === t.key && styles.countTextActive]}>{t.count}</Text>
            </View>}
          </TouchableOpacity>
        ))}
      </View>

      {/* Content */}
      {tab === 'groups' ? (
        loadingGroups ? (
          <ActivityIndicator color={PRIMARY} style={{ marginTop: 40 }} />
        ) : filteredGroups.length === 0 ? (
          <View style={styles.emptyBox}>
            <View style={styles.emptyIcon}><Text style={{ fontSize: 36 }}>💬</Text></View>
            <Text style={styles.emptyTitle}>{searchQuery ? 'No results' : 'No groups yet'}</Text>
            <Text style={styles.emptySub}>Create a group to chat with multiple friends at once</Text>
            {!searchQuery && (
              <TouchableOpacity style={styles.primaryBtn} onPress={() => setShowCreate(true)} activeOpacity={0.85}>
                <Ionicons name="add" size={16} color={TEXT} />
                <Text style={styles.primaryBtnText}>New Group</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          <FlatList
            data={filteredGroups}
            keyExtractor={(g) => String(g.id)}
            renderItem={({ item }) => (
              <ConvRow
                emoji={item.avatar_emoji ?? '👥'}
                name={item.name}
                subtitle={item.last_message_preview ?? `${item.member_count ?? 0} members`}
                time={timeShort(item.last_message_at)}
                unread={item.unread_count ?? 0}
                onPress={() => router.push(`/chat/${item.id}`)}
              />
            )}
            contentContainerStyle={styles.list}
            showsVerticalScrollIndicator={false}
          />
        )
      ) : loadingFriends ? (
        <ActivityIndicator color={PRIMARY} style={{ marginTop: 40 }} />
      ) : filteredFriends.length === 0 ? (
        <View style={styles.emptyBox}>
          <View style={styles.emptyIcon}><Text style={{ fontSize: 36 }}>✉️</Text></View>
          <Text style={styles.emptyTitle}>{searchQuery ? 'No results' : 'No messages yet'}</Text>
          <Text style={styles.emptySub}>Add friends to start direct conversations</Text>
        </View>
      ) : (
        <FlatList
          data={filteredFriends}
          keyExtractor={(f) => String(f.id)}
          renderItem={({ item }) => (
            <ConvRow
              emoji={item.avatar_emoji ?? '🔥'}
              name={item.display_name ?? item.username}
              subtitle={'Tap to send a message'}
              time={''}
              unread={0}
              onPress={() => router.push(`/dm/${item.id}`)}
            />
          )}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
        />
      )}

      {/* FAB for groups */}
      {tab === 'groups' && filteredGroups.length > 0 && (
        <TouchableOpacity style={styles.fab} onPress={() => setShowCreate(true)} activeOpacity={0.9}>
          <LinearGradient colors={[ACCENT, '#EC4899']} style={styles.fabGrad}>
            <Ionicons name="add" size={26} color={TEXT} />
          </LinearGradient>
        </TouchableOpacity>
      )}

      {/* Create Group Modal */}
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
                {creating ? <ActivityIndicator color={TEXT} size="small" />
                  : <Text style={styles.createBtnText}>Create Group</Text>}
              </TouchableOpacity>
              <TouchableOpacity style={styles.cancelBtn} onPress={cancelCreate} activeOpacity={0.7}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
            </Pressable>
          </KeyboardAvoidingView>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: BG },

  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingBottom: 12,
    borderBottomWidth: 1, borderBottomColor: BORDER,
  },
  headerTitle: { color: TEXT, fontSize: 26, fontWeight: '900', letterSpacing: -1 },
  composeBtn: { backgroundColor: 'rgba(109,40,217,0.15)', borderRadius: 22, padding: 8, borderWidth: 1, borderColor: 'rgba(109,40,217,0.3)' },

  searchBar: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: CARD, borderRadius: 16, borderWidth: 1, borderColor: BORDER,
    marginHorizontal: 16, marginBottom: 8, paddingHorizontal: 12, paddingVertical: 10,
  },
  searchInput: { flex: 1, color: TEXT, fontSize: 14 },

  storiesWrap: { maxHeight: 96, marginBottom: 4 },
  stories: { paddingHorizontal: 16, gap: 16, paddingVertical: 4 },
  storyItem: { alignItems: 'center', gap: 4 },
  storyRing: { width: 58, height: 58, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  storyInner: { width: 52, height: 52, borderRadius: 26, backgroundColor: CARD, alignItems: 'center', justifyContent: 'center' },
  storyEmoji: { fontSize: 24 },
  storyName: { color: TEXT2, fontSize: 11, marginTop: 4, maxWidth: 58 },

  tabToggle: {
    flexDirection: 'row', marginHorizontal: 16, marginBottom: 8,
    backgroundColor: CARD, borderRadius: 14, padding: 4,
  },
  toggleBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: 12 },
  toggleBtnActive: { backgroundColor: PRIMARY },
  toggleText: { color: TEXT2, fontSize: 14, fontWeight: '600' },
  toggleTextActive: { color: TEXT, fontWeight: '700' },
  countBubble: { backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 10, minWidth: 22, height: 20, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, paddingVertical: 2 },
  countBubbleActive: { backgroundColor: 'rgba(255,255,255,0.2)' },
  countText: { color: TEXT2, fontSize: 11, fontWeight: '700' },
  countTextActive: { color: TEXT },

  list: { paddingBottom: 120 },
  convRow: {
    flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingVertical: 14,
    borderBottomWidth: 1, borderBottomColor: BORDER, backgroundColor: BG,
  },
  convAvatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: CARD2, borderWidth: 1.5, borderColor: 'rgba(109,40,217,0.25)', alignItems: 'center', justifyContent: 'center', position: 'relative' },
  convAvatarEmoji: { fontSize: 22 },
  onlineDot: { position: 'absolute', top: 1, right: 1, width: 14, height: 14, borderRadius: 7, backgroundColor: '#10B981', borderWidth: 2, borderColor: BG },
  convContent: { flex: 1 },
  convTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 3 },
  convName: { color: TEXT, fontSize: 15, fontWeight: '700', flex: 1, marginRight: 8 },
  convTime: { color: MUTED, fontSize: 12 },
  convBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  convSub: { color: TEXT2, fontSize: 13, flex: 1, marginRight: 8 },
  convSubUnread: { color: TEXT, fontWeight: '600' },
  unreadBadge: { backgroundColor: PRIMARY, borderRadius: 10, minWidth: 20, height: 20, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  unreadBadgeText: { color: TEXT, fontSize: 11, fontWeight: '700' },

  emptyBox: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 80, paddingHorizontal: 40 },
  emptyIcon: { width: 80, height: 80, borderRadius: 24, backgroundColor: ACCENT_DIM, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  emptyTitle: { color: TEXT, fontSize: 18, fontWeight: '700', marginBottom: 8 },
  emptySub: { color: MUTED, fontSize: 14, textAlign: 'center', lineHeight: 20 },
  primaryBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 20, backgroundColor: ACCENT, borderRadius: 14, paddingHorizontal: 24, paddingVertical: 12 },
  primaryBtnText: { color: TEXT, fontSize: 15, fontWeight: '700' },

  fab: { position: 'absolute', bottom: 100, right: 20, borderRadius: 18, shadowColor: ACCENT, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.4, shadowRadius: 10, elevation: 8 },
  fabGrad: { width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },

  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: SURFACE, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderTopWidth: 1, borderLeftWidth: 1, borderRightWidth: 1, borderColor: BORDER, padding: 24, paddingBottom: 40 },
  sheetHandle: { width: 40, height: 4, backgroundColor: MUTED, borderRadius: 2, alignSelf: 'center', marginBottom: 20 },
  sheetTitle: { color: TEXT, fontSize: 20, fontWeight: '800', marginBottom: 20 },
  sheetLabel: { color: MUTED, fontSize: 12, fontWeight: '700', letterSpacing: 0.7, textTransform: 'uppercase', marginBottom: 10 },
  emojiRow: { flexDirection: 'row', gap: 8 },
  emojiBtn: { width: 46, height: 46, borderRadius: 12, backgroundColor: CARD, borderWidth: 1, borderColor: BORDER, alignItems: 'center', justifyContent: 'center' },
  emojiBtnActive: { backgroundColor: ACCENT_DIM, borderColor: ACCENT },
  sheetInput: { backgroundColor: CARD, borderRadius: 14, borderWidth: 1, borderColor: BORDER, paddingHorizontal: 16, paddingVertical: 14, color: TEXT, fontSize: 15, marginBottom: 16 },
  errorText: { color: '#EF4444', fontSize: 13, marginBottom: 12 },
  createBtn: { backgroundColor: PRIMARY, borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginBottom: 10 },
  createBtnText: { color: TEXT, fontWeight: '700', fontSize: 16 },
  cancelBtn: { alignItems: 'center', paddingVertical: 12, backgroundColor: CARD, borderWidth: 1, borderColor: BORDER2, borderRadius: 14 },
  cancelBtnText: { color: TEXT2, fontSize: 15, fontWeight: '500' },
});
