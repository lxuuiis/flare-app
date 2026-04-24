import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
  Animated,
  Modal,
  Vibration,
} from 'react-native';
import { Video, ResizeMode } from 'expo-av';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { useSpots } from '../../context/SpotsContext';
import { apiFetch } from '../../utils/api';

// ─── Helpers ────────────────────────────────────────────────────────────────

function timeAgo(dateStr) {
  if (!dateStr) return '';
  const seconds = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

// Render @mentions as bold purple inline text
function renderMentions(text) {
  if (!text) return null;
  const parts = text.split(/(@\w+)/g);
  return parts.map((part, i) =>
    /^@\w+$/.test(part)
      ? <Text key={i} style={{ color: '#8B5CF6', fontWeight: '700' }}>{part}</Text>
      : <Text key={i}>{part}</Text>
  );
}

const MOOD_TAG_CONFIG = {
  vibes: { label: 'Vibes only 🌙', color: '#A855F7' },
  must_go: { label: 'Must go 🚀', color: '#FF5C00' },
  hidden_gem: { label: 'Hidden gem 🤫', color: '#10B981' },
  late_night: { label: 'Late night 🦉', color: '#6366F1' },
  overhyped: { label: 'Overhyped 🙄', color: '#EF4444' },
};

// ─── Comment component ───────────────────────────────────────────────────────

function CommentItem({ comment, onReply, isReply = false }) {
  const router = useRouter();
  const [liked, setLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(comment.like_count ?? 0);

  function handleLike() {
    setLiked(prev => !prev);
    setLikeCount(prev => (liked ? prev - 1 : prev + 1));
  }

  return (
    <View style={[styles.commentItem, isReply && styles.commentReply]}>
      <View style={styles.commentAvatar}>
        <Text style={styles.commentAvatarText}>
          {comment.avatar_emoji || comment.display_name?.[0] || '?'}
        </Text>
      </View>
      <View style={styles.commentBody}>
        <View style={styles.commentHeader}>
          <TouchableOpacity
            onPress={() => {
              if (comment.user_id && comment.username !== 'anonymous') {
                router.push(`/user/${comment.user_id}`);
              }
            }}
            disabled={!comment.user_id || comment.username === 'anonymous'}
          >
            <Text style={styles.commentAuthor}>{comment.display_name}</Text>
          </TouchableOpacity>
          <Text style={styles.commentTime}>{timeAgo(comment.created_at)}</Text>
        </View>
        <Text style={styles.commentContent}>{renderMentions(comment.content)}</Text>
        <View style={styles.commentActions}>
          <TouchableOpacity style={styles.commentAction} onPress={handleLike}>
            <Ionicons
              name={liked ? 'heart' : 'heart-outline'}
              size={14}
              color={liked ? '#EC4899' : '#9CA3AF'}
            />
            {likeCount > 0 && (
              <Text style={styles.commentActionText}>{likeCount}</Text>
            )}
          </TouchableOpacity>
          {!isReply && (
            <TouchableOpacity
              style={styles.commentAction}
              onPress={() => onReply({ id: comment.id, username: comment.username })}
            >
              <Ionicons name="chatbubble-outline" size={14} color="#9CA3AF" />
              <Text style={styles.commentActionText}>Reply</Text>
            </TouchableOpacity>
          )}
        </View>
        {comment.replies && comment.replies.length > 0 && (
          <View style={styles.repliesContainer}>
            {comment.replies.map(reply => (
              <CommentItem key={reply.id} comment={reply} onReply={onReply} isReply />
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

// ─── Spotted Item component ──────────────────────────────────────────────────

function SpottedItem({ item, onPress }) {
  const [liked, setLiked] = useState(item.liked ?? false);
  const [likeCount, setLikeCount] = useState(item.like_count ?? 0);
  const scaleAnim = useRef(new Animated.Value(1)).current;

  async function handleLike() {
    const wasLiked = liked;
    Animated.sequence([
      Animated.timing(scaleAnim, { toValue: 1.3, duration: 80, useNativeDriver: true }),
      Animated.timing(scaleAnim, { toValue: 1, duration: 80, useNativeDriver: true }),
    ]).start();
    setLiked(!wasLiked);
    setLikeCount(prev => (wasLiked ? prev - 1 : prev + 1));
    try {
      await apiFetch(`/spots/${item.id}/like`, { method: 'POST' });
    } catch {
      setLiked(wasLiked);
      setLikeCount(prev => (wasLiked ? prev + 1 : prev - 1));
    }
  }

  return (
    <TouchableOpacity style={styles.spottedItem} onPress={onPress} activeOpacity={0.88}>
      {/* Thumbnail */}
      {item.media_url ? (
        <Image source={{ uri: item.media_url }} style={styles.spottedThumb} resizeMode="cover" />
      ) : (
        <View style={[styles.spottedThumb, styles.imagePlaceholder]}>
          <Text style={{ fontSize: 22 }}>{item.avatar_emoji || '📍'}</Text>
        </View>
      )}

      {/* Meta */}
      <View style={styles.spottedMeta}>
        <View style={styles.spottedAuthorRow}>
          <Text style={styles.spottedAvatar}>{item.author?.avatar_emoji || '👤'}</Text>
          <Text style={styles.spottedAuthorName}>{item.author?.display_name || item.display_name}</Text>
          <Text style={styles.spottedTime}>{timeAgo(item.created_at)}</Text>
        </View>
        <Text style={styles.spottedTitle} numberOfLines={1}>{item.title}</Text>
        {item.description ? (
          <Text style={styles.spottedDesc} numberOfLines={1}>{renderMentions(item.description)}</Text>
        ) : null}
      </View>

      {/* Like */}
      <TouchableOpacity style={styles.spottedLikeBtn} onPress={handleLike} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
        <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
          <Ionicons name={liked ? 'heart' : 'heart-outline'} size={17} color={liked ? '#EC4899' : '#6B7280'} />
        </Animated.View>
        {likeCount > 0 && <Text style={[styles.spottedLikeCount, liked && { color: '#EC4899' }]}>{likeCount}</Text>}
      </TouchableOpacity>
    </TouchableOpacity>
  );
}

// ─── Main screen ─────────────────────────────────────────────────────────────

export default function PostDetailScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const { user } = useAuth();

  const [spot, setSpot] = useState(null);
  const [comments, setComments] = useState([]);
  const [subPosts, setSubPosts] = useState([]);
  const [spottedHere, setSpottedHere] = useState([]);
  const [loading, setLoading] = useState(true);
  const [commentText, setCommentText] = useState('');
  const [liked, setLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(0);
  const [replyTo, setReplyTo] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [showCluster, setShowCluster] = useState(false);
  const [showFullscreen, setShowFullscreen] = useState(false);
  const fsAnim = useRef(new Animated.Value(0)).current;
  const longPressTimer = useRef(null);
  const clusterAnim = useRef(new Animated.Value(0)).current;

  const likeScale = useRef(new Animated.Value(1)).current;
  const author = spot?.author || {};

  // ── Fetch spot data ──────────────────────────────────────────────────────

  useEffect(() => {
    if (!id) return;
    let cancelled = false;

    async function fetchSpot() {
      setLoading(true);
      try {
        const userQuery = user?.id ? `?userId=${user.id}` : '';
        const data = await apiFetch(`/spots/${id}${userQuery}`);
        if (cancelled) return;

        const spotData = data.spot ?? data;
        setSpot(spotData);
        setLiked(spotData.liked ?? false);
        setLikeCount(spotData.like_count ?? 0);
        setComments(data.comments ?? []);
        setSubPosts(data.sub_posts ?? []);
        setSpottedHere(data.spotted_here ?? []);
      } catch (err) {
        if (!cancelled) Alert.alert('Error', 'Could not load post.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    fetchSpot();
    return () => { cancelled = true; };
  }, [id]);

  function openCluster() {
    setShowCluster(true);
    Animated.spring(clusterAnim, { toValue: 1, useNativeDriver: true, tension: 65, friction: 10 }).start();
  }

  function openFullscreen() {
    setShowFullscreen(true);
    Animated.spring(fsAnim, { toValue: 1, useNativeDriver: true, tension: 80, friction: 12 }).start();
  }

  function closeFullscreen() {
    Animated.timing(fsAnim, { toValue: 0, duration: 180, useNativeDriver: true }).start(() =>
      setShowFullscreen(false)
    );
  }

  function closeCluster() {
    Animated.timing(clusterAnim, { toValue: 0, duration: 200, useNativeDriver: true }).start(() =>
      setShowCluster(false)
    );
  }

  function handleImagePressIn() {
    // Short tap (<300ms) → fullscreen. Long press (2.5s) → cluster sheet.
    longPressTimer.current = setTimeout(() => {
      Vibration.vibrate(40);
      openCluster();
    }, 2500);
  }

  function handleImagePressOut() {
    // If released before long-press timer fires → it was a tap → fullscreen
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
      if (spot?.media_url) openFullscreen();
    }
  }

  // ── Like handler ─────────────────────────────────────────────────────────

  function pulseLike() {
    Animated.sequence([
      Animated.timing(likeScale, { toValue: 1.4, duration: 100, useNativeDriver: true }),
      Animated.timing(likeScale, { toValue: 1, duration: 100, useNativeDriver: true }),
    ]).start();
  }

  async function handleLike() {
    pulseLike();
    const wasLiked = liked;
    setLiked(!wasLiked);
    setLikeCount(prev => (wasLiked ? prev - 1 : prev + 1));
    try {
      await apiFetch(`/spots/${id}/like`, { method: 'POST' });
    } catch {
      // revert on failure
      setLiked(wasLiked);
      setLikeCount(prev => (wasLiked ? prev + 1 : prev - 1));
    }
  }

  // ── Comment submit ───────────────────────────────────────────────────────

  async function handleSendComment() {
    const text = commentText.trim();
    if (!text) return;
    setSubmitting(true);
    try {
      const data = await apiFetch(`/spots/${id}/comments`, {
        method: 'POST',
        body: JSON.stringify({ content: text, parent_id: replyTo?.id ?? null }),
        headers: { 'Content-Type': 'application/json' },
      });
      const newComment = data.comment ?? data;
      setComments(prev => [...prev, newComment]);
      setCommentText('');
      setReplyTo(null);
    } catch {
      Alert.alert('Error', 'Could not post comment.');
    } finally {
      setSubmitting(false);
    }
  }

  // ── Build comment tree ───────────────────────────────────────────────────

  const topLevel = comments.filter(c => !c.parent_id);
  const replies = comments.filter(c => c.parent_id);
  const withReplies = topLevel.map(c => ({
    ...c,
    replies: replies.filter(r => r.parent_id === c.id),
  }));

  // ── Loading state ────────────────────────────────────────────────────────

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#8B5CF6" />
      </View>
    );
  }

  if (!spot) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>Post not found.</Text>
      </View>
    );
  }

  // ── Render ───────────────────────────────────────────────────────────────

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
    >
      {/* ── Header bar ── */}
      <View style={styles.headerBar}>
        <TouchableOpacity style={styles.headerBtn} onPress={() => router.back()}>
          <Ionicons name="chevron-back" size={24} color="#FFFFFF" />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>{spot.title}</Text>
        <View style={styles.headerRight}>
          <TouchableOpacity style={styles.headerBtn}>
            <Ionicons name="share-outline" size={22} color="#FFFFFF" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.headerBtn}
            onPress={() => router.push(`/navigate/${spot.id}`)}
          >
            <Ionicons name="navigate-outline" size={22} color="#7C3AED" />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* ── Main image (long-press 2.5s → cluster modal) ── */}
        <View
          style={styles.imageContainer}
          onStartShouldSetResponder={() => true}
          onResponderGrant={handleImagePressIn}
          onResponderRelease={handleImagePressOut}
          onResponderTerminate={handleImagePressOut}
        >
          {spot.media_type === 'video' && spot.media_url ? (
            <Video
              source={{ uri: spot.media_url }}
              style={styles.mainImage}
              resizeMode={ResizeMode.COVER}
              shouldPlay
              isLooping
              isMuted={false}
            />
          ) : spot.media_url ? (
            <Image source={{ uri: spot.media_url }} style={styles.mainImage} resizeMode="cover" />
          ) : (
            <View style={[styles.mainImage, styles.imagePlaceholder]}>
              <Ionicons name="image-outline" size={48} color="#9CA3AF" />
            </View>
          )}
          {/* Gradient overlay */}
          <View style={styles.imageGradient} pointerEvents="none" />
          {/* Category badge */}
          {spot.category && (
            <View style={styles.categoryBadge}>
              <Text style={styles.categoryText}>{spot.category}</Text>
            </View>
          )}
          {/* Video badge */}
          {spot.media_type === 'video' && (
            <View style={styles.videoBadge}>
              <Ionicons name="videocam" size={13} color="#fff" />
              <Text style={styles.videoBadgeText}>Video</Text>
            </View>
          )}
          {/* Long-press hint */}
          {spottedHere.length > 0 && (
            <View style={styles.clusterHint}>
              <Text style={styles.clusterHintText}>📍 {spottedHere.length + 1} posts here · hold to see all</Text>
            </View>
          )}
          {/* Tap-to-expand hint */}
          {spot.media_type !== 'video' && (
            <View style={styles.tapHint} pointerEvents="none">
              <Ionicons name="expand-outline" size={18} color="rgba(255,255,255,0.5)" />
            </View>
          )}
        </View>

        {/* ── Post info ── */}
        <View style={styles.postInfo}>
          {/* Author row */}
          <TouchableOpacity
            style={styles.authorRow}
            onPress={() => {
              if (!spot.is_anonymous && spot.user_id) {
                router.push(`/user/${spot.user_id}`);
              }
            }}
            activeOpacity={spot.is_anonymous ? 1 : 0.75}
          >
            <View style={styles.authorAvatar}>
              <Text style={styles.authorAvatarText}>
                {spot.is_anonymous ? '👻' : (spot.avatar_emoji || author.avatar_emoji || spot.display_name?.[0] || author.display_name?.[0] || '?')}
              </Text>
            </View>
            <View style={styles.authorMeta}>
              <Text style={styles.authorName}>
                {spot.is_anonymous ? 'Anonymous 👻' : (spot.display_name || author.display_name || 'Unknown')}
              </Text>
              <Text style={styles.authorUsername}>
                {spot.is_anonymous ? '' : `@${spot.username || author.username || 'unknown'} · `}{timeAgo(spot.created_at)}
              </Text>
            </View>
          </TouchableOpacity>

          {/* Trending badge */}
          {spot.is_trending === 1 && (
            <View style={{ marginBottom: 10 }}>
              <View style={{ alignSelf: 'flex-start', backgroundColor: 'rgba(255,92,0,0.9)', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20 }}>
                <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '800' }}>🔥 Trending now</Text>
              </View>
            </View>
          )}

          <Text style={styles.spotTitle}>{spot.title}</Text>
          {spot.description ? (
            <Text style={styles.spotDescription}>{spot.description}</Text>
          ) : null}

          {/* Mood tag badge */}
          {spot.mood_tag && MOOD_TAG_CONFIG[spot.mood_tag] && (
            <View style={{ flexDirection: 'row', marginTop: 10 }}>
              <View style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, backgroundColor: MOOD_TAG_CONFIG[spot.mood_tag].color + '33' }}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: MOOD_TAG_CONFIG[spot.mood_tag].color }}>
                  {MOOD_TAG_CONFIG[spot.mood_tag].label}
                </Text>
              </View>
            </View>
          )}
        </View>

        {/* ── Action row ── */}
        <View style={styles.actionRow}>
          {/* Like */}
          <TouchableOpacity style={styles.actionBtn} onPress={handleLike} activeOpacity={0.7}>
            <Animated.View style={{ transform: [{ scale: likeScale }] }}>
              <Ionicons
                name={liked ? 'heart' : 'heart-outline'}
                size={22}
                color={liked ? '#EC4899' : '#9CA3AF'}
              />
            </Animated.View>
            <Text style={[styles.actionText, liked && styles.actionTextActive]}>
              {likeCount > 0 ? likeCount : ''}
            </Text>
          </TouchableOpacity>

          {/* Comment */}
          <TouchableOpacity style={styles.actionBtn} activeOpacity={0.7}>
            <Ionicons name="chatbubble-outline" size={22} color="#9CA3AF" />
            <Text style={styles.actionText}>
              {comments.length > 0 ? comments.length : ''}
            </Text>
          </TouchableOpacity>

          {/* Navigate */}
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => router.push(`/navigate/${spot.id}`)}
            activeOpacity={0.7}
          >
            <Ionicons name="navigate" size={22} color="#7C3AED" />
          </TouchableOpacity>

          {/* Share */}
          <TouchableOpacity style={styles.actionBtn} activeOpacity={0.7}>
            <Ionicons name="share-outline" size={22} color="#9CA3AF" />
          </TouchableOpacity>
        </View>

        {/* ── Spotted Here section ── */}
        {spottedHere.length > 0 && (
          <View style={styles.spottedSection}>
            <View style={styles.spottedHeader}>
              <Text style={styles.spottedHeaderEmoji}>📍</Text>
              <Text style={styles.spottedHeaderTitle}>Spotted here</Text>
              <View style={styles.spottedCountBadge}>
                <Text style={styles.spottedCountText}>{spottedHere.length}</Text>
              </View>
            </View>
            {spottedHere.map((item) => (
              <SpottedItem
                key={item.id}
                item={item}
                onPress={() => router.push(`/post/${item.id}`)}
              />
            ))}
          </View>
        )}

        {/* ── Comments section ── */}
        <View style={styles.commentsSection}>
          <Text style={styles.sectionTitle}>
            Comments {comments.length > 0 ? `(${comments.length})` : ''}
          </Text>

          {withReplies.length === 0 ? (
            <Text style={styles.noCommentsText}>Be the first to comment.</Text>
          ) : (
            withReplies.map(comment => (
              <CommentItem
                key={comment.id}
                comment={comment}
                onReply={setReplyTo}
              />
            ))
          )}
        </View>

        {/* Bottom padding to clear the input bar */}
        <View style={{ height: 80 }} />
      </ScrollView>

      {/* ── Comment input bar ── */}
      <View style={styles.inputBar}>
        {replyTo && (
          <View style={styles.replyChip}>
            <Text style={styles.replyChipText}>Replying to @{replyTo.username}</Text>
            <TouchableOpacity onPress={() => setReplyTo(null)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="close" size={14} color="#9CA3AF" />
            </TouchableOpacity>
          </View>
        )}
        <View style={styles.inputRow}>
          <TextInput
            style={styles.textInput}
            placeholder="Add a comment..."
            placeholderTextColor="#9CA3AF"
            value={commentText}
            onChangeText={setCommentText}
            multiline
            maxLength={500}
            returnKeyType="default"
          />
          <TouchableOpacity
            style={[
              styles.sendBtn,
              (!commentText.trim() || submitting) && styles.sendBtnDisabled,
            ]}
            onPress={handleSendComment}
            disabled={!commentText.trim() || submitting}
            activeOpacity={0.8}
          >
            {submitting ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Ionicons name="arrow-up" size={18} color="#FFFFFF" />
            )}
          </TouchableOpacity>
        </View>
      </View>
      {/* ── Fullscreen image/video modal (tap on image) ── */}
      <Modal visible={showFullscreen} transparent animationType="none" onRequestClose={closeFullscreen}>
        <Animated.View
          style={[styles.fsBackdrop, { opacity: fsAnim }]}
        >
          <TouchableOpacity
            style={StyleSheet.absoluteFillObject}
            activeOpacity={1}
            onPress={closeFullscreen}
          />
          {spot?.media_type === 'video' ? (
            <Animated.View style={[styles.fsImage, { transform: [{ scale: fsAnim.interpolate({ inputRange: [0, 1], outputRange: [0.88, 1] }) }] }]}>
              <Video
                source={{ uri: spot.media_url }}
                style={{ width: '100%', height: '100%' }}
                resizeMode={ResizeMode.CONTAIN}
                shouldPlay
                isLooping
                isMuted={false}
              />
            </Animated.View>
          ) : (
            <Animated.Image
              source={{ uri: spot?.media_url }}
              style={[styles.fsImage, { transform: [{ scale: fsAnim.interpolate({ inputRange: [0, 1], outputRange: [0.88, 1] }) }] }]}
              resizeMode="contain"
            />
          )}
          <TouchableOpacity style={styles.fsCloseBtn} onPress={closeFullscreen}>
            <Ionicons name="close" size={24} color="#FFFFFF" />
          </TouchableOpacity>
        </Animated.View>
      </Modal>
      {/* ── Cluster modal (long-press on image) ── */}
      <Modal visible={showCluster} transparent animationType="none" onRequestClose={closeCluster}>
        <TouchableOpacity style={styles.clusterBackdrop} activeOpacity={1} onPress={closeCluster} />
        <Animated.View
          style={[
            styles.clusterSheet,
            { transform: [{ translateY: clusterAnim.interpolate({ inputRange: [0,1], outputRange: [600, 0] }) }] },
          ]}
        >
          {/* Handle */}
          <View style={styles.clusterHandle} />
          <Text style={styles.clusterSheetTitle}>📍 All posts here</Text>

          {/* Main post row */}
          <View style={[styles.clusterRow, styles.clusterRowMain]}>
            {spot.media_url
              ? <Image source={{ uri: spot.media_url }} style={styles.clusterThumb} resizeMode="cover" />
              : <View style={[styles.clusterThumb, { alignItems:'center', justifyContent:'center' }]}><Text style={{fontSize:22}}>📍</Text></View>
            }
            <View style={{ flex:1, paddingHorizontal:10 }}>
              <View style={styles.clusterLeaderBadge}><Text style={styles.clusterLeaderText}>main</Text></View>
              <Text style={styles.clusterRowTitle} numberOfLines={1}>{spot.title}</Text>
              <Text style={styles.clusterRowAuthor}>{spot.avatar_emoji || '👤'} {spot.display_name || 'Unknown'}</Text>
            </View>
            <View style={{ alignItems:'center', paddingRight:12, gap:2 }}>
              <Ionicons name="heart" size={14} color="#EC4899" />
              <Text style={styles.clusterRowLikes}>{likeCount}</Text>
            </View>
          </View>

          {spottedHere.length > 0 && (
            <>
              <View style={styles.clusterDivider} />
              <FlatList
                data={spottedHere}
                keyExtractor={i => String(i.id)}
                showsVerticalScrollIndicator={false}
                style={{ maxHeight: 340 }}
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={styles.clusterRow}
                    onPress={() => { closeCluster(); router.push(`/post/${item.id}`); }}
                    activeOpacity={0.8}
                  >
                    {item.media_url
                      ? <Image source={{ uri: item.media_url }} style={styles.clusterThumb} resizeMode="cover" />
                      : <View style={[styles.clusterThumb, { alignItems:'center', justifyContent:'center' }]}><Text style={{fontSize:22}}>{item.avatar_emoji||'📍'}</Text></View>
                    }
                    <View style={{ flex:1, paddingHorizontal:10 }}>
                      <Text style={styles.clusterRowTitle} numberOfLines={1}>{item.title}</Text>
                      <Text style={styles.clusterRowAuthor}>{item.author?.avatar_emoji || '👤'} {item.author?.display_name || item.display_name}</Text>
                    </View>
                    <View style={{ alignItems:'center', paddingRight:12, gap:2 }}>
                      <Ionicons name="heart" size={14} color="#EC4899" />
                      <Text style={styles.clusterRowLikes}>{item.like_count||0}</Text>
                    </View>
                  </TouchableOpacity>
                )}
              />
            </>
          )}
        </Animated.View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#06060B',
  },
  centered: {
    flex: 1,
    backgroundColor: '#06060B',
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorText: {
    color: '#4A4A6A',
    fontSize: 16,
  },

  // Header
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: Platform.OS === 'ios' ? 54 : 16,
    paddingBottom: 12,
    paddingHorizontal: 8,
    backgroundColor: '#06060B',
    zIndex: 10,
  },
  headerBtn: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '600',
    marginHorizontal: 8,
  },
  headerRight: {
    flexDirection: 'row',
  },

  // Scroll
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 24,
  },

  // Image
  imageContainer: {
    position: 'relative',
    width: '100%',
    height: 300,
    backgroundColor: '#111111',
  },
  mainImage: {
    width: '100%',
    height: 300,
  },
  imagePlaceholder: {
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#12121F',
  },
  imageGradient: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 120,
    backgroundColor: 'transparent',
    // Simulate gradient via multiple layers
    borderBottomLeftRadius: 0,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 60 },
    shadowOpacity: 0.9,
    shadowRadius: 40,
  },
  categoryBadge: {
    position: 'absolute',
    top: 14,
    left: 14,
    backgroundColor: '#7C3AED',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  categoryText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  videoBadge: {
    position: 'absolute',
    top: 14,
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,59,48,0.85)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  videoBadgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  clusterHint: {
    position: 'absolute',
    bottom: 10,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  clusterHintText: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 12,
    fontWeight: '600',
    backgroundColor: 'rgba(109,40,217,0.65)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
    overflow: 'hidden',
  },

  // Post info
  postInfo: {
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 4,
  },
  authorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  authorAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#12121F',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  authorAvatarText: {
    fontSize: 18,
  },
  authorMeta: {
    flex: 1,
  },
  authorName: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  authorUsername: {
    color: '#4A4A4A',
    fontSize: 13,
    marginTop: 1,
  },
  spotTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
    marginBottom: 8,
    lineHeight: 28,
    letterSpacing: -0.3,
  },
  spotDescription: {
    color: '#A1A1B5',
    fontSize: 15,
    lineHeight: 22,
  },

  // Action row
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: 'rgba(255,255,255,0.07)',
    marginTop: 14,
    gap: 24,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  actionText: {
    color: '#4A4A4A',
    fontSize: 14,
    fontWeight: '500',
  },
  actionTextActive: {
    color: '#EC4899',
  },

  // Spotted Here
  spottedSection: {
    paddingTop: 6,
    paddingBottom: 6,
    paddingHorizontal: 18,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.07)',
    marginTop: 10,
  },
  spottedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
    marginTop: 18,
    gap: 7,
  },
  spottedHeaderEmoji: { fontSize: 16 },
  spottedHeaderTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
    flex: 1,
  },
  spottedCountBadge: {
    backgroundColor: '#7C3AED',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  spottedCountText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  spottedItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#12121F',
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(109,40,217,0.15)',
  },
  spottedThumb: {
    width: 72,
    height: 72,
    backgroundColor: '#0D0D1A',
  },
  spottedMeta: {
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 4,
  },
  spottedAuthorRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  spottedAvatar: { fontSize: 13 },
  spottedAuthorName: { color: '#8C8C8C', fontSize: 12, fontWeight: '600' },
  spottedTime: { color: '#4A4A4A', fontSize: 11, marginLeft: 'auto' },
  spottedTitle: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  spottedDesc: { color: '#4A4A4A', fontSize: 12 },
  spottedLikeBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: 'center',
    gap: 4,
  },
  spottedLikeCount: { color: '#4A4A4A', fontSize: 12, fontWeight: '600' },

  // Sub-posts (legacy)
  subPostsSection: {
    paddingTop: 22,
    paddingBottom: 6,
  },
  sectionTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
    paddingHorizontal: 18,
    marginBottom: 12,
  },
  subPostsList: {
    paddingHorizontal: 18,
    gap: 12,
  },
  subPostItem: {
    width: 120,
    marginRight: 12,
  },
  subPostImage: {
    width: 120,
    height: 120,
    borderRadius: 12,
    backgroundColor: '#111111',
  },
  subPostCaption: {
    color: '#8C8C8C',
    fontSize: 12,
    marginTop: 5,
    lineHeight: 16,
  },

  // Map
  mapSection: {
    paddingTop: 22,
    paddingHorizontal: 18,
  },
  mapContainer: {
    borderRadius: 16,
    overflow: 'hidden',
    height: 150,
    backgroundColor: '#111111',
  },
  mapPlaceholder: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  mapPlaceholderText: {
    color: '#8C8C8C',
    fontSize: 13,
  },
  directionsBtn: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#7C3AED',
    borderRadius: 12,
    paddingVertical: 12,
  },
  directionsBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },

  // Comments
  commentsSection: {
    paddingTop: 22,
    paddingHorizontal: 18,
  },
  noCommentsText: {
    color: '#4A4A4A',
    fontSize: 14,
    textAlign: 'center',
    paddingVertical: 20,
  },
  commentItem: {
    flexDirection: 'row',
    marginBottom: 18,
  },
  commentReply: {
    marginTop: 12,
    marginLeft: 0,
  },
  commentAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#12121F',
    borderWidth: 1,
    borderColor: 'rgba(109,40,217,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
    flexShrink: 0,
  },
  commentAvatarText: {
    fontSize: 15,
  },
  commentBody: {
    flex: 1,
  },
  commentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 3,
  },
  commentAuthor: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  commentTime: {
    color: '#4A4A4A',
    fontSize: 12,
  },
  commentContent: {
    color: '#8C8C8C',
    fontSize: 14,
    lineHeight: 20,
  },
  commentActions: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
    gap: 16,
  },
  commentAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  commentActionText: {
    color: '#4A4A4A',
    fontSize: 12,
  },
  repliesContainer: {
    marginTop: 10,
    paddingLeft: 10,
    borderLeftWidth: 2,
    borderLeftColor: 'rgba(255,255,255,0.07)',
  },

  // Input bar
  inputBar: {
    backgroundColor: '#0D0D0D',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.07)',
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 28 : 14,
  },
  replyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#111111',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginBottom: 8,
  },
  replyChipText: {
    color: '#8C8C8C',
    fontSize: 13,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
  },
  textInput: {
    flex: 1,
    backgroundColor: '#111111',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.13)',
    paddingHorizontal: 16,
    paddingVertical: 10,
    color: '#FFFFFF',
    fontSize: 15,
    maxHeight: 100,
  },
  sendBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#7C3AED',
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  sendBtnDisabled: {
    backgroundColor: '#12121F',
    opacity: 0.4,
  },

  // ─── Cluster bottom sheet ───────────────────────────────────
  clusterBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  clusterSheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#0D0D1A',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderColor: 'rgba(109,40,217,0.25)',
    paddingBottom: 40,
  },
  clusterHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#3D3D5A',
    alignSelf: 'center',
    marginTop: 12,
    marginBottom: 8,
  },
  clusterSheetTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
    paddingHorizontal: 18,
    paddingVertical: 8,
    letterSpacing: -0.3,
  },
  clusterDivider: {
    height: 1,
    backgroundColor: 'rgba(109,40,217,0.12)',
    marginHorizontal: 18,
    marginVertical: 6,
  },
  clusterRowMain: {
    backgroundColor: 'rgba(109,40,217,0.1)',
  },
  clusterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 12,
    marginBottom: 8,
    backgroundColor: '#12121F',
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(109,40,217,0.12)',
  },
  clusterThumb: {
    width: 64,
    height: 64,
    backgroundColor: '#0D0D1A',
  },
  clusterLeaderBadge: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(124,58,237,0.3)',
    borderRadius: 5,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginBottom: 3,
    borderWidth: 1,
    borderColor: 'rgba(124,58,237,0.5)',
  },
  clusterLeaderText: {
    color: '#C4B5FD',
    fontSize: 9,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  clusterRowTitle: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  clusterRowAuthor: {
    color: '#A1A1B5',
    fontSize: 11,
    marginTop: 2,
  },
  clusterRowLikes: {
    color: '#EC4899',
    fontSize: 11,
    fontWeight: '700',
  },

  // Fullscreen image
  fsBackdrop: {
    flex: 1,
    backgroundColor: '#000000',
    justifyContent: 'center',
    alignItems: 'center',
  },
  fsImage: {
    width: '100%',
    height: '80%',
  },
  fsCloseBtn: {
    position: 'absolute',
    top: 52,
    right: 16,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Tap hint icon in image corner
  tapHint: {
    position: 'absolute',
    bottom: 12,
    right: 12,
  },
});
