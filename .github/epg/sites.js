// Visits each channel's website and looks for a programme timetable with air times.
const { chromium } = require('playwright');
const SITES = {
  'PTV News': 'https://ptv.com.pk/ptvnews/tvguide', 'PTV Sports': 'https://sports.ptv.com.pk/tvguidemaster',
  'PTV Global': 'https://ptv.com.pk/ptvglobal/tvguide', 'A Sports': 'https://a-sports.tv', 'Ten Sports': 'https://tensportstv.com',
  '24 News': 'https://www.24newshd.tv', '365 News': 'https://365news.tv', 'Aaj News': 'https://www.aaj.tv',
  'BOL News': 'https://www.bolnews.com', 'BOL Entertainment': 'https://www.bolentertainment.com', 'Capital TV': 'https://capitaltv.pk',
  'Channel 5': 'https://channelfivepakistan.tv', 'City 42': 'https://www.city42.tv', 'Express News': 'https://www.express.pk',
  'GNN': 'https://gnnhd.tv', 'Lahore News': 'https://lahorenews.tv', 'Metro One': 'https://www.metro1news.com',
  'Neo News': 'https://www.neonetwork.pk', 'Public News': 'https://publicnews.com', 'Roze News': 'https://www.rozenews.tv',
  'Such TV': 'https://www.suchtv.pk', 'Suno News': 'https://sunonews.tv', 'Aan TV': 'https://aan.tv', 'In Plus': 'https://inplus.tv',
  'LTN Family': 'https://ltnfamily.com', 'AVT Khyber': 'https://avtkhyber.tv/khyber-programs/', 'Kay2 TV': 'https://kay2.tv',
  'Lahore Rang': 'https://lahorerang.tv', 'Al Saudiya': 'https://www.sba.sa', 'Madani Channel': 'https://www.madanichannel.tv',
  'Saudi Sunnah': 'https://www.sba.sa/sunnah', 'Aur Life': 'https://aurlife.tv', 'Discover Pakistan': 'https://discoverpakistan.tv',
  'Filmax': 'https://filmax.tv', 'GEM Junior': 'https://gemtv.tv', 'Jalwa': 'https://jalwa.tv',
};
const TIME = /\b([01]?\d|2[0-3]):[0-5]\d\s*([AaPp][Mm])?/g;
const WANT = /schedule|tv[- ]?guide|timing|time[- ]?table|جدول|شیڈول/i;

async function read(page, url) {
  const r = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(6000);
  const text = (await page.innerText('body')).replace(/\s+/g, ' ');
  return { status: r ? r.status() : 0, title: (await page.title()).slice(0, 60), text };
}

async function check(browser, name, url) {
  const page = await browser.newPage();
  try {
    let found = await read(page, url);
    const link = await page.$$eval('a', (all, src) => {
      const re = new RegExp(src, 'i');
      const a = all.find((x) => re.test(x.innerText + ' ' + x.href) && x.href.startsWith('http'));
      return a ? a.href : '';
    }, WANT.source);
    let where = url;
    if (link && link !== page.url()) {
      try { found = await read(page, link); where = link; } catch (e) { /* keep the first page */ }
    }
    const times = found.text.match(TIME) || [];
    const at = found.text.search(TIME);
    const sample = times.length >= 5 ? found.text.slice(Math.max(0, at - 80), at + 500) : '';
    console.log(`SITE|${name}|${found.status}|times=${times.length}|${found.title}|${where}|${sample}`);
  } catch (e) {
    console.log(`SITE|${name}|FAIL|${e.message.split('\n')[0].slice(0, 90)}`);
  } finally {
    await page.close();
  }
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const queue = Object.entries(SITES);
  await Promise.all(Array.from({ length: 5 }, async () => {
    while (queue.length) await check(browser, ...queue.shift());
  }));
  await browser.close();
})();
