'use strict';

const router = require('express').Router();
const supabase = require('../db');
const { authenticateToken } = require('../middleware/auth');

function parseMaybeInt(value) {
  const n = parseInt(value, 10);
  return Number.isFinite(n) ? n : null;
}

function haversineMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatSpotRow(row) {
  const user = row.users || {};

  return {
    id: row.id,
    user_id: row.user_id,
    title: row.title,
    description: row.description,
    media_url: row.media_url,
    media_type: row.media_type || 'image',
    lat: row.lat,
    lng: row.lng,
    latitude: row.lat,
    longitude: row.lng,
    category: row.category,
    visibility: row.visibility,
    group_id: row.group_id,
    like_count: row.like_count || 0,
    comment_count: row.comment_count || 0,
    parent_spot_id: row.parent_spot_id || null,
    spotted_count: row.spotted_count || 0,
    created_at: row.created_at,
    updated_at: row.updated_at,
    username: user.username || null,
    display_name: user.display_name || null,
    avatar_emoji: user.avatar_emoji || null,
    author: {
      id: user.id || row.user_id,
      username: user.username || null,
      display_name: user.display_name || null,
      avatar_emoji: user.avatar_emoji || null,
    },
  };
}

function formatCommentRow(c, likedCommentIds) {
  const u = c.users || {};
  return {
    id: c.id,
    spot_id: c.spot_id,
    parent_id: c.parent_id,
    content: c.content,
    like_count: c.like_count || 0,
    created_at: c.created_at,
    liked: likedCommentIds.has(c.id),
    username: u.username || null,
    display_name: u.display_name || null,
    avatar_emoji: u.avatar_emoji || null,
    author: {
      id: c.user_id,
      username: u.username || null,
      display_name: u.display_name || null,
      avatar_emoji: u.avatar_emoji || null,
    },
  };
}

// ── Cluster helpers ───────────────────────────────────────────────────────────
function spotScore(spot) {
  return (spot.like_count || 0) * 2 + (spot.comment_count || 0) * 1.5;
}

function enrichRootWithCluster(root, children) {
  const rootScore = spotScore(root);
  let leader = null;
  let leaderScore = rootScore;
  for (const child of children) {
    const s = spotScore(child);
    if (s > leaderScore) {
      leaderScore = s;
      leader = child;
    }
  }

  const cluster_media_urls = [root, ...children]
    .filter((s) => s.media_url)
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .slice(0, 3)
    .map((s) => s.media_url);

  return {
    ...root,
    cluster_size: 1 + children.length,
    cluster_leader: leader,
    cluster_media_urls,
  };
}

// ── GET /spots/feed ──────────────────────────────────────────────────────────
// Smart ranked feed: engagement × recency × proximity × social boost
// Params: userId, lat, lng, limit (default 20), seen (comma-separated IDs)
router.get('/feed', async (req, res) => {
  try {
    const userId = parseMaybeInt(req.query.userId);
    const lat = parseFloat(req.query.lat);
    const lng = parseFloat(req.query.lng);
    const limit = Math.min(parseMaybeInt(req.query.limit) || 20, 50);
    const seenIds = new Set(
      (req.query.seen || '').split(',').map(Number).filter(Boolean)
    );
    const hasLocation = Number.isFinite(lat) && Number.isFinite(lng);

    // 1. Resolve friend IDs
    let friendIds = [];
    if (userId) {
      const { data: friendships } = await supabase
        .from('friendships')
        .select('requester, addressee')
        .eq('status', 'accepted')
        .or(`requester.eq.${userId},addressee.eq.${userId}`);
      friendIds = (friendships || []).map((f) =>
        f.requester === userId ? f.addressee : f.requester
      );
    }
    const friendSet = new Set(friendIds);

    // 2. Fetch eligible spots (last 7 days, root posts only)
    const sevenDaysAgo = Math.floor(Date.now() / 1000) - 7 * 24 * 3600;
    let query = supabase
      .from('spots')
      .select('*, users!user_id(id, username, display_name, avatar_emoji)')
      .is('parent_spot_id', null)
      .gte('created_at', sevenDaysAgo)
      .limit(400);

    if (userId && friendIds.length > 0) {
      query = query.or(
        `visibility.eq.0,and(visibility.eq.1,user_id.in.(${friendIds.join(',')})),user_id.eq.${userId}`
      );
    } else if (userId) {
      query = query.or(`visibility.eq.0,user_id.eq.${userId}`);
    } else {
      query = query.eq('visibility', 0);
    }

    const { data: rows, error } = await query;
    if (error) return res.status(500).json({ error: 'Failed to load feed' });

    const nowSec = Date.now() / 1000;
    const spots = (rows || []).map(formatSpotRow);

    // 3. Score each spot
    const scored = spots.map((spot) => {
      const createdSec = typeof spot.created_at === 'number'
        ? spot.created_at
        : new Date(spot.created_at).getTime() / 1000;
      const ageHours = Math.max((nowSec - createdSec) / 3600, 0.1);

      // Engagement: weighted sum of interactions
      const engagement =
        (spot.like_count || 0) * 3 +
        (spot.comment_count || 0) * 2 +
        (spot.spotted_count || 0) * 4;

      // Velocity: likes per hour → trending signal
      const velocity = (spot.like_count || 0) / ageHours;

      // Recency decay: exponential, half-life 36 hours
      const recency = Math.exp(-ageHours / 36);

      // Proximity boost
      let proximityBoost = 1.0;
      let distKm = null;
      if (hasLocation) {
        distKm = haversineMeters(lat, lng, spot.lat, spot.lng) / 1000;
        if (distKm < 0.5) proximityBoost = 3.0;
        else if (distKm < 1) proximityBoost = 2.5;
        else if (distKm < 5) proximityBoost = 1.8;
        else if (distKm < 20) proximityBoost = 1.3;
      }

      // Social boost: friends ranked up, own posts slightly deprioritized
      const isFriend = friendSet.has(spot.user_id);
      const isOwn = spot.user_id === userId;
      const socialBoost = isOwn ? 0.3 : isFriend ? 1.8 : 1.0;

      // Already seen → push near bottom
      const seenPenalty = seenIds.has(spot.id) ? 0.05 : 1.0;

      const finalScore =
        (engagement + velocity * 5) * recency * proximityBoost * socialBoost * seenPenalty;

      return { ...spot, _score: finalScore, _dist_km: distKm, _is_friend: isFriend };
    });

    // 4. Sort by score descending
    scored.sort((a, b) => b._score - a._score);

    // 5. Diversity pass: max 2 posts per author in the final feed
    const result = [];
    const authorCount = {};
    const overflow = [];
    for (const spot of scored) {
      const count = authorCount[spot.user_id] || 0;
      if (count < 2) {
        result.push(spot);
        authorCount[spot.user_id] = count + 1;
      } else {
        overflow.push(spot);
      }
      if (result.length >= limit) break;
    }
    // Fill remaining slots with overflow if needed
    for (const spot of overflow) {
      if (result.length >= limit) break;
      result.push(spot);
    }

    // 6. Attach liked status
    if (userId && result.length > 0) {
      const { data: likedRows } = await supabase
        .from('spot_likes')
        .select('spot_id')
        .in('spot_id', result.map((s) => s.id))
        .eq('user_id', userId);
      const likedSet = new Set((likedRows || []).map((r) => r.spot_id));
      result.forEach((s) => { s.liked = likedSet.has(s.id); });
    } else {
      result.forEach((s) => { s.liked = false; });
    }

    return res.json(result);
  } catch (err) {
    console.error('GET /spots/feed failed:', err);
    return res.status(500).json({ error: 'Failed to load feed' });
  }
});

// ── GET /spots ────────────────────────────────────────────────────────────────
router.get('/', async (req, res) => {
  try {
    const userId = parseMaybeInt(req.query.userId);
    let rawSpots = [];

    if (userId) {
      const { data: friendships, error: friendshipsError } = await supabase
        .from('friendships')
        .select('requester, addressee')
        .eq('status', 'accepted')
        .or(`requester.eq.${userId},addressee.eq.${userId}`);

      if (friendshipsError) {
        console.error('friendships query failed:', friendshipsError);
        return res.status(500).json({ error: 'Failed to load spots' });
      }

      const friendIds = (friendships || []).map((f) =>
        f.requester === userId ? f.addressee : f.requester
      );

      let query = supabase
        .from('spots')
        .select('*, users!user_id(id, username, display_name, avatar_emoji)')
        .order('created_at', { ascending: false });

      if (friendIds.length > 0) {
        query = query.or(
          `visibility.eq.0,and(visibility.eq.1,user_id.in.(${friendIds.join(',')})),user_id.eq.${userId}`
        );
      } else {
        query = query.or(`visibility.eq.0,user_id.eq.${userId}`);
      }

      const { data, error } = await query;
      if (error) {
        console.error('spots query failed:', error);
        return res.status(500).json({ error: 'Failed to load spots' });
      }
      rawSpots = data || [];
    } else {
      const { data, error } = await supabase
        .from('spots')
        .select('*, users!user_id(id, username, display_name, avatar_emoji)')
        .eq('visibility', 0)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('public spots query failed:', error);
        return res.status(500).json({ error: 'Failed to load spots' });
      }

      rawSpots = data || [];
    }

    const allSpots = rawSpots.map(formatSpotRow);

    // Group children by parent_spot_id (no N+1 — already loaded above)
    const childrenMap = {};
    for (const s of allSpots) {
      if (s.parent_spot_id) {
        if (!childrenMap[s.parent_spot_id]) childrenMap[s.parent_spot_id] = [];
        childrenMap[s.parent_spot_id].push(s);
      }
    }

    // Return only root spots, enriched with cluster data
    const rootSpots = allSpots
      .filter((s) => !s.parent_spot_id)
      .map((root) => enrichRootWithCluster(root, childrenMap[root.id] || []));

    if (userId && rootSpots.length > 0) {
      const { data: likedRows, error: likedError } = await supabase
        .from('spot_likes')
        .select('spot_id')
        .in('spot_id', rootSpots.map((s) => s.id))
        .eq('user_id', userId);

      if (!likedError) {
        const likedSet = new Set((likedRows || []).map((r) => r.spot_id));
        rootSpots.forEach((s) => { s.liked = likedSet.has(s.id); });
      } else {
        rootSpots.forEach((s) => { s.liked = false; });
      }
    } else {
      rootSpots.forEach((s) => { s.liked = false; });
    }

    return res.json(rootSpots);
  } catch (error) {
    console.error('GET /spots failed:', error);
    return res.status(500).json({ error: 'Failed to load spots' });
  }
});

router.get('/nearby', async (req, res) => {
  try {
    const lat = parseFloat(req.query.lat);
    const lng = parseFloat(req.query.lng);
    const radius = parseFloat(req.query.radius) || 800;

    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return res.status(400).json({ error: 'lat and lng are required' });
    }

    const latDelta = (radius / 111320) * 1.1;
    const lngDelta =
      (radius / (111320 * Math.cos((lat * Math.PI) / 180))) * 1.1;

    const { data: rows, error } = await supabase
      .from('spots')
      .select('*, users!user_id(id, username, display_name, avatar_emoji)')
      .eq('visibility', 0)
      .gte('lat', lat - latDelta)
      .lte('lat', lat + latDelta)
      .gte('lng', lng - lngDelta)
      .lte('lng', lng + lngDelta)
      .order('created_at', { ascending: false })
      .limit(40);

    if (error) {
      console.error('nearby query failed:', error);
      return res.status(500).json({ error: 'Failed to load nearby spots' });
    }

    const nearby = (rows || [])
      .map((r) => ({
        ...formatSpotRow(r),
        distance_meters: Math.round(haversineMeters(lat, lng, r.lat, r.lng)),
      }))
      .filter((r) => r.distance_meters <= radius)
      .sort((a, b) => a.distance_meters - b.distance_meters);

    return res.json({ nearby: nearby[0] || null });
  } catch (error) {
    console.error('GET /spots/nearby failed:', error);
    return res.status(500).json({ error: 'Failed to load nearby spots' });
  }
});

// ── GET /spots/map — Algorithm-scored root spots ──────────────────────────────
router.get('/map', async (req, res) => {
  try {
    const lat = parseFloat(req.query.lat);
    const lng = parseFloat(req.query.lng);
    const radius = parseFloat(req.query.radius) || 5000;
    const limit = Math.min(parseMaybeInt(req.query.limit) || 30, 100);
    const userId = parseMaybeInt(req.query.userId);
    const category = req.query.category || null;

    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return res.status(400).json({ error: 'lat and lng are required' });
    }

    const latDelta = (radius / 111320) * 1.2;
    const lngDelta = (radius / (111320 * Math.cos((lat * Math.PI) / 180))) * 1.2;

    let query = supabase
      .from('spots')
      .select('*, users!user_id(id, username, display_name, avatar_emoji)')
      .eq('visibility', 0)
      .gte('lat', lat - latDelta)
      .lte('lat', lat + latDelta)
      .gte('lng', lng - lngDelta)
      .lte('lng', lng + lngDelta)
      .order('created_at', { ascending: false });

    if (category) query = query.eq('category', category);

    const { data: rows, error } = await query;
    if (error) {
      console.error('GET /spots/map query failed:', error);
      return res.status(500).json({ error: 'Failed to load map spots' });
    }

    const allSpots = (rows || []).map(formatSpotRow);

    // Group children
    const childrenMap = {};
    for (const s of allSpots) {
      if (s.parent_spot_id) {
        if (!childrenMap[s.parent_spot_id]) childrenMap[s.parent_spot_id] = [];
        childrenMap[s.parent_spot_id].push(s);
      }
    }

    const nowSec = Date.now() / 1000;

    const scored = allSpots
      .filter((s) => !s.parent_spot_id)
      .map((root) => {
        const dist = haversineMeters(lat, lng, root.lat, root.lng);
        if (dist > radius) return null;

        const base_score =
          (root.like_count || 0) * 2 +
          (root.comment_count || 0) * 1.5 +
          (root.spotted_count || 0) * 3;

        const createdSec = new Date(root.created_at).getTime() / 1000;
        const recency_hours = (nowSec - createdSec) / 3600;
        const recency_factor = 1 / (1 + recency_hours * 0.05);
        const distance_km = dist / 1000;
        const distance_factor = 1 / (1 + distance_km * 0.3);
        const final_score = base_score * recency_factor * distance_factor;

        return {
          ...enrichRootWithCluster(root, childrenMap[root.id] || []),
          distance_meters: Math.round(dist),
          algorithm_score: final_score,
        };
      })
      .filter(Boolean)
      .sort((a, b) => b.algorithm_score - a.algorithm_score)
      .slice(0, limit);

    if (userId && scored.length > 0) {
      const { data: likedRows } = await supabase
        .from('spot_likes')
        .select('spot_id')
        .in('spot_id', scored.map((s) => s.id))
        .eq('user_id', userId);
      const likedSet = new Set((likedRows || []).map((r) => r.spot_id));
      scored.forEach((s) => { s.liked = likedSet.has(s.id); });
    } else {
      scored.forEach((s) => { s.liked = false; });
    }

    return res.json(scored);
  } catch (error) {
    console.error('GET /spots/map failed:', error);
    return res.status(500).json({ error: 'Failed to load map spots' });
  }
});

// ── GET /spots/:id ────────────────────────────────────────────────────────────
router.get('/:id', async (req, res) => {
  try {
    const spotId = parseMaybeInt(req.params.id);
    const userId = parseMaybeInt(req.query.userId);

    if (!spotId) return res.status(400).json({ error: 'Invalid spot id' });

    const { data: row, error: spotError } = await supabase
      .from('spots')
      .select('*, users!user_id(id, username, display_name, avatar_emoji)')
      .eq('id', spotId)
      .maybeSingle();

    if (spotError) {
      console.error('spot query failed:', spotError);
      return res.status(500).json({ error: 'Failed to load spot' });
    }

    if (!row) return res.status(404).json({ error: 'Spot not found' });

    const spot = formatSpotRow(row);

    if (userId) {
      const { data: likeRow } = await supabase
        .from('spot_likes')
        .select('id')
        .eq('spot_id', spotId)
        .eq('user_id', userId)
        .maybeSingle();
      spot.liked = !!likeRow;
    } else {
      spot.liked = false;
    }

    const { data: subPosts } = await supabase
      .from('sub_posts')
      .select('*')
      .eq('spot_id', spotId)
      .order('created_at', { ascending: true });
    spot.sub_posts = subPosts || [];

    const { data: spottedRows, error: spottedError } = await supabase
      .from('spots')
      .select('*, users!user_id(id, username, display_name, avatar_emoji)')
      .eq('parent_spot_id', spotId)
      .order('created_at', { ascending: true });

    // Also find nearby spots (within 50m) that aren't children via parent_spot_id
    // This covers client-side-clustered posts that share a location
    let nearbyRows = [];
    if (spot.lat != null && spot.lng != null) {
      const RADIUS = 50; // meters
      const latDelta = RADIUS / 111320;
      const lngDelta = RADIUS / (111320 * Math.cos(spot.lat * Math.PI / 180));
      const { data: nr } = await supabase
        .from('spots')
        .select('*, users!user_id(id, username, display_name, avatar_emoji)')
        .neq('id', spotId)
        .is('parent_spot_id', null) // don't double-count explicit children
        .gte('lat', spot.lat - latDelta)
        .lte('lat', spot.lat + latDelta)
        .gte('lng', spot.lng - lngDelta)
        .lte('lng', spot.lng + lngDelta);
      nearbyRows = (nr || []).filter(r =>
        haversineMeters(spot.lat, spot.lng, r.lat, r.lng) <= RADIUS
      );
    }

    if (spottedError) {
      console.error('spotted_here query failed:', spottedError);
      spot.spotted_here = [];
    } else {
      // Merge explicit children + nearby spots, deduplicate by id
      const seen = new Set();
      const allSpotted = [...(spottedRows || []), ...nearbyRows].filter(r => {
        if (seen.has(r.id)) return false;
        seen.add(r.id);
        return true;
      });
      // Sort by score desc, attach cluster_score + is_cluster_leader
      const spottedFormatted = allSpotted.map(formatSpotRow);
      const rootClusterScore = spotScore(spot);
      const allScores = [rootClusterScore, ...spottedFormatted.map(spotScore)];
      const maxScore = Math.max(...allScores);

      spot.spotted_here = spottedFormatted
        .map((s) => {
          const cs = spotScore(s);
          return { ...s, cluster_score: cs, is_cluster_leader: cs === maxScore && cs > rootClusterScore };
        })
        .sort((a, b) => b.cluster_score - a.cluster_score);

      // Mark root as cluster leader if it has the highest score
      spot.cluster_score = rootClusterScore;
      spot.is_cluster_leader = rootClusterScore === maxScore;
    }

    if (userId && spot.spotted_here.length > 0) {
      const { data: likedRows } = await supabase
        .from('spot_likes')
        .select('spot_id')
        .in('spot_id', spot.spotted_here.map((s) => s.id))
        .eq('user_id', userId);
      const likedSet = new Set((likedRows || []).map((r) => r.spot_id));
      spot.spotted_here = spot.spotted_here.map((s) => ({ ...s, liked: likedSet.has(s.id) }));
    } else {
      spot.spotted_here = spot.spotted_here.map((s) => ({ ...s, liked: false }));
    }

    const { data: comments, error: commentsError } = await supabase
      .from('spot_comments')
      .select('*, users!user_id(id, username, display_name, avatar_emoji)')
      .eq('spot_id', spotId)
      .is('parent_id', null)
      .order('created_at', { ascending: true });

    const { data: replies, error: repliesError } = await supabase
      .from('spot_comments')
      .select('*, users!user_id(id, username, display_name, avatar_emoji)')
      .eq('spot_id', spotId)
      .not('parent_id', 'is', null)
      .order('created_at', { ascending: true });

    if (commentsError || repliesError) {
      console.error('comments query failed:', commentsError || repliesError);
      spot.comments = [];
      return res.json(spot);
    }

    const allCommentIds = [...(comments || []), ...(replies || [])].map((c) => c.id);

    let likedCommentIds = new Set();
    if (userId && allCommentIds.length > 0) {
      const { data: likedRows } = await supabase
        .from('comment_likes')
        .select('comment_id')
        .in('comment_id', allCommentIds)
        .eq('user_id', userId);
      likedCommentIds = new Set((likedRows || []).map((r) => r.comment_id));
    }

    const replyMap = {};
    for (const reply of replies || []) {
      if (!replyMap[reply.parent_id]) replyMap[reply.parent_id] = [];
      replyMap[reply.parent_id].push(formatCommentRow(reply, likedCommentIds));
    }

    spot.comments = (comments || []).map((comment) => ({
      ...formatCommentRow(comment, likedCommentIds),
      replies: replyMap[comment.id] || [],
    }));

    return res.json(spot);
  } catch (error) {
    console.error('GET /spots/:id failed:', error);
    return res.status(500).json({ error: 'Failed to load spot' });
  }
});

router.post('/', authenticateToken, async (req, res) => {
  try {
    const {
      title,
      description,
      media_url,
      media_type,
      lat,
      lng,
      category,
      visibility,
      group_id,
    } = req.body || {};

    const userId = req.user.userId;

    if (!title || lat == null || lng == null) {
      return res.status(400).json({ error: 'title, lat, and lng are required' });
    }

    // ── Clustering: find nearest public root spot within 10 m ─────────────────
    let parentSpotId = null;
    const BB = 0.0002; // ~22 m bounding box

    const { data: nearbyRoots } = await supabase
      .from('spots')
      .select('id, user_id, lat, lng, spotted_count')
      .is('parent_spot_id', null)
      .eq('visibility', 0)
      .gte('lat', lat - BB)
      .lte('lat', lat + BB)
      .gte('lng', lng - BB)
      .lte('lng', lng + BB);

    if (nearbyRoots && nearbyRoots.length > 0) {
      // Exclude own spots, filter to ≤ 10 m, pick nearest
      const candidates = nearbyRoots
        .filter((r) => r.user_id !== userId)
        .map((r) => ({ ...r, dist: haversineMeters(lat, lng, r.lat, r.lng) }))
        .filter((r) => r.dist <= 10)
        .sort((a, b) => a.dist - b.dist);

      if (candidates.length > 0) {
        const nearest = candidates[0];
        parentSpotId = nearest.id;
        // Increment spotted_count on root
        await supabase
          .from('spots')
          .update({ spotted_count: (nearest.spotted_count || 0) + 1 })
          .eq('id', nearest.id);
      }
    }
    // ─────────────────────────────────────────────────────────────────────────

    const { data: inserted, error: insertError } = await supabase
      .from('spots')
      .insert({
        user_id: userId,
        title,
        description: description || null,
        media_url: media_url || null,
        media_type: media_type || 'image',
        lat,
        lng,
        category: category || 'vibe',
        visibility: visibility ?? 0,
        group_id: group_id || null,
        parent_spot_id: parentSpotId,
      })
      .select('*, users!user_id(id, username, display_name, avatar_emoji)')
      .single();

    if (insertError) {
      console.error('insert spot failed:', insertError);
      return res.status(500).json({ error: 'Failed to create spot' });
    }

    const spot = formatSpotRow(inserted);
    spot.liked = false;
    spot.sub_posts = [];
    spot.spotted_here = [];

    return res.status(201).json(spot);
  } catch (error) {
    console.error('POST /spots failed:', error);
    return res.status(500).json({ error: 'Failed to create spot' });
  }
});

router.post('/:id/like', authenticateToken, async (req, res) => {
  try {
    const spotId = parseMaybeInt(req.params.id);
    const userId = req.user.userId;

    if (!spotId) return res.status(400).json({ error: 'Invalid spot id' });

    const { data: spot } = await supabase
      .from('spots')
      .select('id, like_count')
      .eq('id', spotId)
      .maybeSingle();

    if (!spot) return res.status(404).json({ error: 'Spot not found' });

    const { data: existing } = await supabase
      .from('spot_likes')
      .select('id')
      .eq('spot_id', spotId)
      .eq('user_id', userId)
      .maybeSingle();

    let liked;
    let newCount;

    if (existing) {
      await supabase.from('spot_likes').delete().eq('spot_id', spotId).eq('user_id', userId);
      newCount = Math.max(0, (spot.like_count || 0) - 1);
      await supabase.from('spots').update({ like_count: newCount }).eq('id', spotId);
      liked = false;
    } else {
      await supabase.from('spot_likes').insert({ spot_id: spotId, user_id: userId });
      newCount = (spot.like_count || 0) + 1;
      await supabase.from('spots').update({ like_count: newCount }).eq('id', spotId);
      liked = true;
    }

    return res.json({ liked, like_count: newCount });
  } catch (error) {
    console.error('POST /spots/:id/like failed:', error);
    return res.status(500).json({ error: 'Failed to toggle like' });
  }
});

router.get('/:id/comments', async (req, res) => {
  try {
    const spotId = parseMaybeInt(req.params.id);
    const userId = parseMaybeInt(req.query.userId);

    if (!spotId) return res.status(400).json({ error: 'Invalid spot id' });

    const { data: spotCheck } = await supabase
      .from('spots')
      .select('id')
      .eq('id', spotId)
      .maybeSingle();

    if (!spotCheck) return res.status(404).json({ error: 'Spot not found' });

    const { data: comments, error: commentsError } = await supabase
      .from('spot_comments')
      .select('*, users!user_id(id, username, display_name, avatar_emoji)')
      .eq('spot_id', spotId)
      .is('parent_id', null)
      .order('created_at', { ascending: true });

    const { data: replies, error: repliesError } = await supabase
      .from('spot_comments')
      .select('*, users!user_id(id, username, display_name, avatar_emoji)')
      .eq('spot_id', spotId)
      .not('parent_id', 'is', null)
      .order('created_at', { ascending: true });

    if (commentsError || repliesError) {
      console.error('GET comments failed:', commentsError || repliesError);
      return res.status(500).json({ error: 'Failed to load comments' });
    }

    const allIds = [...(comments || []), ...(replies || [])].map((c) => c.id);
    let likedCommentIds = new Set();

    if (userId && allIds.length > 0) {
      const { data: likedRows } = await supabase
        .from('comment_likes')
        .select('comment_id')
        .in('comment_id', allIds)
        .eq('user_id', userId);
      likedCommentIds = new Set((likedRows || []).map((r) => r.comment_id));
    }

    const replyMap = {};
    for (const reply of replies || []) {
      if (!replyMap[reply.parent_id]) replyMap[reply.parent_id] = [];
      replyMap[reply.parent_id].push(formatCommentRow(reply, likedCommentIds));
    }

    const threaded = (comments || []).map((comment) => ({
      ...formatCommentRow(comment, likedCommentIds),
      replies: replyMap[comment.id] || [],
    }));

    return res.json(threaded);
  } catch (error) {
    console.error('GET /spots/:id/comments failed:', error);
    return res.status(500).json({ error: 'Failed to load comments' });
  }
});

router.post('/:id/comments', authenticateToken, async (req, res) => {
  try {
    const spotId = parseMaybeInt(req.params.id);
    const userId = req.user.userId;
    const { content, parent_id } = req.body || {};

    if (!spotId) return res.status(400).json({ error: 'Invalid spot id' });

    if (!content || !content.trim()) {
      return res.status(400).json({ error: 'content is required' });
    }

    const { data: spotCheck } = await supabase
      .from('spots')
      .select('id, comment_count')
      .eq('id', spotId)
      .maybeSingle();

    if (!spotCheck) return res.status(404).json({ error: 'Spot not found' });

    if (parent_id) {
      const { data: parent } = await supabase
        .from('spot_comments')
        .select('id')
        .eq('id', parent_id)
        .eq('spot_id', spotId)
        .maybeSingle();
      if (!parent) return res.status(400).json({ error: 'Parent comment not found' });
    }

    const { data: newComment, error } = await supabase
      .from('spot_comments')
      .insert({
        spot_id: spotId,
        user_id: userId,
        parent_id: parent_id || null,
        content: content.trim(),
      })
      .select('*, users!user_id(id, username, display_name, avatar_emoji)')
      .single();

    if (error) {
      console.error('insert comment failed:', error);
      return res.status(500).json({ error: 'Failed to create comment' });
    }

    await supabase
      .from('spots')
      .update({ comment_count: (spotCheck.comment_count || 0) + 1 })
      .eq('id', spotId);

    return res.status(201).json({
      ...formatCommentRow(newComment, new Set()),
      replies: [],
    });
  } catch (error) {
    console.error('POST /spots/:id/comments failed:', error);
    return res.status(500).json({ error: 'Failed to create comment' });
  }
});

router.delete('/:id', authenticateToken, async (req, res) => {
  try {
    const spotId = parseMaybeInt(req.params.id);
    const userId = req.user.userId;

    if (!spotId) return res.status(400).json({ error: 'Invalid spot id' });

    const { data: spot } = await supabase
      .from('spots')
      .select('id, user_id')
      .eq('id', spotId)
      .maybeSingle();

    if (!spot) return res.status(404).json({ error: 'Spot not found' });
    if (spot.user_id !== userId) return res.status(403).json({ error: 'Forbidden' });

    await supabase.from('spots').delete().eq('id', spotId);
    return res.json({ success: true });
  } catch (error) {
    console.error('DELETE /spots/:id failed:', error);
    return res.status(500).json({ error: 'Failed to delete spot' });
  }
});

module.exports = router;
