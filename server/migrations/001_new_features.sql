-- ============================================================
-- Flare – Migration 001: New Features
-- Run this in: Supabase Dashboard → SQL Editor
-- https://supabase.com/dashboard/project/icxlepszwwrdukuevfwy/sql
-- ============================================================

-- spots: anonymous posting
ALTER TABLE spots ADD COLUMN IF NOT EXISTS is_anonymous INTEGER NOT NULL DEFAULT 0;

-- spots: mood tag ('vibes', 'must_go', 'hidden_gem', 'late_night', 'overhyped')
ALTER TABLE spots ADD COLUMN IF NOT EXISTS mood_tag TEXT DEFAULT NULL;

-- spots: close friends only visibility
ALTER TABLE spots ADD COLUMN IF NOT EXISTS close_friends_only INTEGER NOT NULL DEFAULT 0;

-- spots: trending flag (set to 1 when ≥3 sub-posts within last 2 hours)
ALTER TABLE spots ADD COLUMN IF NOT EXISTS is_trending INTEGER NOT NULL DEFAULT 0;

-- users: streak counter (consecutive days with ≥1 post)
ALTER TABLE users ADD COLUMN IF NOT EXISTS streak_count INTEGER NOT NULL DEFAULT 0;

-- users: ISO date string "YYYY-MM-DD" of last post
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_post_date TEXT DEFAULT NULL;

-- users: explorer score (+5/post, +10/new location, +20 first ever at location)
ALTER TABLE users ADD COLUMN IF NOT EXISTS explorer_score INTEGER NOT NULL DEFAULT 0;
