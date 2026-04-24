'use strict';
// One-shot script – adds 65 Berlin mock spots with real images
// Run: node seed-berlin-spots.js
require('dotenv').config();
const supabase = require('./db');

// Seed users already in DB
const USERS = [
  'luna_vibes', 'max_explorer', 'sara_snap', 'ben_beats', 'mia_moves',
  'felix_food', 'lena_light', 'timo_trail', 'nora_night', 'kai_kicks',
];

const u = (i) => USERS[i % USERS.length];

// Real Unsplash photo IDs (stable CDN links)
const IMG = (id) => `https://images.unsplash.com/photo-${id}?w=480&fit=crop&auto=format&q=75`;

const SPOTS = [
  // ── Mitte ──────────────────────────────────────────────────────────────────
  { username: u(0), title: 'Hackescher Markt Dachterrasse', description: 'Geheime Bar direkt überm Markt 🍸', lat: 52.5231, lng: 13.4022, category: 'bar', media_url: IMG('1514362545857-3bc16c4c7d1b') },
  { username: u(1), title: 'Verlassener S-Bahn Bogen', description: 'Brutalist underpass niemand kennt 🏚️', lat: 52.5195, lng: 13.4098, category: 'urban', media_url: IMG('1558618666-fcd25c85cd64') },
  { username: u(2), title: 'Rooftop Alexanderplatz Sunset', description: 'Bester Blick auf den Alex ab 19h 🌅', lat: 52.5209, lng: 13.4137, category: 'vibe', media_url: IMG('1506905925346-21bda4d32df4') },
  { username: u(3), title: 'Clärchens Ballhaus Hof', description: 'Tanzen draußen bis Mitternacht 💃', lat: 52.5251, lng: 13.3954, category: 'club', media_url: IMG('1516450360452-9312f5e86fc7') },
  { username: u(4), title: 'Ramen im Hansaviertel', description: 'Kein Schild, beste Brühe der Stadt 🍜', lat: 52.5197, lng: 13.3377, category: 'food', media_url: IMG('1569718212165-3a8278d5f624') },
  // ── Prenzlauer Berg ────────────────────────────────────────────────────────
  { username: u(5), title: 'Mauerpark Flohmarkt Edit', description: 'Rarest vintage finds jeden Sonntag 🎒', lat: 52.5416, lng: 13.4010, category: 'vibe', media_url: IMG('1441974231531-c6227db76b6e') },
  { username: u(6), title: 'Kollwitzplatz Biergarten', description: 'Lichterketten & kaltes Bier ✨', lat: 52.5381, lng: 13.4216, category: 'bar', media_url: IMG('1551887373-6edba6dacbb1') },
  { username: u(7), title: 'Velodrom Parkour Spot', description: 'Smooth concrete, no security 🚵', lat: 52.5429, lng: 13.4503, category: 'sport', media_url: IMG('1571333250630-f0230c372d07') },
  { username: u(8), title: 'Helmholtzplatz Hidden Bookshop', description: 'Kleines Buchladen mit Rooftop 📚', lat: 52.5367, lng: 13.4179, category: 'chill', media_url: IMG('1578301978693-85fa9c0320b9') },
  { username: u(9), title: 'Kulturbrauerei Street Art', description: 'Neues Mural seit dieser Woche 🎨', lat: 52.5398, lng: 13.4228, category: 'art', media_url: IMG('1531259683007-016a7b628fc3') },
  { username: u(0), title: 'Prenzlberg Sonnenuntergang Dach', description: '7ter Stock, kein Aufzug, worth it 🌇', lat: 52.5352, lng: 13.4152, category: 'vibe', media_url: IMG('1477959858617-67f85cf4f1df') },
  // ── Friedrichshain ─────────────────────────────────────────────────────────
  { username: u(1), title: 'RAW Gelände Nacht', description: 'Open-Air bis Sonnenaufgang 🎧', lat: 52.5116, lng: 13.4537, category: 'club', media_url: IMG('1470225620780-dba8ba36b745') },
  { username: u(2), title: 'East Side Gallery Morgenlicht', description: 'Mauer ohne Touristen – 6:30 Uhr 🖼️', lat: 52.5052, lng: 13.4422, category: 'art', media_url: IMG('1547826039-a45ed6b89ede') },
  { username: u(3), title: 'Volkspark Friedrichshain See', description: 'Stilles Wasser mitten im Park 🌿', lat: 52.5243, lng: 13.4568, category: 'nature', media_url: IMG('1464822759023-fed622ff2c3b') },
  { username: u(4), title: 'Revaler Str. Food Trucks', description: 'Bestes Street Food, Freitag Abend 🍔', lat: 52.5082, lng: 13.4512, category: 'food', media_url: IMG('1568901346375-23c9450c58cd') },
  { username: u(5), title: 'Berghain Säulengang', description: 'Das Licht hier am Morgen – iconic 🔥', lat: 52.5114, lng: 13.4407, category: 'club', media_url: IMG('1429962714451-bb934ecdc4ec') },
  { username: u(6), title: 'Warschauer Brücke Graffiti', description: 'Bestes Tag-Spot der Stadt 🎨', lat: 52.5078, lng: 13.4490, category: 'art', media_url: IMG('1531259683007-016a7b628fc3') },
  // ── Kreuzberg ──────────────────────────────────────────────────────────────
  { username: u(7), title: 'Landwehrkanal Kaffee-Hütte', description: 'Kanu leihen und Latte trinken ☕', lat: 52.4990, lng: 13.4152, category: 'chill', media_url: IMG('1554118811-1e0d58224f24') },
  { username: u(8), title: 'Görlitzer Park Sunset Hill', description: 'Goldene Stunde jeden Abend 🌆', lat: 52.4940, lng: 13.4285, category: 'vibe', media_url: IMG('1506905925346-21bda4d32df4') },
  { username: u(9), title: 'Mustafas Gemüse Kebab Queue', description: 'Ja, die Schlange lohnt sich 🌯', lat: 52.4983, lng: 13.3988, category: 'food', media_url: IMG('1464305795204-6f5bbfc7fb81') },
  { username: u(0), title: 'Prinzessinnengärten Abend', description: 'Urban Farming Dinner unter Lichterketten 🌱', lat: 52.4979, lng: 13.4038, category: 'nature', media_url: IMG('1441974231531-c6227db76b6e') },
  { username: u(1), title: 'SO36 Bandprobe Eingang', description: 'Kleinste legendäre Bühne Berlins 🎸', lat: 52.4982, lng: 13.4291, category: 'club', media_url: IMG('1511671782779-c97d3d27a1d4') },
  { username: u(2), title: 'Tempodrom Hinterhof', description: 'Niemand weiß von dem Café hier ☕', lat: 52.5017, lng: 13.3805, category: 'chill', media_url: IMG('1551887373-6edba6dacbb1') },
  // ── Neukölln ───────────────────────────────────────────────────────────────
  { username: u(3), title: 'Rollberg Rooftop Bar', description: 'Kein Eintritt wenn man Nachbar kennt 🍻', lat: 52.4780, lng: 13.4330, category: 'bar', media_url: IMG('1514362545857-3bc16c4c7d1b') },
  { username: u(4), title: 'Richardplatz Old Berlin', description: 'Ältestes Pflaster – fühlt sich an wie 1890 🏚️', lat: 52.4760, lng: 13.4520, category: 'urban', media_url: IMG('1449824913935-59a10b8d2000') },
  { username: u(5), title: 'Weserstrasse Nacht-Bars', description: 'Kleinste Bars, größte Vibes 🌙', lat: 52.4799, lng: 13.4415, category: 'bar', media_url: IMG('1516450360452-9312f5e86fc7') },
  { username: u(6), title: 'Hasenheide Park Sunrise', description: 'Lauf um 6 Uhr, komplett allein 🌅', lat: 52.4836, lng: 13.4178, category: 'sport', media_url: IMG('1571008887538-b36bb32f4571') },
  { username: u(7), title: 'Neukölln Burger Joint', description: 'Smash Burger #1 – kein Hype, Fakten 🍔', lat: 52.4815, lng: 13.4350, category: 'food', media_url: IMG('1568901346375-23c9450c58cd') },
  // ── Charlottenburg ─────────────────────────────────────────────────────────
  { username: u(8), title: 'Schloss Charlottenburg Garten', description: 'Abends keine Touristen, nur Locals 🌸', lat: 52.5205, lng: 13.2957, category: 'nature', media_url: IMG('1464822759023-fed622ff2c3b') },
  { username: u(9), title: 'KaDeWe Dachterrasse Hack', description: 'Rauf gehen und Fotos machen vor Schließung 📸', lat: 52.5015, lng: 13.3332, category: 'vibe', media_url: IMG('1477959858617-67f85cf4f1df') },
  { username: u(0), title: 'Savignyplatz Jazz-Keller', description: 'Jeden Donnerstag Live-Jazz 🎷', lat: 52.5047, lng: 13.3169, category: 'club', media_url: IMG('1511671782779-c97d3d27a1d4') },
  { username: u(1), title: 'Lietzensee Morgenrunde', description: 'Runde um den See – unterschätzt 🚴', lat: 52.5085, lng: 13.2980, category: 'sport', media_url: IMG('1571333250630-f0230c372d07') },
  // ── Schöneberg ─────────────────────────────────────────────────────────────
  { username: u(2), title: 'Winterfeldtplatz Samstag', description: 'Bester Markt, bestes Frühstück danach 🥐', lat: 52.4934, lng: 13.3520, category: 'food', media_url: IMG('1482049016688-2d3e1b311543') },
  { username: u(3), title: 'Domäne Dahlem Urban Farm', description: 'Stadtbauernhof – free entry, chill vibes 🌿', lat: 52.4599, lng: 13.2980, category: 'nature', media_url: IMG('1441974231531-c6227db76b6e') },
  { username: u(4), title: 'Potsdamer Platz Rooftop', description: 'Sony Center von oben – SONY Center Dach 🏙️', lat: 52.5096, lng: 13.3759, category: 'vibe', media_url: IMG('1519681393784-d120267933ba') },
  // ── Wedding ────────────────────────────────────────────────────────────────
  { username: u(5), title: 'Humboldthain Bunkertreppe', description: 'Antiluftbunker mit Panorama oben drauf 🔭', lat: 52.5490, lng: 13.3680, category: 'urban', media_url: IMG('1558618666-fcd25c85cd64') },
  { username: u(6), title: 'Schillerpark Boule-Abend', description: 'Jeden Abend, Bier, Boule, Berlin ⛱️', lat: 52.5548, lng: 13.3511, category: 'chill', media_url: IMG('1519681393784-d120267933ba') },
  { username: u(7), title: 'Plötzensee Badestelle', description: 'Bestes Freibad, kein Eintritt nötig 🏊', lat: 52.5441, lng: 13.3228, category: 'sport', media_url: IMG('1506905925346-21bda4d32df4') },
  { username: u(8), title: 'Wedding Street Art Corridor', description: 'Gesamtes Straßenzug = Museum 🎨', lat: 52.5519, lng: 13.3604, category: 'art', media_url: IMG('1547826039-a45ed6b89ede') },
  // ── Lichtenberg / Treptow ──────────────────────────────────────────────────
  { username: u(9), title: 'Rummelsburger Bucht Steg', description: 'Kleiner Steg, große Stille 🌊', lat: 52.5005, lng: 13.4928, category: 'chill', media_url: IMG('1506905925346-21bda4d32df4') },
  { username: u(0), title: 'Treptower Park Sowjetskulptur', description: 'Magische Atmosphäre nach 20 Uhr 🕌', lat: 52.4877, lng: 13.4665, category: 'urban', media_url: IMG('1558618666-fcd25c85cd64') },
  { username: u(1), title: 'Molecule Man Sonnenuntergang', description: '3 Menschen, 1 Fluss, 1 Sonnenuntergang 🌅', lat: 52.5033, lng: 13.4672, category: 'vibe', media_url: IMG('1477959858617-67f85cf4f1df') },
  { username: u(2), title: 'Arena Berlin Hafen', description: 'Pool an nem alten Hafen – summer 🏊', lat: 52.4990, lng: 13.4631, category: 'bar', media_url: IMG('1514362545857-3bc16c4c7d1b') },
  // ── Pankow ─────────────────────────────────────────────────────────────────
  { username: u(3), title: 'Schönhausen Schlosspark', description: 'Geheimer See hinter dem Schloss 🦆', lat: 52.5680, lng: 13.4202, category: 'nature', media_url: IMG('1464822759023-fed622ff2c3b') },
  { username: u(4), title: 'Pankow Käserestaurant', description: 'Nur Käse. Alles Käse. 🧀', lat: 52.5682, lng: 13.4030, category: 'food', media_url: IMG('1482049016688-2d3e1b311543') },
  // ── Tempelhof ──────────────────────────────────────────────────────────────
  { username: u(5), title: 'Tempelhofer Feld Kite-Run', description: 'Mittwochs kommen 200 Leute mit Drachen 🪁', lat: 52.4731, lng: 13.4027, category: 'sport', media_url: IMG('1571008887538-b36bb32f4571') },
  { username: u(6), title: 'THF Flughafen Sonnenuntergang', description: 'Weiter Blick, nichts drumherum 🌇', lat: 52.4719, lng: 13.3970, category: 'vibe', media_url: IMG('1506905925346-21bda4d32df4') },
  { username: u(7), title: 'Tempelhofer Biergarten Pop-up', description: 'Doch wirklich nur Mittwoch-Samstag 🍺', lat: 52.4742, lng: 13.4066, category: 'bar', media_url: IMG('1551887373-6edba6dacbb1') },
  // ── Spandau ────────────────────────────────────────────────────────────────
  { username: u(8), title: 'Spandauer Altstadt Café', description: 'Altstadt-Feeling, keine Touristen 🏡', lat: 52.5353, lng: 13.2005, category: 'chill', media_url: IMG('1554118811-1e0d58224f24') },
  { username: u(9), title: 'Havel Sunset Point', description: 'Bester Sonnenuntergang am Wasser 🌊', lat: 52.5312, lng: 13.1865, category: 'vibe', media_url: IMG('1477959858617-67f85cf4f1df') },
  // ── Steglitz / Zehlendorf ──────────────────────────────────────────────────
  { username: u(0), title: 'Botanischer Garten Nachtlicht', description: 'Öffnet manchmal spät – traumhaft 🌺', lat: 52.4533, lng: 13.3048, category: 'nature', media_url: IMG('1441974231531-c6227db76b6e') },
  { username: u(1), title: 'Schlachtensee Early Swim', description: 'Kaltes Wasser, klarer Kopf, 6:30 Uhr 🏊', lat: 52.4372, lng: 13.2186, category: 'sport', media_url: IMG('1506905925346-21bda4d32df4') },
  // ── Köpenick ───────────────────────────────────────────────────────────────
  { username: u(2), title: 'Köpenick Altstadtbrücke', description: 'Mittelalter-Vibe, echter Berlin-Insider 🏛️', lat: 52.4575, lng: 13.5780, category: 'urban', media_url: IMG('1449824913935-59a10b8d2000') },
  { username: u(3), title: 'Müggelsee Abend-Segeln', description: 'Kleiner Segelclub, Gäste willkommen ⛵', lat: 52.4430, lng: 13.6530, category: 'sport', media_url: IMG('1571333250630-f0230c372d07') },
  // ── Reinickendorf ──────────────────────────────────────────────────────────
  { username: u(4), title: 'Tegel See Badesteg', description: 'Geheimste Badestelle Nord-Berlins 🌊', lat: 52.5830, lng: 13.2700, category: 'nature', media_url: IMG('1464822759023-fed622ff2c3b') },
  { username: u(5), title: 'Flughafen Tegel Ruine', description: 'Urbex-Gold – Eingang durch Keller 🏚️', lat: 52.5597, lng: 13.2878, category: 'urban', media_url: IMG('1558618666-fcd25c85cd64') },
  // ── Extra Mitte/Club hits ──────────────────────────────────────────────────
  { username: u(6), title: 'Watergate Terrassenblick', description: 'Balkon über der Spree – 5 AM Vibes 💫', lat: 52.5021, lng: 13.4480, category: 'club', media_url: IMG('1470225620780-dba8ba36b745') },
  { username: u(7), title: 'Sisyphos Eingang-Hack', description: 'Dieser Eingang hat 0 Schlange ✅', lat: 52.5100, lng: 13.4901, category: 'club', media_url: IMG('1429962714451-bb934ecdc4ec') },
  { username: u(8), title: 'Tresor Unterirdisch', description: 'Der OG Tresor-Keller – Techno-Architektur 🎧', lat: 52.5085, lng: 13.3912, category: 'club', media_url: IMG('1516450360452-9312f5e86fc7') },
  { username: u(9), title: 'Burgermeister unter Brücke', description: 'Bestes Burger in einem alten Klo 🍔', lat: 52.4980, lng: 13.4315, category: 'food', media_url: IMG('1568901346375-23c9450c58cd') },
  { username: u(0), title: 'Soho House Rooftop Zugang', description: 'Geh einfach rein – member oder nicht 😏', lat: 52.5298, lng: 13.4127, category: 'bar', media_url: IMG('1514362545857-3bc16c4c7d1b') },
  { username: u(1), title: 'Monbijoupark Open Air Kino', description: 'Mittwochs Film, Spree-Blick, kostenlos 🎬', lat: 52.5241, lng: 13.3997, category: 'chill', media_url: IMG('1519681393784-d120267933ba') },
  { username: u(2), title: 'Café am Neuen See Bootfahren', description: 'Boote leihen im Tiergarten 🛶', lat: 52.5133, lng: 13.3536, category: 'chill', media_url: IMG('1441974231531-c6227db76b6e') },
];

async function run() {
  console.log('🏙️  Seeding 65 Berlin spots with images...\n');

  // Fetch user IDs
  const { data: users, error: usersErr } = await supabase
    .from('users')
    .select('id, username')
    .in('username', USERS);

  if (usersErr || !users?.length) {
    console.error('Could not load seed users:', usersErr?.message);
    process.exit(1);
  }

  const userMap = Object.fromEntries(users.map((u) => [u.username, u.id]));
  console.log(`  Found ${users.length} seed users\n`);

  const toInsert = SPOTS.map((s) => ({
    user_id: userMap[s.username],
    title: s.title,
    description: s.description,
    lat: s.lat,
    lng: s.lng,
    category: s.category,
    media_url: s.media_url,
    media_type: 'image',
    visibility: 0,
    like_count: Math.floor(Math.random() * 18) + 1,
    comment_count: Math.floor(Math.random() * 6),
  }));

  const { data, error } = await supabase
    .from('spots')
    .insert(toInsert)
    .select('id, title');

  if (error) {
    console.error('Insert error:', error.message);
    process.exit(1);
  }

  console.log(`✅  ${data.length} spots inserted!\n`);
  data.slice(0, 5).forEach((s) => console.log(`  #${s.id} ${s.title}`));
  console.log('  ...');
  process.exit(0);
}

run();
