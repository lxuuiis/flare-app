'use strict';
const router = require('express').Router();
const supabase = require('../db');
const { authenticateToken } = require('../middleware/auth');

// GET /api/messages?group_id=:id
router.get('/', authenticateToken, async (req, res) => {
  const { group_id } = req.query;
  if (!group_id) return res.status(400).json({ error: 'group_id required' });

  const { data: messages } = await supabase
    .from('messages')
    .select('*, users!sender_id(id, username, display_name, avatar_emoji)')
    .eq('group_id', group_id)
    .order('created_at', { ascending: true })
    .limit(50);

  const enriched = await Promise.all(
    (messages || []).map(async (msg) => {
      const u = msg['users!sender_id'] || msg.users || {};
      const base = {
        ...msg,
        username: u.username,
        display_name: u.display_name,
        avatar_emoji: u.avatar_emoji,
        reply_to: null,
      };
      if (msg.reply_to_id) {
        const { data: replyTo } = await supabase
          .from('messages')
          .select('id, content, sender_id')
          .eq('id', msg.reply_to_id)
          .maybeSingle();
        base.reply_to = replyTo || null;
      }
      return base;
    })
  );

  res.json({ messages: enriched });
});

// GET /api/messages/dm?with=:userId
router.get('/dm', authenticateToken, async (req, res) => {
  const userId = req.user.userId;
  const otherId = parseInt(req.query.with, 10);

  if (!otherId) return res.status(400).json({ error: 'with parameter required' });

  const { data: messages } = await supabase
    .from('messages')
    .select('*, users!sender_id(id, username, display_name, avatar_emoji)')
    .is('group_id', null)
    .or(
      `and(sender_id.eq.${userId},receiver_id.eq.${otherId}),and(sender_id.eq.${otherId},receiver_id.eq.${userId})`
    )
    .order('created_at', { ascending: true })
    .limit(50);

  const formatted = (messages || []).map((msg) => {
    const u = msg['users!sender_id'] || msg.users || {};
    return {
      ...msg,
      username: u.username,
      display_name: u.display_name,
      avatar_emoji: u.avatar_emoji,
    };
  });

  res.json({ messages: formatted });
});

// POST /api/messages
router.post('/', authenticateToken, async (req, res) => {
  const userId = req.user.userId;
  const {
    group_id = null,
    receiver_id = null,
    content,
    media_url = null,
    shared_spot_id = null,
    reply_to_id = null,
  } = req.body;

  if (!group_id && !receiver_id) {
    return res.status(400).json({ error: 'group_id or receiver_id required' });
  }
  if (!content) return res.status(400).json({ error: 'content required' });

  const { data: message, error } = await supabase
    .from('messages')
    .insert({
      group_id,
      sender_id: userId,
      receiver_id,
      content,
      media_url,
      shared_spot_id,
      reply_to_id,
    })
    .select('*, users!sender_id(id, username, display_name, avatar_emoji)')
    .single();

  if (error) return res.status(500).json({ error: 'Internal server error' });

  const u = message['users!sender_id'] || message.users || {};
  res.status(201).json({
    message: {
      ...message,
      username: u.username,
      display_name: u.display_name,
      avatar_emoji: u.avatar_emoji,
    },
  });
});

module.exports = router;
