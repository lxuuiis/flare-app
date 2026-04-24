import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  ScrollView,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  ActivityIndicator,
  Clipboard,
  Alert,
  Modal,
  Pressable,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useChat } from '../../context/ChatContext';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../utils/api';
import SpotShareCard from '../../components/SpotShareCard';
import PrivacyBanner, { usePrivacyBanner } from '../../components/PrivacyBanner';

const BG      = '#06060B';
const CARD    = '#0C0C16';
const CARD2   = '#12121F';
const BORDER  = 'rgba(255,255,255,0.07)';
const BORDER2 = 'rgba(255,255,255,0.12)';
const PRIMARY = '#7C3AED';
const ACCENT  = '#7C3AED';
const TEXT    = '#FFFFFF';
const TEXT2   = '#A1A1B5';
const MUTED   = '#4B4B6A';
const SURFACE = '#0D0D1A';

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
function InitialsAvatar({ name, size = 40 }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: avatarColor(name), alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#fff', fontWeight: '800', fontSize: size * 0.35 }}>{initials(name)}</Text>
    </View>
  );
}

function timeStr(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const diff = Date.now() - d;
  if (diff < 60_000) return 'now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m`;
  if (diff < 86_400_000) return d.toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit', hour12: true });
  return d.toLocaleDateString('en', { month: 'short', day: 'numeric' });
}

function QuotedPreview({ message }) {
  if (!message) return null;
  return (
    <View style={styles.quoted}>
      <View style={styles.quotedAccent} />
      <View style={{ flex: 1 }}>
        <Text style={styles.quotedName} numberOfLines={1}>{message.sender_name ?? 'User'}</Text>
        <Text style={styles.quotedText} numberOfLines={2}>{message.content ?? 'Spot'}</Text>
      </View>
    </View>
  );
}

function Bubble({ msg, isOwn, showSender, replySource, onLongPress, router }) {
  return (
    <TouchableWithoutFeedback onLongPress={() => onLongPress(msg)}>
      <View style={[styles.msgRow, isOwn ? styles.msgRowOwn : styles.msgRowOther]}>
        {!isOwn && (
          <View style={[styles.msgAvatar, { opacity: showSender ? 1 : 0 }]}>
            <Text style={{ fontSize: 16 }}>{msg.sender_emoji ?? '🔥'}</Text>
          </View>
        )}
        <View style={[styles.bubbleWrap, isOwn && styles.bubbleWrapOwn]}>
          {!isOwn && showSender && (
            <Text style={styles.senderName}>{msg.sender_name ?? 'Unknown'}</Text>
          )}
          {replySource && <QuotedPreview message={replySource} />}
          <View style={[styles.bubble, isOwn ? styles.bubbleOwn : styles.bubbleOther]}>
            {msg.shared_spot_id
              ? <SpotShareCard spotId={msg.shared_spot_id} />
              : null}
            {!!msg.content && <Text style={styles.bubbleText}>{msg.content}</Text>}
          </View>
          <Text style={[styles.ts, isOwn && styles.tsOwn]}>{timeStr(msg.created_at ?? msg.createdAt)}</Text>
        </View>
      </View>
    </TouchableWithoutFeedback>
  );
}

export default function GroupChatScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const { user } = useAuth();
  const { groups, messages, fetchMessages, sendMessage, fetchGroups } = useChat();
  const privacy = usePrivacyBanner();

  const [input, setInput]           = useState('');
  const [replyTo, setReplyTo]       = useState(null);
  const [sending, setSending]       = useState(false);
  const [ctxMsg, setCtxMsg]         = useState(null);
  const [showSettings, setShowSettings] = useState(false);
  const intervalRef = useRef(null);

  // Settings state
  const [members, setMembers]           = useState([]);
  const [editName, setEditName]         = useState('');
  const [editEmoji, setEditEmoji]       = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [addSearch, setAddSearch]       = useState('');
  const [addResults, setAddResults]     = useState([]);
  const [addSearching, setAddSearching] = useState(false);
  const addDebounce = useRef(null);

  const group = groups.find(g => String(g.id) === String(id));
  const msgs  = messages[id] ?? [];
  const msgMap = {};
  msgs.forEach(m => { msgMap[m.id] = m; });
  const isOwner = group && String(group.owner_id) === String(user?.id);

  const load = useCallback(() => { fetchMessages(id).catch(() => {}); }, [id, fetchMessages]);

  useEffect(() => {
    load();
    intervalRef.current = setInterval(load, 5000);
    return () => clearInterval(intervalRef.current);
  }, [load]);

  // Load group details when settings opens
  const loadSettings = useCallback(async () => {
    try {
      const data = await apiFetch(`/groups/${id}`);
      setMembers(data.members ?? []);
      setEditName(data.group?.name ?? group?.name ?? '');
      setEditEmoji(data.group?.avatar_emoji ?? group?.avatar_emoji ?? '👥');
    } catch {}
  }, [id, group]);

  useEffect(() => {
    if (showSettings) loadSettings();
  }, [showSettings, loadSettings]);

  // Debounced friend search for adding members
  useEffect(() => {
    if (!addSearch.trim()) { setAddResults([]); return; }
    clearTimeout(addDebounce.current);
    addDebounce.current = setTimeout(async () => {
      setAddSearching(true);
      try {
        const data = await apiFetch(`/friends/search?q=${encodeURIComponent(addSearch.trim())}`);
        const all = Array.isArray(data) ? data : data.users ?? [];
        const memberIds = new Set(members.map(m => String(m.user_id)));
        setAddResults(all.filter(u => !memberIds.has(String(u.id))));
      } catch { setAddResults([]); }
      finally { setAddSearching(false); }
    }, 400);
    return () => clearTimeout(addDebounce.current);
  }, [addSearch, members]);

  const handleSaveSettings = async () => {
    if (!editName.trim()) return;
    setSavingSettings(true);
    try {
      await apiFetch(`/groups/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: editName.trim(), avatar_emoji: editEmoji }),
      });
      await fetchGroups();
    } catch (e) { Alert.alert('Fehler', e?.message ?? 'Speichern fehlgeschlagen.'); }
    finally { setSavingSettings(false); }
  };

  const handleAddMember = async (targetUser) => {
    try {
      await apiFetch(`/groups/${id}/members`, {
        method: 'POST',
        body: JSON.stringify({ user_id: targetUser.id }),
      });
      setAddSearch('');
      setAddResults([]);
      loadSettings();
    } catch (e) { Alert.alert('Fehler', e?.message ?? 'Hinzufügen fehlgeschlagen.'); }
  };

  const handleRemoveMember = (member) => {
    Alert.alert(
      `${member.display_name ?? member.username} entfernen?`,
      'Diese Person wird aus der Gruppe entfernt.',
      [
        { text: 'Abbrechen', style: 'cancel' },
        { text: 'Entfernen', style: 'destructive', onPress: async () => {
          try {
            await apiFetch(`/groups/${id}/members/${member.user_id}`, { method: 'DELETE' });
            loadSettings();
          } catch (e) { Alert.alert('Fehler', e?.message ?? 'Entfernen fehlgeschlagen.'); }
        }},
      ]
    );
  };

  const handleDeleteGroup = () => {
    Alert.alert(
      'Gruppe löschen?',
      'Diese Aktion kann nicht rückgängig gemacht werden.',
      [
        { text: 'Abbrechen', style: 'cancel' },
        { text: 'Löschen', style: 'destructive', onPress: async () => {
          try {
            await apiFetch(`/groups/${id}`, { method: 'DELETE' });
            await fetchGroups();
            router.back();
          } catch (e) { Alert.alert('Fehler', e?.message ?? 'Löschen fehlgeschlagen.'); }
        }},
      ]
    );
  };

  const handleSend = async () => {
    const text = input.trim();
    if (!text || sending) return;
    setSending(true);
    try {
      await sendMessage({ group_id: id, content: text, ...(replyTo ? { reply_to_id: replyTo.id } : {}) });
      setInput('');
      setReplyTo(null);
    } finally { setSending(false); }
  };

  const ctxActions = [
    { label: 'Antworten', icon: 'return-up-back-outline', action: () => { setReplyTo(ctxMsg); setCtxMsg(null); } },
    { label: 'Kopieren',  icon: 'copy-outline', action: () => { Clipboard.setString(ctxMsg?.content ?? ''); setCtxMsg(null); } },
    { label: 'Abbrechen', icon: 'close-outline', action: () => setCtxMsg(null), muted: true },
  ];

  const groupName    = group?.name ?? 'Group';
  const groupEmoji   = group?.avatar_emoji ?? '👥';
  const memberCount  = group?.member_count ?? '';

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <PrivacyBanner visible={privacy.visible} onDismiss={privacy.dismiss} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={10} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={26} color={TEXT} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.headerCenter} activeOpacity={0.8}>
          <View style={{ position: 'relative' }}>
            <InitialsAvatar name={groupName} size={40} />
          </View>
          <View>
            <Text style={styles.headerName} numberOfLines={1}>{groupName}</Text>
            {memberCount ? <Text style={styles.headerSub}>{memberCount} members</Text> : null}
          </View>
        </TouchableOpacity>
        <TouchableOpacity hitSlop={10} style={styles.backBtn} onPress={() => setShowSettings(true)}>
          <Ionicons name="ellipsis-horizontal" size={22} color={TEXT} />
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={0}>
        <FlatList
          data={[...msgs].reverse()}
          keyExtractor={item => String(item.id)}
          inverted
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.msgList}
          renderItem={({ item, index }) => {
            const reversedMsgs = [...msgs].reverse();
            const isOwn = String(item.sender_id) === String(user?.id);
            const prev  = reversedMsgs[index + 1];
            const showSender = !isOwn && (!prev || String(prev.sender_id) !== String(item.sender_id));
            return (
              <Bubble
                msg={item}
                isOwn={isOwn}
                showSender={showSender}
                replySource={item.reply_to_id ? msgMap[item.reply_to_id] : null}
                onLongPress={setCtxMsg}
                router={router}
              />
            );
          }}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={{ fontSize: 48, marginBottom: 12 }}>{groupEmoji}</Text>
              <Text style={styles.emptyTitle}>{groupName}</Text>
              <Text style={styles.emptySub}>No messages yet — say something!</Text>
            </View>
          }
        />

        {replyTo && (
          <View style={styles.replyBar}>
            <Ionicons name="return-up-back" size={16} color={PRIMARY} style={{ marginRight: 8 }} />
            <View style={{ flex: 1 }}>
              <Text style={styles.replyName}>{replyTo.sender_name ?? 'Message'}</Text>
              <Text style={styles.replyPreview} numberOfLines={1}>{replyTo.content}</Text>
            </View>
            <TouchableOpacity onPress={() => setReplyTo(null)} hitSlop={8}>
              <Ionicons name="close" size={18} color={MUTED} />
            </TouchableOpacity>
          </View>
        )}

        <SafeAreaView edges={['bottom']} style={{ backgroundColor: BG }}>
          <View style={styles.inputBar}>
            <TextInput
              style={styles.textInput}
              value={input}
              onChangeText={setInput}
              placeholder={`Message ${groupName}…`}
              placeholderTextColor={MUTED}
              multiline
              maxHeight={100}
            />
            <TouchableOpacity
              style={[styles.sendBtn, (!input.trim() || sending) && styles.sendBtnOff]}
              onPress={handleSend}
              disabled={!input.trim() || sending}
              activeOpacity={0.85}
            >
              {sending
                ? <ActivityIndicator size="small" color={TEXT} />
                : <Ionicons name="arrow-up" size={18} color={TEXT} />}
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </KeyboardAvoidingView>

      {/* Context menu */}
      <Modal visible={!!ctxMsg} transparent animationType="fade" onRequestClose={() => setCtxMsg(null)}>
        <Pressable style={styles.ctxOverlay} onPress={() => setCtxMsg(null)}>
          <View style={styles.ctxSheet}>
            {ctxMsg?.content ? (
              <Text style={styles.ctxPreview} numberOfLines={3}>{ctxMsg.content}</Text>
            ) : null}
            {ctxActions.map((a) => (
              <TouchableOpacity key={a.label} style={styles.ctxItem} onPress={a.action} activeOpacity={0.7}>
                <Ionicons name={a.icon} size={20} color={a.muted ? MUTED : TEXT} />
                <Text style={[styles.ctxLabel, a.muted && { color: MUTED }]}>{a.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </Pressable>
      </Modal>

      {/* ── Group Settings Modal ── */}
      <Modal visible={showSettings} transparent animationType="slide" onRequestClose={() => setShowSettings(false)}>
        <Pressable style={styles.settingsOverlay} onPress={() => setShowSettings(false)}>
          <Pressable style={styles.settingsSheet}>
            <View style={styles.sheetHandle} />

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>
              {/* Title */}
              <Text style={styles.settingsTitle}>Gruppeneinstellungen</Text>

              {/* Emoji picker */}
              <Text style={styles.settingsLabel}>ICON</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 16 }}>
                <View style={styles.emojiRow}>
                  {['👥','🔥','✨','🎯','🌊','🎨','🎉','⚡','🦋','🏆','🎵','🍕'].map(e => (
                    <TouchableOpacity key={e} style={[styles.emojiBtn, editEmoji === e && styles.emojiBtnActive]}
                      onPress={() => setEditEmoji(e)} activeOpacity={0.8}>
                      <Text style={{ fontSize: 22 }}>{e}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </ScrollView>

              {/* Name */}
              <Text style={styles.settingsLabel}>GRUPPENNAME</Text>
              <TextInput
                style={styles.settingsInput}
                value={editName}
                onChangeText={setEditName}
                placeholder="Gruppenname…"
                placeholderTextColor={MUTED}
                maxLength={50}
              />

              {isOwner && (
                <TouchableOpacity
                  style={[styles.saveBtn, savingSettings && { opacity: 0.6 }]}
                  onPress={handleSaveSettings}
                  disabled={savingSettings}
                  activeOpacity={0.85}
                >
                  {savingSettings
                    ? <ActivityIndicator color={TEXT} size="small" />
                    : <Text style={styles.saveBtnText}>Speichern</Text>}
                </TouchableOpacity>
              )}

              {/* Members */}
              <Text style={[styles.settingsLabel, { marginTop: 24 }]}>MITGLIEDER ({members.length})</Text>
              {members.map(m => (
                <View key={m.id} style={styles.memberRow}>
                  <View style={styles.memberAvatar}>
                    <Text style={{ fontSize: 18 }}>{m.avatar_emoji ?? '🔥'}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.memberName}>{m.display_name ?? m.username}</Text>
                    <Text style={styles.memberRole}>{m.role === 'owner' ? 'Ersteller' : 'Mitglied'}</Text>
                  </View>
                  {isOwner && m.role !== 'owner' && (
                    <TouchableOpacity onPress={() => handleRemoveMember(m)} hitSlop={8}>
                      <Ionicons name="close-circle-outline" size={22} color="#EF4444" />
                    </TouchableOpacity>
                  )}
                </View>
              ))}

              {/* Add members */}
              {isOwner && (
                <>
                  <Text style={[styles.settingsLabel, { marginTop: 24 }]}>PERSON HINZUFÜGEN</Text>
                  <View style={styles.settingsSearchBox}>
                    <Ionicons name="search-outline" size={16} color={MUTED} />
                    <TextInput
                      style={styles.settingsSearchInput}
                      placeholder="Freund suchen…"
                      placeholderTextColor={MUTED}
                      value={addSearch}
                      onChangeText={setAddSearch}
                      autoCapitalize="none"
                      autoCorrect={false}
                    />
                    {addSearching && <ActivityIndicator size="small" color={PRIMARY} />}
                  </View>
                  {addResults.map(u => (
                    <View key={u.id} style={styles.memberRow}>
                      <View style={styles.memberAvatar}>
                        <Text style={{ fontSize: 18 }}>{u.avatar_emoji ?? '🔥'}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.memberName}>{u.display_name ?? u.username}</Text>
                        <Text style={styles.memberRole}>@{u.username}</Text>
                      </View>
                      <TouchableOpacity style={styles.addBtn} onPress={() => handleAddMember(u)} activeOpacity={0.8}>
                        <Ionicons name="person-add-outline" size={14} color={TEXT} />
                        <Text style={styles.addBtnText}>Hinzufügen</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </>
              )}

              {/* Danger zone */}
              {isOwner && (
                <>
                  <View style={styles.divider} />
                  <TouchableOpacity style={styles.dangerBtn} onPress={handleDeleteGroup} activeOpacity={0.8}>
                    <Ionicons name="trash-outline" size={18} color="#EF4444" />
                    <Text style={styles.dangerText}>Gruppe löschen</Text>
                  </TouchableOpacity>
                </>
              )}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: BG },

  header: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 8, paddingVertical: 10,
    borderBottomWidth: 1, borderBottomColor: BORDER,
  },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  headerCenter: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 4 },
  headerName: { color: TEXT, fontSize: 16, fontWeight: '700' },
  headerSub: { color: MUTED, fontSize: 12, marginTop: 1 },

  msgList: { paddingHorizontal: 14, paddingVertical: 12, flexGrow: 1 },
  msgRow: { flexDirection: 'row', alignItems: 'flex-end', marginBottom: 4, maxWidth: '85%' },
  msgRowOwn: { alignSelf: 'flex-end', flexDirection: 'row-reverse' },
  msgRowOther: { alignSelf: 'flex-start' },
  msgAvatar: { width: 30, height: 30, borderRadius: 15, backgroundColor: `${PRIMARY}22`, alignItems: 'center', justifyContent: 'center', marginRight: 6, marginBottom: 18 },
  bubbleWrap: { flex: 1, alignItems: 'flex-start' },
  bubbleWrapOwn: { alignItems: 'flex-end' },
  senderName: { color: PRIMARY, fontSize: 11, fontWeight: '600', marginLeft: 3, marginBottom: 3 },
  bubble: { paddingHorizontal: 14, paddingVertical: 10, maxWidth: '100%' },
  bubbleOwn: { backgroundColor: PRIMARY, borderTopLeftRadius: 18, borderTopRightRadius: 18, borderBottomLeftRadius: 18, borderBottomRightRadius: 4 },
  bubbleOther: { backgroundColor: CARD2, borderTopLeftRadius: 18, borderTopRightRadius: 18, borderBottomLeftRadius: 4, borderBottomRightRadius: 18, borderWidth: 1, borderColor: BORDER },
  bubbleText: { color: TEXT, fontSize: 15, lineHeight: 21 },
  ts: { color: MUTED, fontSize: 10, marginTop: 3, marginLeft: 4 },
  tsOwn: { marginLeft: 0, marginRight: 4 },

  quoted: { flexDirection: 'row', backgroundColor: 'rgba(0,0,0,0.25)', borderRadius: 10, padding: 7, marginBottom: 5, marginHorizontal: 3 },
  quotedAccent: { width: 3, borderRadius: 2, backgroundColor: PRIMARY, marginRight: 8 },
  quotedName: { color: PRIMARY, fontSize: 11, fontWeight: '600', marginBottom: 2 },
  quotedText: { color: MUTED, fontSize: 12, lineHeight: 16 },

  replyBar: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: CARD, borderTopWidth: 1, borderTopColor: BORDER,
    paddingHorizontal: 16, paddingVertical: 10,
  },
  replyName: { color: PRIMARY, fontSize: 11, fontWeight: '600' },
  replyPreview: { color: MUTED, fontSize: 12 },

  inputBar: {
    flexDirection: 'row', alignItems: 'flex-end', gap: 10,
    paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12,
    borderTopWidth: 1, borderTopColor: BORDER, backgroundColor: BG,
  },
  textInput: {
    flex: 1, backgroundColor: SURFACE, color: TEXT,
    borderRadius: 22, paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 10 : 8,
    paddingBottom: Platform.OS === 'ios' ? 10 : 8,
    fontSize: 14, lineHeight: 20, minHeight: 44,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)',
  },
  sendBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: PRIMARY, alignItems: 'center', justifyContent: 'center', shadowColor: PRIMARY, shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.5, shadowRadius: 8, elevation: 4 },
  sendBtnOff: { backgroundColor: '#1A1A2E', shadowOpacity: 0 },

  emptyBox: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 80 },
  emptyTitle: { color: TEXT, fontSize: 18, fontWeight: '700', marginBottom: 6 },
  emptySub: { color: MUTED, fontSize: 14 },

  ctxOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  ctxSheet: { backgroundColor: '#181818', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 32 },
  ctxPreview: { color: MUTED, fontSize: 13, marginBottom: 16, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: BORDER },
  ctxItem: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
  ctxLabel: { color: TEXT, fontSize: 16 },

  // Settings modal
  settingsOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'flex-end' },
  settingsSheet: { backgroundColor: '#141414', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, maxHeight: '88%' },
  sheetHandle: { width: 40, height: 4, backgroundColor: '#444', borderRadius: 2, alignSelf: 'center', marginBottom: 20 },
  settingsTitle: { color: TEXT, fontSize: 20, fontWeight: '700', marginBottom: 20 },
  settingsLabel: { color: MUTED, fontSize: 11, fontWeight: '700', letterSpacing: 0.8, marginBottom: 10 },
  emojiRow: { flexDirection: 'row', gap: 8 },
  emojiBtn: { width: 46, height: 46, borderRadius: 12, backgroundColor: CARD, borderWidth: 1, borderColor: BORDER, alignItems: 'center', justifyContent: 'center' },
  emojiBtnActive: { backgroundColor: `${PRIMARY}22`, borderColor: PRIMARY },
  settingsInput: { backgroundColor: CARD, color: TEXT, borderRadius: 14, borderWidth: 1, borderColor: BORDER, paddingHorizontal: 16, paddingVertical: 13, fontSize: 15, marginBottom: 14 },
  saveBtn: { backgroundColor: PRIMARY, borderRadius: 14, paddingVertical: 13, alignItems: 'center' },
  saveBtnText: { color: TEXT, fontWeight: '700', fontSize: 15 },
  memberRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: BORDER },
  memberAvatar: { width: 38, height: 38, borderRadius: 12, backgroundColor: `${PRIMARY}22`, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  memberName: { color: TEXT, fontSize: 14, fontWeight: '600' },
  memberRole: { color: MUTED, fontSize: 12, marginTop: 1 },
  settingsSearchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: CARD, borderRadius: 12, borderWidth: 1, borderColor: BORDER, paddingHorizontal: 14, paddingVertical: 10, marginBottom: 8 },
  settingsSearchInput: { flex: 1, color: TEXT, fontSize: 14 },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: PRIMARY, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 7 },
  addBtnText: { color: TEXT, fontSize: 12, fontWeight: '700' },
  divider: { height: 1, backgroundColor: BORDER, marginVertical: 20 },
  dangerBtn: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#EF444415', borderRadius: 14, borderWidth: 1, borderColor: '#EF444433', padding: 14 },
  dangerText: { color: '#EF4444', fontSize: 15, fontWeight: '600' },
});
