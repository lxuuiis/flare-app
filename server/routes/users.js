'use strict';

const router = require('express').Router();
const supabase = require('../db');
const { authenticateToken } = require('../middleware/auth');

// GET /api/users/search?q=...  (username/display_name prefix search)
router.get('/search', async (req, res) => {
  const q = (req.query.q || '').trim();
  if (!q) return res.json({ users: [] });

  const { data, error } = await supabase
    .from('users')
    .select('id, username, display_name, avatar_emoji')
    .or(`username.ilike.${q}%,display_name.ilike.${q}%`)
    .limit(8);

  if (error) return res.status(500).json({ error: 'Search failed' });
  return res.json({ users: data || [] });
});

// GET /api/users/:id  (public)
router.get('/:id', async (req, res) => {
  const userId = parseInt(req.params.id, 10);
  if (!Number.isInteger(userId)) {
    return res.status(400).json({ error: 'Invalid user id' });
  }

  const { data: user } = await supabase
    .from('users')
    .select('id, username, display_name, avatar_emoji, bio, friend_code, is_private, streak_count, explorer_score, last_post_date, created_at, updated_at')
    .eq('id', userId)
    .maybeSingle();

  if (!user) return res.status(404).json({ error: 'User not found' });

  const { count: spots_count } = await supabase
    .from('spots')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId);

  const { count: friends_count } = await supabase
    .from('friendships')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'accepted')
    .or(`requester.eq.${userId},addressee.eq.${userId}`);

  return res.json({
    ...user,
    spots_count: spots_count || 0,
    friend_count: friends_count || 0,
    friends_count: friends_count || 0,
  });
});

// GET /api/users/:id/posts  (public posts for a user profile)
router.get('/:id/posts', async (req, res) => {
  const userId = parseInt(req.params.id, 10);
  if (!Number.isInteger(userId)) return res.status(400).json({ error: 'Invalid user id' });

  const viewerId = parseInt(req.query.viewerId, 10) || null;

  // Check if profile is private and viewer is not a friend
  const { data: profileUser } = await supabase
    .from('users')
    .select('is_private')
    .eq('id', userId)
    .maybeSingle();

  if (!profileUser) return res.status(404).json({ error: 'User not found' });

  if (profileUser.is_private === 1 && viewerId !== userId) {
    // Check friendship
    let isFriend = false;
    if (viewerId) {
      const { data: friendship } = await supabase
        .from('friendships')
        .select('id')
        .eq('status', 'accepted')
        .or(`and(requester.eq.${viewerId},addressee.eq.${userId}),and(requester.eq.${userId},addressee.eq.${viewerId})`)
        .maybeSingle();
      isFriend = !!friendship;
    }
    if (!isFriend) return res.json([]);
  }

  let query = supabase
    .from('spots')
    .select('id, title, description, category, media_url, lat, lng, like_count, comment_count, created_at, mood_tag, is_trending')
    .eq('user_id', userId)
    .eq('is_anonymous', 0)
    .order('created_at', { ascending: false })
    .limit(60);

  // Exclude close_friends_only posts unless viewer is a friend
  if (!viewerId || viewerId !== userId) {
    let viewerIsFriend = false;
    if (viewerId) {
      const { data: fs } = await supabase
        .from('friendships')
        .select('id')
        .eq('status', 'accepted')
        .or(`and(requester.eq.${viewerId},addressee.eq.${userId}),and(requester.eq.${userId},addressee.eq.${viewerId})`)
        .maybeSingle();
      viewerIsFriend = !!fs;
    }
    if (!viewerIsFriend) {
      query = query.eq('close_friends_only', 0);
    }
  }

  const { data: posts, error } = await query;
  if (error) return res.status(500).json({ error: 'Failed to load posts' });
  return res.json(posts || []);
});

// PUT /api/users/:id  (protected – own profile only)
router.put('/:id', authenticateToken, async (req, res) => {
  const userId = parseInt(req.params.id, 10);
  if (!Number.isInteger(userId)) {
    return res.status(400).json({ error: 'Invalid user id' });
  }

  if (req.user.userId !== userId) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const { display_name, avatar_emoji, bio } = req.body;
  const updates = {};
  if (display_name !== undefined) updates.display_name = display_name;
  if (avatar_emoji  !== undefined) updates.avatar_emoji  = avatar_emoji;
  if (bio           !== undefined) updates.bio           = bio;

  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ error: 'No updatable fields provided' });
  }

  updates.updated_at = Math.floor(Date.now() / 1000);

  const { data: updated, error } = await supabase
    .from('users')
    .update(updates)
    .eq('id', userId)
    .select('id, username, display_name, avatar_emoji, bio, friend_code, is_private, created_at, updated_at')
    .single();

  if (error) return res.status(500).json({ error: 'Internal server error' });
  return res.json(updated);
});

module.exports = router;
