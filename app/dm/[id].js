import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Clipboard,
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
  const now = new Date();
  const diff = now - d;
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

function Bubble({ msg, isOwn, prevIsOwn, replySource, onLongPress, router }) {
  const showAvatar = !isOwn && !prevIsOwn;
  return (
    <TouchableWithoutFeedback onLongPress={() => onLongPress(msg)}>
      <View style={[styles.msgRow, isOwn ? styles.msgRowOwn : styles.msgRowOther]}>
        {!isOwn && (
          <View style={[styles.msgAvatar, { opacity: showAvatar ? 1 : 0 }]}>
            <Text style={{ fontSize: 18 }}>{msg.sender_emoji ?? '🔥'}</Text>
          </View>
        )}
        <View style={[styles.bubbleWrap, isOwn && styles.bubbleWrapOwn]}>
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

export default function DMScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const { user } = useAuth();
  const { dmMessages, fetchDMs, sendMessage } = useChat();
  const privacy = usePrivacyBanner();

  const [otherUser, setOtherUser]   = useState(null);
  const [input, setInput]           = useState('');
  const [replyTo, setReplyTo]       = useState(null);
  const [sending, setSending]       = useState(false);
  const [ctxMsg, setCtxMsg]         = useState(null);
  const intervalRef = useRef(null);
  const listRef = useRef(null);

  const msgs = dmMessages[id] ?? [];
  const msgMap = {};
  msgs.forEach(m => { msgMap[m.id] = m; });

  useEffect(() => {
    apiFetch(`/users/${id}`).then(d => setOtherUser(d.user ?? d)).catch(() => {});
  }, [id]);

  const load = useCallback(() => { fetchDMs(id).catch(() => {}); }, [id, fetchDMs]);

  useEffect(() => {
    load();
    intervalRef.current = setInterval(load, 5000);
    return () => clearInterval(intervalRef.current);
  }, [load]);

  const handleSend = async () => {
    const text = input.trim();
    if (!text || sending) return;
    setSending(true);
    try {
      await sendMessage({ receiver_id: id, content: text, ...(replyTo ? { reply_to_id: replyTo.id } : {}) });
      setInput('');
      setReplyTo(null);
    } finally { setSending(false); }
  };

  const handleLongPress = (msg) => setCtxMsg(msg);

  const ctxActions = [
    { label: 'Reply', icon: 'return-up-back-outline', action: () => { setReplyTo(ctxMsg); setCtxMsg(null); } },
    { label: 'Copy', icon: 'copy-outline', action: () => { Clipboard.setString(ctxMsg?.content ?? ''); setCtxMsg(null); } },
    { label: 'Cancel', icon: 'close-outline', action: () => setCtxMsg(null), muted: true },
  ];

  const displayName = otherUser?.display_name ?? otherUser?.username ?? 'Direct Message';

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <PrivacyBanner visible={privacy.visible} onDismiss={privacy.dismiss} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={10} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={26} color={TEXT} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.headerCenter} activeOpacity={0.8} onPress={() => router.push('/user/' + id)}>
          <View style={{ position: 'relative' }}>
            <InitialsAvatar name={displayName} size={40} />
            <View style={{ position: 'absolute', bottom: 0, right: 0, width: 11, height: 11, borderRadius: 5.5, backgroundColor: '#10B981', borderWidth: 2, borderColor: BG }} />
          </View>
          <View>
            <Text style={styles.headerName} numberOfLines={1}>{displayName}</Text>
            <Text style={styles.headerStatus}>online</Text>
          </View>
        </TouchableOpacity>
        <TouchableOpacity hitSlop={10} style={styles.backBtn}>
          <Ionicons name="ellipsis-horizontal" size={22} color={MUTED} />
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={0}>
        <FlatList
          ref={listRef}
          data={[...msgs].reverse()}
          keyExtractor={item => String(item.id)}
          inverted
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.msgList}
          renderItem={({ item, index }) => {
            const reversedMsgs = [...msgs].reverse();
            const isOwn = String(item.sender_id) === String(user?.id);
            const prev = reversedMsgs[index + 1];
            const prevIsOwn = prev ? String(prev.sender_id) === String(user?.id) : true;
            return (
              <Bubble
                msg={item}
                isOwn={isOwn}
                prevIsOwn={prevIsOwn}
                replySource={item.reply_to_id ? msgMap[item.reply_to_id] : null}
                onLongPress={handleLongPress}
                router={router}
              />
            );
          }}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={{ fontSize: 48, marginBottom: 12 }}>👋</Text>
              <Text style={styles.emptyTitle}>Say hi to {displayName}!</Text>
              <Text style={styles.emptySub}>Start a conversation below</Text>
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
              placeholder={`Message ${displayName}…`}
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
  headerStatus: { color: '#10B981', fontSize: 12, marginTop: 1 },

  msgList: { paddingHorizontal: 14, paddingVertical: 12, flexGrow: 1 },
  msgRow: { flexDirection: 'row', alignItems: 'flex-end', marginBottom: 4, maxWidth: '85%' },
  msgRowOwn: { alignSelf: 'flex-end', flexDirection: 'row-reverse' },
  msgRowOther: { alignSelf: 'flex-start' },
  msgAvatar: { width: 30, height: 30, borderRadius: 15, backgroundColor: `${PRIMARY}22`, alignItems: 'center', justifyContent: 'center', marginRight: 6, marginBottom: 16 },
  bubbleWrap: { flex: 1, alignItems: 'flex-start' },
  bubbleWrapOwn: { alignItems: 'flex-end' },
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
    borderTopWidth: 1, borderTopColor: BORDER,
    backgroundColor: BG,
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
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
