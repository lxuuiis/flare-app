-- ============================================================
-- Flare App – Supabase PostgreSQL Schema
-- Run this in: Supabase Dashboard → SQL Editor → Run
-- ============================================================

-- Users
CREATE TABLE IF NOT EXISTS users (
  id            BIGSERIAL PRIMARY KEY,
  username      TEXT      NOT NULL UNIQUE,
  password_hash TEXT      NOT NULL,
  display_name  TEXT,
  avatar_emoji  TEXT      NOT NULL DEFAULT '🔥',
  bio           TEXT,
  friend_code   TEXT      NOT NULL UNIQUE,
  is_private    INTEGER   NOT NULL DEFAULT 0,
  created_at    BIGINT    NOT NULL DEFAULT EXTRACT(EPOCH FROM NOW())::BIGINT,
  updated_at    BIGINT    NOT NULL DEFAULT EXTRACT(EPOCH FROM NOW())::BIGINT
);
CREATE INDEX IF NOT EXISTS idx_users_username    ON users(username);
CREATE INDEX IF NOT EXISTS idx_users_friend_code ON users(friend_code);

-- Groups (must be before spots because spots references groups)
CREATE TABLE IF NOT EXISTS groups (
  id           BIGSERIAL PRIMARY KEY,
  name         TEXT      NOT NULL,
  description  TEXT,
  avatar_emoji TEXT      NOT NULL DEFAULT '👥',
  owner_id     BIGINT    NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  invite_code  TEXT      NOT NULL UNIQUE,
  created_at   BIGINT    NOT NULL DEFAULT EXTRACT(EPOCH FROM NOW())::BIGINT
);
CREATE INDEX IF NOT EXISTS idx_groups_owner_id    ON groups(owner_id);
CREATE INDEX IF NOT EXISTS idx_groups_invite_code ON groups(invite_code);

-- Spots
CREATE TABLE IF NOT EXISTS spots (
  id            BIGSERIAL PRIMARY KEY,
  user_id       BIGINT    NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title         TEXT,
  description   TEXT,
  media_url     TEXT,
  media_type    TEXT      NOT NULL DEFAULT 'image',
  lat           FLOAT8    NOT NULL,
  lng           FLOAT8    NOT NULL,
  category      TEXT      NOT NULL DEFAULT 'vibe',
  visibility    INTEGER   NOT NULL DEFAULT 0,
  group_id      BIGINT    REFERENCES groups(id) ON DELETE SET NULL,
  parent_spot_id BIGINT   REFERENCES spots(id) ON DELETE SET NULL,
  like_count    INTEGER   NOT NULL DEFAULT 0,
  comment_count INTEGER   NOT NULL DEFAULT 0,
  spotted_count INTEGER   NOT NULL DEFAULT 0,
  created_at    BIGINT    NOT NULL DEFAULT EXTRACT(EPOCH FROM NOW())::BIGINT,
  updated_at    BIGINT    NOT NULL DEFAULT EXTRACT(EPOCH FROM NOW())::BIGINT
);
CREATE INDEX IF NOT EXISTS idx_spots_user_id    ON spots(user_id);
CREATE INDEX IF NOT EXISTS idx_spots_lat_lng    ON spots(lat, lng);
CREATE INDEX IF NOT EXISTS idx_spots_category   ON spots(category);
CREATE INDEX IF NOT EXISTS idx_spots_created_at ON spots(created_at DESC);

-- Spot Likes
CREATE TABLE IF NOT EXISTS spot_likes (
  id         BIGSERIAL PRIMARY KEY,
  spot_id    BIGINT    NOT NULL REFERENCES spots(id) ON DELETE CASCADE,
  user_id    BIGINT    NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at BIGINT    NOT NULL DEFAULT EXTRACT(EPOCH FROM NOW())::BIGINT,
  UNIQUE(spot_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_spot_likes_spot_id ON spot_likes(spot_id);
CREATE INDEX IF NOT EXISTS idx_spot_likes_user_id ON spot_likes(user_id);

-- Spot Comments
CREATE TABLE IF NOT EXISTS spot_comments (
  id          BIGSERIAL PRIMARY KEY,
  spot_id     BIGINT    NOT NULL REFERENCES spots(id) ON DELETE CASCADE,
  user_id     BIGINT    NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  parent_id   BIGINT    REFERENCES spot_comments(id) ON DELETE CASCADE,
  content     TEXT      NOT NULL,
  like_count  INTEGER   NOT NULL DEFAULT 0,
  created_at  BIGINT    NOT NULL DEFAULT EXTRACT(EPOCH FROM NOW())::BIGINT
);
CREATE INDEX IF NOT EXISTS idx_comments_spot_id   ON spot_comments(spot_id);
CREATE INDEX IF NOT EXISTS idx_comments_parent_id ON spot_comments(parent_id);

-- Comment Likes
CREATE TABLE IF NOT EXISTS comment_likes (
  id         BIGSERIAL PRIMARY KEY,
  comment_id BIGINT    NOT NULL REFERENCES spot_comments(id) ON DELETE CASCADE,
  user_id    BIGINT    NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at BIGINT    NOT NULL DEFAULT EXTRACT(EPOCH FROM NOW())::BIGINT,
  UNIQUE(comment_id, user_id)
);

-- Sub Posts
CREATE TABLE IF NOT EXISTS sub_posts (
  id         BIGSERIAL PRIMARY KEY,
  spot_id    BIGINT    NOT NULL REFERENCES spots(id) ON DELETE CASCADE,
  user_id    BIGINT    NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  media_url  TEXT      NOT NULL,
  caption    TEXT,
  created_at BIGINT    NOT NULL DEFAULT EXTRACT(EPOCH FROM NOW())::BIGINT
);
CREATE INDEX IF NOT EXISTS idx_sub_posts_spot_id ON sub_posts(spot_id);

-- Friendships
CREATE TABLE IF NOT EXISTS friendships (
  id         BIGSERIAL PRIMARY KEY,
  requester  BIGINT    NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  addressee  BIGINT    NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status     TEXT      NOT NULL DEFAULT 'pending',
  created_at BIGINT    NOT NULL DEFAULT EXTRACT(EPOCH FROM NOW())::BIGINT,
  updated_at BIGINT    NOT NULL DEFAULT EXTRACT(EPOCH FROM NOW())::BIGINT,
  UNIQUE(requester, addressee)
);
CREATE INDEX IF NOT EXISTS idx_friendships_requester ON friendships(requester);
CREATE INDEX IF NOT EXISTS idx_friendships_addressee ON friendships(addressee);
CREATE INDEX IF NOT EXISTS idx_friendships_status    ON friendships(status);

-- Group Members
CREATE TABLE IF NOT EXISTS group_members (
  id         BIGSERIAL PRIMARY KEY,
  group_id   BIGINT    NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id    BIGINT    NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role       TEXT      NOT NULL DEFAULT 'member',
  joined_at  BIGINT    NOT NULL DEFAULT EXTRACT(EPOCH FROM NOW())::BIGINT,
  UNIQUE(group_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_group_members_group_id ON group_members(group_id);
CREATE INDEX IF NOT EXISTS idx_group_members_user_id  ON group_members(user_id);

-- Messages
CREATE TABLE IF NOT EXISTS messages (
  id             BIGSERIAL PRIMARY KEY,
  group_id       BIGINT    REFERENCES groups(id) ON DELETE CASCADE,
  sender_id      BIGINT    NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  receiver_id    BIGINT    REFERENCES users(id) ON DELETE CASCADE,
  content        TEXT,
  media_url      TEXT,
  shared_spot_id BIGINT    REFERENCES spots(id) ON DELETE SET NULL,
  reply_to_id    BIGINT    REFERENCES messages(id) ON DELETE SET NULL,
  created_at     BIGINT    NOT NULL DEFAULT EXTRACT(EPOCH FROM NOW())::BIGINT
);
CREATE INDEX IF NOT EXISTS idx_messages_group_id    ON messages(group_id);
CREATE INDEX IF NOT EXISTS idx_messages_sender_id   ON messages(sender_id);
CREATE INDEX IF NOT EXISTS idx_messages_receiver_id ON messages(receiver_id);
CREATE INDEX IF NOT EXISTS idx_messages_created_at  ON messages(created_at DESC);

-- ============================================================
-- Triggers: keep like_count / comment_count in sync
-- ============================================================

CREATE OR REPLACE FUNCTION trg_spot_like_insert() RETURNS TRIGGER AS $$
BEGIN
  UPDATE spots SET like_count = like_count + 1 WHERE id = NEW.spot_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION trg_spot_like_delete() RETURNS TRIGGER AS $$
BEGIN
  UPDATE spots SET like_count = GREATEST(0, like_count - 1) WHERE id = OLD.spot_id;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION trg_spot_comment_insert() RETURNS TRIGGER AS $$
BEGIN
  UPDATE spots SET comment_count = comment_count + 1 WHERE id = NEW.spot_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION trg_spot_comment_delete() RETURNS TRIGGER AS $$
BEGIN
  UPDATE spots SET comment_count = GREATEST(0, comment_count - 1) WHERE id = OLD.spot_id;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_like_insert   ON spot_likes;
DROP TRIGGER IF EXISTS trg_like_delete   ON spot_likes;
DROP TRIGGER IF EXISTS trg_comment_insert ON spot_comments;
DROP TRIGGER IF EXISTS trg_comment_delete ON spot_comments;

CREATE TRIGGER trg_like_insert    AFTER INSERT ON spot_likes    FOR EACH ROW EXECUTE FUNCTION trg_spot_like_insert();
CREATE TRIGGER trg_like_delete    AFTER DELETE ON spot_likes    FOR EACH ROW EXECUTE FUNCTION trg_spot_like_delete();
CREATE TRIGGER trg_comment_insert AFTER INSERT ON spot_comments FOR EACH ROW EXECUTE FUNCTION trg_spot_comment_insert();
CREATE TRIGGER trg_comment_delete AFTER DELETE ON spot_comments FOR EACH ROW EXECUTE FUNCTION trg_spot_comment_delete();

-- ============================================================
-- Disable Row-Level Security (server uses service_role key)
-- ============================================================
ALTER TABLE users          DISABLE ROW LEVEL SECURITY;
ALTER TABLE spots          DISABLE ROW LEVEL SECURITY;
ALTER TABLE spot_likes     DISABLE ROW LEVEL SECURITY;
ALTER TABLE spot_comments  DISABLE ROW LEVEL SECURITY;
ALTER TABLE comment_likes  DISABLE ROW LEVEL SECURITY;
ALTER TABLE sub_posts      DISABLE ROW LEVEL SECURITY;
ALTER TABLE friendships    DISABLE ROW LEVEL SECURITY;
ALTER TABLE groups         DISABLE ROW LEVEL SECURITY;
ALTER TABLE group_members  DISABLE ROW LEVEL SECURITY;
ALTER TABLE messages       DISABLE ROW LEVEL SECURITY;
