'use strict';
const router = require('express').Router();
const supabase = require('../db');
const { authenticateToken } = require('../middleware/auth');

// GET /api/friends
router.get('/', authenticateToken, async (req, res) => {
  const userId = Number(req.user.userId);

  const { data: allFriendships, error: friendshipsError } = await supabase
    .from('friendships')
    .select('id, status, created_at, requester, addressee')
    .or(`requester.eq.${userId},addressee.eq.${userId}`);

  if (friendshipsError) {
    return res.status(500).json({ error: 'Internal server error' });
  }

  const otherUserIds = [
    ...new Set(
      (allFriendships || []).map((f) =>
        Number(f.requester) === userId ? Number(f.addressee) : Number(f.requester)
      )
    ),
  ];

  let usersById = {};
  if (otherUserIds.length > 0) {
    const { data: users, error: usersError } = await supabase
      .from('users')
      .select('id, username, display_name, avatar_emoji')
      .in('id', otherUserIds);

    if (usersError) {
      return res.status(500).json({ error: 'Internal server error' });
    }

    usersById = (users || []).reduce((acc, user) => {
      acc[Number(user.id)] = user;
      return acc;
    }, {});
  }

  const friends = [];
  const pendingSent = [];
  const pendingReceived = [];

  for (const f of allFriendships || []) {
    const isRequester = Number(f.requester) === userId;
    const otherId = isRequester ? Number(f.addressee) : Number(f.requester);
    const other = usersById[otherId] || {};

    const entry = {
      friendship_id: f.id,
      created_at: f.created_at,
      id: other.id,
      username: other.username,
      display_name: other.display_name,
      avatar_emoji: other.avatar_emoji,
    };

    if (f.status === 'accepted') {
      friends.push(entry);
    } else if (f.status === 'pending' && isRequester) {
      pendingSent.push(entry);
    } else if (f.status === 'pending' && !isRequester) {
      pendingReceived.push(entry);
    }
  }

  res.json({ friends, pending_sent: pendingSent, pending_received: pendingReceived });
});

// GET /api/friends/search?q=
router.get('/search', authenticateToken, async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) return res.status(400).json({ error: 'q parameter required' });

  const { data: users } = await supabase
    .from('users')
    .select('id, username, display_name, avatar_emoji, bio, friend_code')
    .or(`username.ilike.%${q}%,display_name.ilike.%${q}%,friend_code.ilike.%${q}%`)
    .neq('id', req.user.userId);

  res.json(users || []);
});

// POST /api/friends/request
router.post('/request', authenticateToken, async (req, res) => {
  const userId = Number(req.user.userId);
  const { friend_code, user_id } = req.body;

  if (!friend_code && !user_id) {
    return res.status(400).json({ error: 'friend_code or user_id required' });
  }

  let targetQuery = supabase
    .from('users')
    .select('id, username, display_name, avatar_emoji');

  if (friend_code) {
    targetQuery = targetQuery.eq('friend_code', String(friend_code).trim().toUpperCase());
  } else {
    targetQuery = targetQuery.eq('id', user_id);
  }

  const { data: target } = await targetQuery.maybeSingle();
  if (!target) return res.status(404).json({ error: 'User not found' });
  if (target.id === userId) return res.status(400).json({ error: 'Cannot add yourself' });

  const { data: existing } = await supabase
    .from('friendships')
    .select('id')
    .or(
      `and(requester.eq.${userId},addressee.eq.${target.id}),and(requester.eq.${target.id},addressee.eq.${userId})`
    )
    .maybeSingle();

  if (existing) return res.status(409).json({ error: 'Friendship already exists' });

  const { data: friendship, error } = await supabase
    .from('friendships')
    .insert({ requester: userId, addressee: target.id, status: 'pending' })
    .select()
    .single();

  if (error) return res.status(500).json({ error: 'Internal server error' });
  res.status(201).json({ friendship });
});

// POST /api/friends/respond
router.post('/respond', authenticateToken, async (req, res) => {
  const userId = Number(req.user.userId);
  const { friendship_id, action } = req.body;

  if (!friendship_id || !['accept', 'reject', 'cancel'].includes(action)) {
    return res.status(400).json({ error: 'friendship_id and valid action (accept|reject|cancel) required' });
  }

  const { data: friendship } = await supabase
    .from('friendships')
    .select('*')
    .eq('id', friendship_id)
    .maybeSingle();
  if (!friendship) return res.status(404).json({ error: 'Friendship not found' });
  if (action === 'cancel') {
    if (Number(friendship.requester) !== userId) {
      return res.status(403).json({ error: 'Not authorized' });
    }

    const { error } = await supabase
      .from('friendships')
      .delete()
      .eq('id', friendship_id);

    if (error) return res.status(500).json({ error: 'Internal server error' });
    return res.json({ message: 'Request cancelled' });
  }

  if (Number(friendship.addressee) !== userId) return res.status(403).json({ error: 'Not authorized' });
  if (friendship.status !== 'pending') return res.status(400).json({ error: 'Friendship is not pending' });

  const status = action === 'accept' ? 'accepted' : 'rejected';
  const now = Math.floor(Date.now() / 1000);

  const { data: updated } = await supabase
    .from('friendships')
    .update({ status, updated_at: now })
    .eq('id', friendship_id)
    .select()
    .single();

  res.json({ friendship: updated });
});

// DELETE /api/friends/:id
router.delete('/:id', authenticateToken, async (req, res) => {
  const userId = Number(req.user.userId);
  const { id } = req.params;

  const { data: f } = await supabase
    .from('friendships')
    .select('id, requester, addressee')
    .eq('id', id)
    .maybeSingle();

  if (!f || (Number(f.requester) !== userId && Number(f.addressee) !== userId)) {
    return res.status(404).json({ error: 'Friendship not found' });
  }

  await supabase.from('friendships').delete().eq('id', id);
  res.json({ message: 'Friendship removed' });
});

module.exports = router;
