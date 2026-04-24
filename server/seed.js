'use strict';

require('dotenv').config();
const bcrypt = require('bcryptjs');
const supabase = require('./db');

const PASS_HASH = bcrypt.hashSync('seed1234', 10);

const USERS = [
  { username: 'luna_vibes',   display_name: 'Luna',       avatar_emoji: '🌙', bio: 'Nachtschwärmerin & Stadtentdeckerin',   friend_code: 'LUNA7K2A' },
  { username: 'max_explorer', display_name: 'Max',        avatar_emoji: '🎒', bio: 'Immer auf Achse',                       friend_code: 'MAXPX3B' },
  { username: 'sara_snap',    display_name: 'Sara',       avatar_emoji: '📸', bio: 'Photography is my language',            friend_code: 'SARAF4C' },
  { username: 'ben_beats',    display_name: 'Ben',        avatar_emoji: '🎧', bio: 'Musik • Techno • Berlin',               friend_code: 'BENQ5D' },
  { username: 'mia_moves',    display_name: 'Mia',        avatar_emoji: '💃', bio: 'Tanz makes everything better',          friend_code: 'MIAR6E' },
  { username: 'felix_food',   display_name: 'Felix',      avatar_emoji: '🍜', bio: 'Foodie auf der Suche nach dem besten Ramen', friend_code: 'FELX7F' },
  { username: 'lena_light',   display_name: 'Lena',       avatar_emoji: '✨', bio: 'Sunset chaser',                        friend_code: 'LENA8G' },
  { username: 'timo_trail',   display_name: 'Timo',       avatar_emoji: '🚵', bio: 'MTB & Kaffee',                         friend_code: 'TIMX9H' },
  { username: 'nora_night',   display_name: 'Nora',       avatar_emoji: '🦋', bio: 'Bücher & Rooftops',                    friend_code: 'NORA0I' },
  { username: 'kai_kicks',    display_name: 'Kai',        avatar_emoji: '👟', bio: 'Sneaker culture & Street art',         friend_code: 'KAIXAJ' },
];

const SPOTS = [
  { username: 'luna_vibes',   title: 'Geheime Rooftop Bar',     description: 'Bester Blick über die Stadt, kaum Touristen 🌆',   lat: 52.5200, lng: 13.4050, category: 'bar',     visibility: 0 },
  { username: 'max_explorer', title: 'Verlassene Industriehalle', description: 'Urbex-Spot mit krassen Graffitis, early morning 🏚️', lat: 52.5170, lng: 13.3880, category: 'urban',   visibility: 0 },
  { username: 'sara_snap',    title: 'Golden Hour Spot',        description: 'Perfekte Lichtverhältnisse ab 18 Uhr 📸',           lat: 52.5145, lng: 13.3501, category: 'vibe',    visibility: 0 },
  { username: 'ben_beats',    title: 'Berghain Schlange Hack',  description: 'Dieser Eingang hat fast nie Schlange 🎶',           lat: 52.5114, lng: 13.4407, category: 'club',    visibility: 0 },
  { username: 'mia_moves',    title: 'Open Air Tanzfläche',     description: 'Sonntags ab 14 Uhr, einfach hingehen 💃',           lat: 52.5100, lng: 13.3550, category: 'vibe',    visibility: 0 },
  { username: 'felix_food',   title: 'Bestes Ramen der Stadt',  description: 'Kein Hype, einfach gut – kein Schild 🍜',          lat: 52.5260, lng: 13.4130, category: 'food',    visibility: 0 },
  { username: 'lena_light',   title: 'Sonnenuntergang Brücke',  description: 'Jeden Abend ein anderes Farbenspiel 🌅',            lat: 52.5016, lng: 13.3955, category: 'vibe',    visibility: 0 },
  { username: 'timo_trail',   title: 'Tempelhofer Geheimweg',   description: 'MTB Trail den kaum jemand kennt 🚵',               lat: 52.4731, lng: 13.4027, category: 'sport',   visibility: 0 },
  { username: 'nora_night',   title: 'Bookshop Rooftop',        description: 'Kleine Buchhandlung mit geheimer Dachterrasse 📚',  lat: 52.5318, lng: 13.3841, category: 'chill',   visibility: 0 },
  { username: 'kai_kicks',    title: 'Street Art Wall',         description: 'Neue Pieces jede Woche, must-see 🎨',              lat: 52.5065, lng: 13.4213, category: 'art',     visibility: 0 },
];

const FRIENDSHIPS = [
  ['luna_vibes',   'max_explorer'],
  ['luna_vibes',   'sara_snap'],
  ['max_explorer', 'ben_beats'],
  ['sara_snap',    'mia_moves'],
  ['felix_food',   'lena_light'],
  ['timo_trail',   'kai_kicks'],
  ['nora_night',   'luna_vibes'],
];

const COMMENTS = [
  { spot_title: 'Geheime Rooftop Bar',       username: 'max_explorer', content: 'Omg war da letzte Woche – abso lut surreal 🔥' },
  { spot_title: 'Geheime Rooftop Bar',       username: 'sara_snap',    content: 'Hab da meine besten Fotos gemacht' },
  { spot_title: 'Golden Hour Spot',          username: 'luna_vibes',   content: 'Danke für den Tipp, heute hingefahren 🌅' },
  { spot_title: 'Bestes Ramen der Stadt',    username: 'mia_moves',    content: 'Das Tonkotsu ist ein TRAUM' },
  { spot_title: 'Open Air Tanzfläche',       username: 'ben_beats',    content: 'Wer ist nächsten Sonntag dabei?' },
  { spot_title: 'Street Art Wall',           username: 'nora_night',   content: 'Neues Piece von nem Berliner Künstler seit heute 👀' },
  { spot_title: 'Berghain Schlange Hack',    username: 'timo_trail',   content: 'Funktioniert das immer noch??' },
  { spot_title: 'Sonnenuntergang Brücke',    username: 'kai_kicks',    content: 'Gestern war der Himmel pink und orange – unreal' },
];

async function seed() {
  console.log('🌱 Starting seed...\n');

  // ── 1. Insert users ──────────────────────────────────────────────
  console.log('📥 Inserting users...');
  const usersToInsert = USERS.map((u) => ({ ...u, password_hash: PASS_HASH }));
  const { data: createdUsers, error: usersErr } = await supabase
    .from('users')
    .upsert(usersToInsert, { onConflict: 'username' })
    .select('id, username');

  if (usersErr) {
    console.error('Users error:', usersErr.message);
    process.exit(1);
  }
  const userMap = Object.fromEntries(createdUsers.map((u) => [u.username, u.id]));
  console.log(`  ✅ ${createdUsers.length} users ready\n`);

  // ── 2. Insert spots ──────────────────────────────────────────────
  console.log('📍 Inserting spots...');
  const spotsToInsert = SPOTS.map((s) => ({
    user_id: userMap[s.username],
    title: s.title,
    description: s.description,
    lat: s.lat,
    lng: s.lng,
    category: s.category,
    visibility: s.visibility,
  }));

  const { data: createdSpots, error: spotsErr } = await supabase
    .from('spots')
    .insert(spotsToInsert)
    .select('id, title');

  if (spotsErr) {
    console.error('Spots error:', spotsErr.message);
    process.exit(1);
  }
  const spotMap = Object.fromEntries(createdSpots.map((s) => [s.title, s.id]));
  console.log(`  ✅ ${createdSpots.length} spots created\n`);

  // ── 3. Friendships ───────────────────────────────────────────────
  console.log('🤝 Inserting friendships...');
  const friendsToInsert = FRIENDSHIPS.map(([a, b]) => ({
    requester: userMap[a],
    addressee: userMap[b],
    status: 'accepted',
  })).filter((f) => f.requester && f.addressee);

  const { data: createdFriends, error: friendsErr } = await supabase
    .from('friendships')
    .upsert(friendsToInsert, { onConflict: 'requester,addressee' })
    .select('id');

  if (friendsErr) {
    console.error('Friendships error:', friendsErr.message);
  } else {
    console.log(`  ✅ ${createdFriends.length} friendships created\n`);
  }

  // ── 4. Likes ─────────────────────────────────────────────────────
  console.log('❤️  Inserting likes...');
  const likePairs = [];
  for (const spotTitle of Object.keys(spotMap)) {
    const spotId = spotMap[spotTitle];
    // 3-6 random users like each spot
    const shuffled = createdUsers.sort(() => 0.5 - Math.random()).slice(0, Math.floor(Math.random() * 4) + 3);
    for (const u of shuffled) {
      likePairs.push({ spot_id: spotId, user_id: u.id });
    }
  }
  const { data: createdLikes, error: likesErr } = await supabase
    .from('spot_likes')
    .upsert(likePairs, { onConflict: 'spot_id,user_id' })
    .select('id');

  if (likesErr) {
    console.error('Likes error:', likesErr.message);
  } else {
    console.log(`  ✅ ${createdLikes.length} likes created\n`);
  }

  // ── 5. Comments ──────────────────────────────────────────────────
  console.log('💬 Inserting comments...');
  const commentsToInsert = COMMENTS
    .map((c) => ({
      spot_id: spotMap[c.spot_title],
      user_id: userMap[c.username],
      content: c.content,
    }))
    .filter((c) => c.spot_id && c.user_id);

  const { data: createdComments, error: commentsErr } = await supabase
    .from('spot_comments')
    .insert(commentsToInsert)
    .select('id');

  if (commentsErr) {
    console.error('Comments error:', commentsErr.message);
  } else {
    console.log(`  ✅ ${createdComments.length} comments created\n`);
  }

  // ── 6. Pending friend request (so UI has something to show) ──────
  console.log('📨 Adding a pending request...');
  await supabase.from('friendships').upsert([{
    requester: userMap['kai_kicks'],
    addressee: userMap['sara_snap'],
    status: 'pending',
  }], { onConflict: 'requester,addressee' });
  console.log('  ✅ pending request added\n');

  console.log('🎉 Seed complete!\n');
  console.log('Login with any seed user:');
  console.log('  username: luna_vibes  /  password: seed1234');
  console.log('  username: max_explorer / password: seed1234');
  console.log('  (all users have password: seed1234)');

  process.exit(0);
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
