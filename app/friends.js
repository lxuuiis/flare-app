import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  Share,
  Clipboard,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../utils/api';

const BG      = '#0A0A0A';
const CARD    = '#141414';
const BORDER  = '#1E1E1E';
const PRIMARY = '#FF5C00';
const TEXT    = '#FFFFFF';
const TEXT2   = '#9CA3AF';
const MUTED   = '#6B7280';
const GREEN   = '#10B981';

function AvatarBubble({ emoji = '🔥', size = 46 }) {
  return (
    <View style={[styles.avatarWrap, { width: size, height: size, borderRadius: size / 2 }]}>
      <Text style={{ fontSize: size * 0.48 }}>{emoji}</Text>
    </View>
  );
}

function FriendRow({ item, onMessage, onOptions, onProfile }) {
  return (
    <TouchableOpacity style={styles.row} onPress={onProfile ?? onMessage} activeOpacity={0.7}>
      <AvatarBubble emoji={item.avatar_emoji ?? '🔥'} />
      <View style={styles.rowInfo}>
        <Text style={styles.rowName} numberOfLines={1}>{item.display_name ?? item.username}</Text>
        <Text style={styles.rowSub}>@{item.username}</Text>
      </View>
      <TouchableOpacity onPress={onOptions} hitSlop={12}>
        <Ionicons name="ellipsis-horizontal" size={20} color={MUTED} />
      </TouchableOpacity>
    </TouchableOpacity>
  );
}

export default function FriendsScreen() {
  const router = useRouter();
  const { user } = useAuth();

  const [tab, setTab]                         = useState('friends');
  const [friends, setFriends]                 = useState([]);
  const [pendingSent, setPendingSent]         = useState([]);
  const [pendingReceived, setPendingReceived] = useState([]);
  const [searchQuery, setSearchQuery]         = useState('');
  const [searchResults, setSearchResults]     = useState([]);
  const [searching, setSearching]             = useState(false);
  const [loading, setLoading]                 = useState(true);
  const [searchMode, setSearchMode]           = useState('username');
  const [sentRequests, setSentRequests]       = useState(new Set());
  const debounce = useRef(null);

  const fetchFriends = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch('/friends');
      setFriends(data.friends ?? []);
      setPendingSent(data.pending_sent ?? []);
      setPendingReceived(data.pending_received ?? []);
    } catch {
      Alert.alert('Error', 'Could not load friends.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchFriends(); }, [fetchFriends]);

  useEffect(() => {
    const intervalId = setInterval(() => {
      fetchFriends();
    }, 5000);

    return () => clearInterval(intervalId);
  }, [fetchFriends]);

  useEffect(() => {
    if (searchMode !== 'username' || !searchQuery.trim()) { setSearchResults([]); return; }
    clearTimeout(debounce.current);
    debounce.current = setTimeout(async () => {
      setSearching(true);
      try {
        const data = await apiFetch(`/friends/search?q=${encodeURIComponent(searchQuery.trim())}`);
        setSearchResults(Array.isArray(data) ? data : data.users ?? []);
      } catch { setSearchResults([]); }
      finally { setSearching(false); }
    }, 450);
    return () => clearTimeout(debounce.current);
  }, [searchQuery, searchMode]);

  const handleShare = async () => {
    try {
      await Share.share({ message: `Find me on Flare 🔥  My friend code: ${user?.friend_code ?? '----'}` });
    } catch {}
  };

  const handleCopy = () => {
    Clipboard.setString(user?.friend_code ?? '');
    Alert.alert('Copied!', 'Friend code copied to clipboard.');
  };

  const handleSendRequest = async (target) => {
    try {
      const body = searchMode === 'code'
        ? { friend_code: searchQuery.trim() }
        : { user_id: target.id };
      await apiFetch('/friends/request', { method: 'POST', body: JSON.stringify(body) });
      setSentRequests(prev => new Set([...prev, target.id]));
      fetchFriends();
    } catch (err) { Alert.alert('Error', err?.message ?? 'Failed to send request.'); }
  };

  const handleRespond = async (friendship_id, action) => {
    try {
      await apiFetch('/friends/respond', { method: 'POST', body: JSON.stringify({ friendship_id, action }) });
      fetchFriends();
    } catch { Alert.alert('Error', `Failed to ${action} request.`); }
  };

  const handleRemove = (friend) => {
    Alert.alert(`Remove ${friend.display_name ?? friend.username}?`, 'They will be removed from your friends.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: async () => {
        try { await apiFetch(`/friends/${friend.friendship_id}`, { method: 'DELETE' }); fetchFriends(); }
        catch { Alert.alert('Error', 'Failed to remove friend.'); }
      }},
    ]);
  };

  const handleCodeSearch = async () => {
    if (!searchQuery.trim()) return;
    setSearching(true);
    try {
      const data = await apiFetch(`/friends/search?q=${encodeURIComponent(searchQuery.trim())}`);
      setSearchResults(Array.isArray(data) ? data : data.users ?? []);
    } catch { Alert.alert('Not found', 'No user found with that code.'); setSearchResults([]); }
    finally { setSearching(false); }
  };

  // ─── Friends tab ──────────────────────────────────────────────────────────

  const renderFriendsTab = () => {
    if (loading) return <ActivityIndicator color={PRIMARY} style={{ marginTop: 40 }} />;
    return (
      <ScrollView showsVerticalScrollIndicator={false}>
        {friends.length > 0 && (
          <Text style={[styles.sectionLabel, { marginTop: 20 }]}>FRIENDS — {friends.length}</Text>
        )}
        {friends.length === 0 ? (
          <View style={styles.emptyBox}>
            <View style={styles.emptyIconWrap}><Text style={{ fontSize: 36 }}>👥</Text></View>
            <Text style={styles.emptyTitle}>No friends yet</Text>
            <Text style={styles.emptySub}>Go to Add People to start connecting</Text>
            <TouchableOpacity style={styles.primaryBtn} onPress={() => setTab('add')} activeOpacity={0.85}>
              <Text style={styles.primaryBtnText}>Find Friends</Text>
            </TouchableOpacity>
          </View>
        ) : (
          friends.map((item) => (
            <FriendRow
              key={item.id}
              item={item}
              onProfile={() => router.push(`/user/${item.id}`)}
              onMessage={() => router.push(`/dm/${item.id}`)}
              onOptions={() => Alert.alert(
                item.display_name ?? item.username, undefined,
                [
                  { text: 'Send Message', onPress: () => router.push(`/dm/${item.id}`) },
                  { text: 'Remove Friend', style: 'destructive', onPress: () => handleRemove(item) },
                  { text: 'Cancel', style: 'cancel' },
                ]
              )}
            />
          ))
        )}
        <View style={{ height: 40 }} />
      </ScrollView>
    );
  };

  // ─── Requests tab ─────────────────────────────────────────────────────────

  const renderRequestsTab = () => (
    <ScrollView contentContainerStyle={{ paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
      {pendingReceived.length > 0 && (
        <>
          <Text style={[styles.sectionLabel, { marginTop: 20 }]}>INCOMING ({pendingReceived.length})</Text>
          {pendingReceived.map((item) => (
            <View key={item.friendship_id} style={styles.row}>
              <AvatarBubble emoji={item.avatar_emoji ?? '🔥'} />
              <View style={styles.rowInfo}>
                <Text style={styles.rowName}>{item.display_name ?? item.username}</Text>
                <Text style={styles.rowSub}>@{item.username}</Text>
              </View>
              <TouchableOpacity style={styles.acceptBtn} onPress={() => handleRespond(item.friendship_id, 'accept')} activeOpacity={0.8}>
                <Ionicons name="checkmark" size={18} color={GREEN} />
              </TouchableOpacity>
              <TouchableOpacity style={[styles.acceptBtn, styles.rejectBtn]} onPress={() => handleRespond(item.friendship_id, 'reject')} activeOpacity={0.8}>
                <Ionicons name="close" size={18} color="#EF4444" />
              </TouchableOpacity>
            </View>
          ))}
        </>
      )}
      {pendingSent.length > 0 && (
        <>
          <Text style={[styles.sectionLabel, { marginTop: 24 }]}>SENT ({pendingSent.length})</Text>
          {pendingSent.map((item) => (
            <View key={item.friendship_id} style={styles.row}>
              <AvatarBubble emoji={item.avatar_emoji ?? '🔥'} />
              <View style={styles.rowInfo}>
                <Text style={styles.rowName}>{item.display_name ?? item.username}</Text>
                <Text style={styles.rowSub}>@{item.username}</Text>
              </View>
              <View style={styles.pendingBadge}><Text style={styles.pendingText}>Pending</Text></View>
              <TouchableOpacity hitSlop={10} style={{ marginLeft: 8 }}
                onPress={() => Alert.alert('Cancel Request?', '', [
                  { text: 'No', style: 'cancel' },
                  { text: 'Cancel Request', style: 'destructive', onPress: async () => {
                    try { await apiFetch('/friends/respond', { method: 'POST', body: JSON.stringify({ friendship_id: item.friendship_id, action: 'cancel' }) }); fetchFriends(); } catch {}
                  }},
                ])}
              >
                <Ionicons name="close-circle-outline" size={22} color={MUTED} />
              </TouchableOpacity>
            </View>
          ))}
        </>
      )}
      {pendingReceived.length === 0 && pendingSent.length === 0 && (
        <View style={styles.emptyBox}>
          <View style={styles.emptyIconWrap}><Text style={{ fontSize: 36 }}>✉️</Text></View>
          <Text style={styles.emptyTitle}>No pending requests</Text>
          <Text style={styles.emptySub}>When someone adds you, they'll appear here</Text>
        </View>
      )}
    </ScrollView>
  );

  // ─── Add tab ──────────────────────────────────────────────────────────────

  const renderAddTab = () => (
    <ScrollView contentContainerStyle={{ paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
      {/* Friend code card */}
      <View style={styles.codeCard}>
        <LinearGradient colors={['#1A0A2E', '#0D0D15']} style={StyleSheet.absoluteFill} borderRadius={18} />
        <View style={styles.codeCardTop}>
          <View>
            <Text style={styles.codeCardLabel}>Your Friend Code</Text>
            <Text style={styles.codeCardName}>{user?.display_name ?? user?.username}</Text>
          </View>
          <Text style={{ fontSize: 36 }}>{user?.avatar_emoji ?? '🔥'}</Text>
        </View>
        <Text style={styles.codeValue}>{user?.friend_code ?? '----'}</Text>
        <View style={styles.codeActions}>
          <TouchableOpacity style={styles.codeActionBtn} onPress={handleCopy} activeOpacity={0.8}>
            <Ionicons name="copy-outline" size={16} color={PRIMARY} />
            <Text style={[styles.codeActionText, { color: PRIMARY }]}>Copy</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.codeActionBtn, styles.codeActionBtnPrimary]} onPress={handleShare} activeOpacity={0.8}>
            <Ionicons name="share-outline" size={16} color={TEXT} />
            <Text style={[styles.codeActionText, { color: TEXT }]}>Share</Text>
          </TouchableOpacity>
        </View>
      </View>

      <Text style={styles.sectionLabel}>FIND SOMEONE</Text>
      <View style={styles.searchModeToggle}>
        {['username', 'code'].map((mode) => (
          <TouchableOpacity key={mode} style={[styles.modeBtn, searchMode === mode && styles.modeBtnActive]}
            onPress={() => { setSearchMode(mode); setSearchQuery(''); setSearchResults([]); }} activeOpacity={0.8}>
            <Text style={[styles.modeBtnText, searchMode === mode && styles.modeBtnTextActive]}>
              {mode === 'username' ? 'By Username' : 'By Code'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={18} color={MUTED} />
        <TextInput
          style={styles.searchInput}
          placeholder={searchMode === 'username' ? 'Search username…' : 'Enter friend code…'}
          placeholderTextColor={MUTED}
          value={searchQuery}
          onChangeText={setSearchQuery}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType={searchMode === 'code' ? 'search' : 'default'}
          onSubmitEditing={searchMode === 'code' ? handleCodeSearch : undefined}
        />
        {searching
          ? <ActivityIndicator size="small" color={PRIMARY} />
          : searchMode === 'code'
            ? <TouchableOpacity onPress={handleCodeSearch} hitSlop={8}>
                <Ionicons name="arrow-forward-circle" size={22} color={PRIMARY} />
              </TouchableOpacity>
            : null}
      </View>

      {searchResults.map((item) => {
        const sent = sentRequests.has(item.id);
        return (
          <View key={item.id} style={styles.row}>
            <AvatarBubble emoji={item.avatar_emoji ?? '🔥'} />
            <View style={styles.rowInfo}>
              <Text style={styles.rowName}>{item.display_name ?? item.username}</Text>
              <Text style={styles.rowSub}>@{item.username}</Text>
            </View>
            {sent ? (
              <View style={styles.sentBadge}>
                <Ionicons name="checkmark-circle" size={14} color={GREEN} />
                <Text style={styles.sentBadgeText}>Sent</Text>
              </View>
            ) : (
              <TouchableOpacity style={styles.addBtn} onPress={() => handleSendRequest(item)} activeOpacity={0.8}>
                <Ionicons name="person-add-outline" size={13} color={TEXT} />
                <Text style={styles.addBtnText}>Add</Text>
              </TouchableOpacity>
            )}
          </View>
        );
      })}
    </ScrollView>
  );

  // ─── Render ───────────────────────────────────────────────────────────────

  const TABS = [
    { key: 'friends',  label: 'Friends',    badge: 0 },
    { key: 'requests', label: 'Requests',   badge: pendingReceived.length },
    { key: 'add',      label: 'Add People', badge: 0 },
  ];

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={10} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={26} color={TEXT} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>People</Text>
        <View style={{ width: 36 }} />
      </View>

      <View style={styles.tabBar}>
        {TABS.map((t) => (
          <TouchableOpacity key={t.key} style={styles.tabItem} onPress={() => setTab(t.key)} activeOpacity={0.8}>
            <View style={styles.tabInner}>
              <Text style={[styles.tabLabel, tab === t.key && styles.tabLabelActive]}>{t.label}</Text>
              {t.badge > 0 && <View style={styles.tabBadge}><Text style={styles.tabBadgeText}>{t.badge}</Text></View>}
            </View>
            {tab === t.key && <View style={styles.tabUnderline} />}
          </TouchableOpacity>
        ))}
      </View>

      <View style={{ flex: 1 }}>
        {tab === 'friends'  && renderFriendsTab()}
        {tab === 'requests' && renderRequestsTab()}
        {tab === 'add'      && renderAddTab()}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: BG },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  backBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, color: TEXT, fontSize: 26, fontWeight: '700', textAlign: 'center', marginRight: 36 },

  tabBar: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: BORDER },
  tabItem: { flex: 1, alignItems: 'center', paddingBottom: 12 },
  tabInner: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 10 },
  tabLabel: { color: MUTED, fontSize: 13, fontWeight: '500' },
  tabLabelActive: { color: TEXT, fontWeight: '700' },
  tabUnderline: { height: 2, width: '50%', backgroundColor: PRIMARY, borderRadius: 2 },
  tabBadge: {
    backgroundColor: PRIMARY, borderRadius: 10, minWidth: 18, height: 18,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4,
  },
  tabBadgeText: { color: TEXT, fontSize: 10, fontWeight: '700' },

  storiesSection: { paddingTop: 20, paddingBottom: 12 },
  storiesScroll: { paddingHorizontal: 16, gap: 16 },
  storyItem: { alignItems: 'center', gap: 6 },
  storyRing: { width: 64, height: 64, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  storyInner: { width: 58, height: 58, borderRadius: 17, backgroundColor: '#1A1A1A', alignItems: 'center', justifyContent: 'center' },
  storyEmoji: { fontSize: 26 },
  storyName: { color: TEXT2, fontSize: 12, maxWidth: 64 },

  avatarWrap: {
    backgroundColor: `${PRIMARY}22`,
    borderWidth: 1.5,
    borderColor: `${PRIMARY}55`,
    alignItems: 'center',
    justifyContent: 'center',
  },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: BORDER,
  },
  rowInfo: { flex: 1, marginLeft: 12 },
  rowName: { color: TEXT, fontSize: 15, fontWeight: '600' },
  rowSub: { color: MUTED, fontSize: 13, marginTop: 2 },

  msgBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    borderWidth: 1, borderColor: PRIMARY, borderRadius: 10,
    paddingHorizontal: 10, paddingVertical: 7,
  },
  msgBtnText: { color: PRIMARY, fontSize: 12, fontWeight: '700' },

  acceptBtn: {
    width: 36, height: 36, borderRadius: 10,
    backgroundColor: `${GREEN}18`, borderWidth: 1, borderColor: `${GREEN}55`,
    alignItems: 'center', justifyContent: 'center', marginLeft: 6,
  },
  rejectBtn: { backgroundColor: '#EF444418', borderColor: '#EF444455' },

  pendingBadge: {
    backgroundColor: '#F59E0B18', borderWidth: 1, borderColor: '#F59E0B55',
    borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4,
  },
  pendingText: { color: '#F59E0B', fontSize: 12, fontWeight: '600' },

  sentBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: `${GREEN}18`, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 5,
  },
  sentBadgeText: { color: GREEN, fontSize: 12, fontWeight: '600' },

  addBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: PRIMARY, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 7,
  },
  addBtnText: { color: TEXT, fontSize: 12, fontWeight: '700' },

  sectionLabel: {
    color: MUTED, fontSize: 11, fontWeight: '700', letterSpacing: 0.8,
    marginLeft: 20, marginTop: 20, marginBottom: 4,
  },

  emptyBox: { alignItems: 'center', marginTop: 60, paddingHorizontal: 40 },
  emptyIconWrap: {
    width: 80, height: 80, borderRadius: 24,
    backgroundColor: `${PRIMARY}15`, alignItems: 'center', justifyContent: 'center', marginBottom: 16,
  },
  emptyTitle: { color: TEXT, fontSize: 18, fontWeight: '700', marginBottom: 6 },
  emptySub: { color: MUTED, fontSize: 14, textAlign: 'center', lineHeight: 20 },
  primaryBtn: {
    marginTop: 20, backgroundColor: PRIMARY, borderRadius: 14,
    paddingHorizontal: 28, paddingVertical: 12,
  },
  primaryBtnText: { color: TEXT, fontSize: 15, fontWeight: '700' },

  codeCard: {
    margin: 16, marginTop: 20, borderRadius: 18, padding: 22,
    overflow: 'hidden', borderWidth: 1, borderColor: '#2A1A4A',
  },
  codeCardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 },
  codeCardLabel: { color: TEXT2, fontSize: 13 },
  codeCardName: { color: TEXT, fontSize: 18, fontWeight: '700', marginTop: 2 },
  codeValue: { color: PRIMARY, fontSize: 28, fontWeight: '800', letterSpacing: 3, marginBottom: 16, textAlign: 'center' },
  codeActions: { flexDirection: 'row', gap: 10 },
  codeActionBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    backgroundColor: `${PRIMARY}18`, borderWidth: 1, borderColor: `${PRIMARY}44`,
    borderRadius: 12, paddingVertical: 12,
  },
  codeActionBtnPrimary: { backgroundColor: PRIMARY, borderColor: PRIMARY },
  codeActionText: { fontSize: 14, fontWeight: '700' },

  searchModeToggle: {
    flexDirection: 'row', marginHorizontal: 16, marginTop: 8,
    backgroundColor: CARD, borderRadius: 12, padding: 4, borderWidth: 1, borderColor: BORDER,
  },
  modeBtn: { flex: 1, paddingVertical: 8, borderRadius: 10, alignItems: 'center' },
  modeBtnActive: { backgroundColor: PRIMARY },
  modeBtnText: { color: MUTED, fontSize: 13, fontWeight: '600' },
  modeBtnTextActive: { color: TEXT },
  searchBox: {
    flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: CARD,
    borderRadius: 14, marginHorizontal: 16, marginTop: 10,
    paddingHorizontal: 14, paddingVertical: 12, borderWidth: 1, borderColor: BORDER,
  },
  searchInput: { flex: 1, color: TEXT, fontSize: 15 },
});

