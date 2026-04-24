PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT    NOT NULL UNIQUE,
  password_hash TEXT    NOT NULL,
  display_name  TEXT,
  avatar_emoji  TEXT    NOT NULL DEFAULT '🔥',
  bio           TEXT,
  friend_code   TEXT    NOT NULL UNIQUE,
  is_private    INTEGER NOT NULL DEFAULT 0,
  created_at    INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at    INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_users_username    ON users(username);
CREATE INDEX IF NOT EXISTS idx_users_friend_code ON users(friend_code);

CREATE TABLE IF NOT EXISTS spots (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title         TEXT,
  description   TEXT,
  media_url     TEXT,
  media_type    TEXT    NOT NULL DEFAULT 'image',
  lat           REAL    NOT NULL,
  lng           REAL    NOT NULL,
  category      TEXT    NOT NULL DEFAULT 'vibe',
  visibility    INTEGER NOT NULL DEFAULT 0,
  group_id      INTEGER REFERENCES groups(id) ON DELETE SET NULL,
  like_count    INTEGER NOT NULL DEFAULT 0,
  comment_count INTEGER NOT NULL DEFAULT 0,
  created_at    INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at    INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_spots_user_id    ON spots(user_id);
CREATE INDEX IF NOT EXISTS idx_spots_lat_lng    ON spots(lat, lng);
CREATE INDEX IF NOT EXISTS idx_spots_category   ON spots(category);
CREATE INDEX IF NOT EXISTS idx_spots_created_at ON spots(created_at DESC);

CREATE TABLE IF NOT EXISTS spot_likes (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  spot_id    INTEGER NOT NULL REFERENCES spots(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  UNIQUE(spot_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_spot_likes_spot_id ON spot_likes(spot_id);
CREATE INDEX IF NOT EXISTS idx_spot_likes_user_id ON spot_likes(user_id);

CREATE TABLE IF NOT EXISTS spot_comments (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  spot_id     INTEGER NOT NULL REFERENCES spots(id) ON DELETE CASCADE,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  parent_id   INTEGER REFERENCES spot_comments(id) ON DELETE CASCADE,
  content     TEXT    NOT NULL,
  like_count  INTEGER NOT NULL DEFAULT 0,
  created_at  INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_comments_spot_id   ON spot_comments(spot_id);
CREATE INDEX IF NOT EXISTS idx_comments_parent_id ON spot_comments(parent_id);

CREATE TABLE IF NOT EXISTS comment_likes (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  comment_id INTEGER NOT NULL REFERENCES spot_comments(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  UNIQUE(comment_id, user_id)
);

CREATE TABLE IF NOT EXISTS sub_posts (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  spot_id    INTEGER NOT NULL REFERENCES spots(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  media_url  TEXT    NOT NULL,
  caption    TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_sub_posts_spot_id ON sub_posts(spot_id);

CREATE TABLE IF NOT EXISTS friendships (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  requester   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  addressee   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status      TEXT    NOT NULL DEFAULT 'pending',
  created_at  INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at  INTEGER NOT NULL DEFAULT (unixepoch()),
  UNIQUE(requester, addressee)
);
CREATE INDEX IF NOT EXISTS idx_friendships_requester ON friendships(requester);
CREATE INDEX IF NOT EXISTS idx_friendships_addressee ON friendships(addressee);
CREATE INDEX IF NOT EXISTS idx_friendships_status    ON friendships(status);

CREATE TABLE IF NOT EXISTS groups (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  name         TEXT    NOT NULL,
  description  TEXT,
  avatar_emoji TEXT    NOT NULL DEFAULT '👥',
  owner_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  invite_code  TEXT    NOT NULL UNIQUE,
  created_at   INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_groups_owner_id    ON groups(owner_id);
CREATE INDEX IF NOT EXISTS idx_groups_invite_code ON groups(invite_code);

CREATE TABLE IF NOT EXISTS group_members (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id   INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role       TEXT    NOT NULL DEFAULT 'member',
  joined_at  INTEGER NOT NULL DEFAULT (unixepoch()),
  UNIQUE(group_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_group_members_group_id ON group_members(group_id);
CREATE INDEX IF NOT EXISTS idx_group_members_user_id  ON group_members(user_id);

CREATE TABLE IF NOT EXISTS messages (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id       INTEGER REFERENCES groups(id) ON DELETE CASCADE,
  sender_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  receiver_id    INTEGER REFERENCES users(id) ON DELETE CASCADE,
  content        TEXT,
  media_url      TEXT,
  shared_spot_id INTEGER REFERENCES spots(id) ON DELETE SET NULL,
  reply_to_id    INTEGER REFERENCES messages(id) ON DELETE SET NULL,
  created_at     INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_messages_group_id    ON messages(group_id);
CREATE INDEX IF NOT EXISTS idx_messages_sender_id   ON messages(sender_id);
CREATE INDEX IF NOT EXISTS idx_messages_receiver_id ON messages(receiver_id);
CREATE INDEX IF NOT EXISTS idx_messages_created_at  ON messages(created_at DESC);

-- Denormalized counter triggers
CREATE TRIGGER IF NOT EXISTS trg_like_insert AFTER INSERT ON spot_likes
BEGIN UPDATE spots SET like_count = like_count + 1 WHERE id = NEW.spot_id; END;

CREATE TRIGGER IF NOT EXISTS trg_like_delete AFTER DELETE ON spot_likes
BEGIN UPDATE spots SET like_count = like_count - 1 WHERE id = OLD.spot_id; END;

CREATE TRIGGER IF NOT EXISTS trg_comment_insert AFTER INSERT ON spot_comments
BEGIN UPDATE spots SET comment_count = comment_count + 1 WHERE id = NEW.spot_id; END;

CREATE TRIGGER IF NOT EXISTS trg_comment_delete AFTER DELETE ON spot_comments
BEGIN UPDATE spots SET comment_count = comment_count - 1 WHERE id = OLD.spot_id; END;
