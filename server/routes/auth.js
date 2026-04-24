'use strict';

const router = require('express').Router();
const bcrypt = require('bcryptjs');
const supabase = require('../db');
const { generateToken, authenticateToken } = require('../middleware/auth');

// POST /api/auth/register
router.post('/register', async (req, res) => {
  const { username, password, display_name } = req.body;

  if (!username || !password) {
    return res.status(400).json({ error: 'username and password are required' });
  }
  if (username.length < 3 || username.length > 30) {
    return res.status(400).json({ error: 'username must be 3–30 characters' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'password must be at least 6 characters' });
  }

  const { data: existing } = await supabase
    .from('users')
    .select('id')
    .eq('username', username)
    .maybeSingle();

  if (existing) {
    return res.status(409).json({ error: 'username already taken' });
  }

  const password_hash = bcrypt.hashSync(password, 10);
  const friend_code =
    username.toUpperCase().slice(0, 4) +
    Math.random().toString(36).slice(2, 6).toUpperCase();

  const { data: user, error } = await supabase
    .from('users')
    .insert({ username, password_hash, display_name: display_name || null, friend_code })
    .select('id, username, display_name, avatar_emoji, friend_code')
    .single();

  if (error) {
    if (error.code === '23505') {
      return res.status(409).json({ error: 'username already taken' });
    }
    return res.status(500).json({ error: 'Internal server error' });
  }

  const token = generateToken(user.id, user.username);
  return res.status(201).json({ user, token });
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ error: 'username and password are required' });
  }

  const { data: users } = await supabase
    .from('users')
    .select('*')
    .ilike('username', username)
    .limit(1);
  const user = users?.[0];

  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  const { password_hash: _omit, ...safeUser } = user;
  const token = generateToken(user.id, user.username);
  return res.json({ user: safeUser, token });
});

// PUT /api/auth/change-password  (protected)
router.put('/change-password', authenticateToken, async (req, res) => {
  const { current_password, new_password } = req.body;

  if (!current_password || !new_password) {
    return res.status(400).json({ error: 'current_password and new_password are required' });
  }
  if (new_password.length < 6) {
    return res.status(400).json({ error: 'new_password must be at least 6 characters' });
  }

  const { data: user } = await supabase
    .from('users')
    .select('id, password_hash')
    .eq('id', req.user.userId)
    .maybeSingle();

  if (!user || !bcrypt.compareSync(current_password, user.password_hash)) {
    return res.status(401).json({ error: 'Current password is incorrect' });
  }

  const password_hash = bcrypt.hashSync(new_password, 10);
  const { error } = await supabase
    .from('users')
    .update({ password_hash })
    .eq('id', req.user.userId);

  if (error) return res.status(500).json({ error: 'Internal server error' });
  return res.json({ message: 'Password updated successfully' });
});

module.exports = router;
