'use strict';
const router = require('express').Router();
const supabase = require('../db');
const { authenticateToken } = require('../middleware/auth');

// GET /api/groups
router.get('/', authenticateToken, async (req, res) => {
  const userId = req.user.userId;

  const { data: memberships } = await supabase
    .from('group_members')
    .select('group_id')
    .eq('user_id', userId);

  const groupIds = (memberships || []).map((m) => m.group_id);
  if (!groupIds.length) return res.json({ groups: [] });

  const { data: groups } = await supabase
    .from('groups')
    .select('*')
    .in('id', groupIds);

  // Attach member count + last message for each group
  const enriched = await Promise.all(
    (groups || []).map(async (g) => {
      const { count: member_count } = await supabase
        .from('group_members')
        .select('id', { count: 'exact', head: true })
        .eq('group_id', g.id);

      const { data: lastMsgRows } = await supabase
        .from('messages')
        .select('content')
        .eq('group_id', g.id)
        .order('created_at', { ascending: false })
        .limit(1);

      return {
        ...g,
        member_count: member_count || 0,
        last_message: lastMsgRows?.[0]?.content || null,
      };
    })
  );

  res.json({ groups: enriched });
});

// POST /api/groups
router.post('/', authenticateToken, async (req, res) => {
  const userId = req.user.userId;
  const { name, description = null, avatar_emoji = '👥' } = req.body;

  if (!name) return res.status(400).json({ error: 'name required' });

  const invite_code = Math.random().toString(36).slice(2, 8).toUpperCase();

  const { data: group, error } = await supabase
    .from('groups')
    .insert({ name, description, avatar_emoji, owner_id: userId, invite_code })
    .select()
    .single();

  if (error) return res.status(500).json({ error: 'Internal server error' });

  await supabase
    .from('group_members')
    .insert({ group_id: group.id, user_id: userId, role: 'owner' });

  res.status(201).json({ group });
});

// POST /api/groups/join
router.post('/join', authenticateToken, async (req, res) => {
  const userId = req.user.userId;
  const { invite_code } = req.body;

  if (!invite_code) return res.status(400).json({ error: 'invite_code required' });

  const { data: group } = await supabase
    .from('groups')
    .select('*')
    .eq('invite_code', invite_code)
    .maybeSingle();
  if (!group) return res.status(404).json({ error: 'Group not found' });

  const { data: existing } = await supabase
    .from('group_members')
    .select('id')
    .eq('group_id', group.id)
    .eq('user_id', userId)
    .maybeSingle();
  if (existing) return res.status(409).json({ error: 'Already a member' });

  await supabase.from('group_members').insert({ group_id: group.id, user_id: userId, role: 'member' });
  res.status(201).json({ group });
});

// GET /api/groups/:id
router.get('/:id', authenticateToken, async (req, res) => {
  const userId = req.user.userId;
  const { id } = req.params;

  const { data: group } = await supabase
    .from('groups')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (!group) return res.status(404).json({ error: 'Group not found' });

  const { data: membership } = await supabase
    .from('group_members')
    .select('id')
    .eq('group_id', id)
    .eq('user_id', userId)
    .maybeSingle();
  if (!membership) return res.status(403).json({ error: 'Not a member' });

  const { data: memberRows } = await supabase
    .from('group_members')
    .select('id, role, joined_at, users!user_id(id, username, display_name, avatar_emoji)')
    .eq('group_id', id);

  const members = (memberRows || []).map((m) => {
    const u = m['users!user_id'] || m.users || {};
    return {
      id: m.id,
      role: m.role,
      joined_at: m.joined_at,
      user_id: u.id,
      username: u.username,
      display_name: u.display_name,
      avatar_emoji: u.avatar_emoji,
    };
  });

  const { data: msgRows } = await supabase
    .from('messages')
    .select('*, users!sender_id(id, username, display_name, avatar_emoji)')
    .eq('group_id', id)
    .order('created_at', { ascending: false })
    .limit(20);

  const messages = (msgRows || []).reverse().map((m) => {
    const u = m['users!sender_id'] || m.users || {};
    return {
      ...m,
      username: u.username,
      display_name: u.display_name,
      avatar_emoji: u.avatar_emoji,
    };
  });

  res.json({ group, members, messages });
});

// DELETE /api/groups/:id
router.delete('/:id', authenticateToken, async (req, res) => {
  const userId = req.user.userId;
  const { id } = req.params;

  const { data: group } = await supabase
    .from('groups')
    .select('id, owner_id')
    .eq('id', id)
    .maybeSingle();
  if (!group) return res.status(404).json({ error: 'Group not found' });
  if (group.owner_id !== userId) return res.status(403).json({ error: 'Not the owner' });

  await supabase.from('group_members').delete().eq('group_id', id);
  await supabase.from('messages').delete().eq('group_id', id);
  await supabase.from('groups').delete().eq('id', id);

  res.json({ message: 'Group deleted' });
});

module.exports = router;
