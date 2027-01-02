// Builds epg.xml from the public Shoq TV guide.
// It opens the Live TV screen as a guest and reads the data the page itself loads.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '../..');
const PAGE = 'https://epg1008.shoqtv.com.pk:31444/iptvepg/frame1073/index.html';

// Shoq TV channel name -> channel name in Pakistan.m3u8
const NAMES = {
  'Dawn News': 'Dawn News', 'Aaj News': 'Aaj News', 'Aik News': 'Aik News', 'Neo TV': 'Neo News',
  'Public TV': 'Public News', 'GNN': 'GNN', 'GTV': 'GTV News', 'Roze News': 'Roze News',
  'Such TV': 'Such TV', 'Suno TV': 'Suno News', 'Capital TV': 'Capital TV', 'News One': 'News One',
  'City 42': 'City 42', 'Channel 5 News': 'Channel 5', 'Bol News': 'BOL News', 'PTV Home': 'PTV Home',
  'AAN TV': 'Aan TV', 'Bol Entertainment': 'BOL Entertainment',
  'Express Entertainment': 'Express Entertainment', 'A Plus': 'A-Plus',
  'Aaj Entertainment': 'Aaj Entertainment', 'FILMAX': 'Filmax', 'Hum Sitaray': 'Hum Sitaray',
  'LTN Family': 'LTN Family', 'Aur Life': 'Aur Life', 'Madni TV': 'Madani Channel', 'Kay 2': 'Kay2 TV',
  'Hum Masala': 'Masala TV', 'Kids Zone+': 'KidZone', 'Jalwa': 'Jalwa', 'PTV News HD': 'PTV News',
  'Saudi TV': 'Al Saudiya', '92 News HD': '92 News', '365 News HD': '365 News',
  '24 Channel HD': '24 News', 'KTN News': 'KTN News', 'Dunya News HD': 'Dunya News',
  'Al Sunnah Al Nabavi': 'Saudi Sunnah', 'Samaa News HD': 'Samaa TV', 'ARY News HD': 'ARY News',
  'ARY Digital HD': 'ARY Digital', 'A Sports HD': 'A Sports', 'Geo News HD': 'Geo News',
  'InPlus TV': 'In Plus', 'Discover Pakistan': 'Discover Pakistan', 'Lahore Rang': 'Lahore Rang',
  'Lahore News': 'Lahore News',
  'A1 TV': 'A1 Entertainment', 'Minimax': 'MiniMax', 'BBC First HD': 'BBC First', 'BBC Brit': 'BBC Brit',
  'Al Quran Al Kareem': 'Saudi Quran',
};

const esc = (s) => String(s)
  .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const stamp = (s) => s.replace(/\D/g, '') + ' +0000';
const placeholder = (t) => /^\d\d:\d\d To \d\d:\d\d$/i.test(t);

function playlistIds() {
  const ids = {};
  for (const line of fs.readFileSync(path.join(ROOT, 'Pakistan.m3u8'), 'utf8').split(/\r?\n/)) {
    if (!line.startsWith('#EXTINF')) continue;
    const id = line.match(/tvg-id="([^"]+)"/);
    if (id) ids[line.slice(line.lastIndexOf(',') + 1).trim()] = id[1];
  }
  return ids;
}

async function download() {
  const browser = await chromium.launch({ channel: 'chrome' });  // preinstalled on GitHub runners
  try {
    const page = await browser.newPage({ locale: 'en-US', timezoneId: 'Asia/Karachi' });
    let channels, guide;
    page.on('response', async (r) => {
      const p = new URL(r.url()).pathname;
      try {
        if (/query\/+channels$/.test(p)) {
          const j = await r.json();
          if (j.data && j.data.length) channels = j.data;
        } else if (p.endsWith('/allchannels-prevue-time')) {
          const j = await r.json();
          if (j.data) guide = j.data;
        }
      } catch (e) { /* ignore responses without a JSON body */ }
    });
    await page.goto(PAGE, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForTimeout(15000);
    await page.getByText('Live TV', { exact: true }).first().click({ timeout: 30000 });
    for (let i = 0; i < 60 && !(channels && guide); i++) await page.waitForTimeout(1000);
    if (!channels || !guide) throw new Error('The page did not load the guide');
    return { channels, guide };
  } finally {
    await browser.close();
  }
}

(async () => {
  const ids = playlistIds();
  const { channels, guide } = await download();
  const heads = [];
  const shows = [];
  const used = new Set();
  for (const c of channels) {
    const name = NAMES[c.channelname.trim()];
    const id = name && ids[name];
    if (!id || used.has(id)) continue;
    const list = (guide[c.channelcode] || [])
      .filter((x) => x.prevuename && !placeholder(x.prevuename.trim()) && x.utcbegintime && x.utcendtime)
      .sort((a, b) => a.utcbegintime.localeCompare(b.utcbegintime));
    if (!list.length) continue;
    used.add(id);
    heads.push(`  <channel id="${esc(id)}"><display-name>${esc(name)}</display-name></channel>`);
    for (const x of list) {
      const desc = x.description ? `<desc>${esc(x.description)}</desc>` : '';
      shows.push(`  <programme start="${stamp(x.utcbegintime)}" stop="${stamp(x.utcendtime)}" channel="${esc(id)}">`
        + `<title>${esc(x.prevuename.trim())}</title>${desc}</programme>`);
    }
    console.log(`${name}: ${list.length} programmes`);
  }
  console.log('Not mapped from Shoq TV: ' + channels.map((c) => c.channelname.trim()).filter((n) => !NAMES[n]).join(' | '));
  // Keep the last good file if the site changes or returns very little.
  if (used.size < 5) throw new Error(`Only ${used.size} channels matched, epg.xml left unchanged`);
  const xml = ['<?xml version="1.0" encoding="UTF-8"?>', '<tv>', ...heads, ...shows, '</tv>', ''].join('\n');
  fs.writeFileSync(path.join(ROOT, 'epg.xml'), xml);
  console.log(`Wrote epg.xml: ${used.size} channels, ${shows.length} programmes`);
})().catch((e) => { console.error(e.message.split('\n')[0]); process.exit(1); });
