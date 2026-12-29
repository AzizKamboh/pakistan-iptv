// Opens the public live TV page like any visitor and records what the page itself loads.
const { chromium } = require('playwright');
let chans, guide;
// Keys and short example values only; anything that looks like a link or token is hidden.
function shape(v, k = '') {
  if (Array.isArray(v)) return v.length ? [v.length, shape(v[0], k), v.length > 1 ? shape(v[1], k) : null] : [];
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).slice(0, 40).map(([a, b]) => [a, shape(b, a)]));
  if (/url|token|session|key|sign|auth/i.test(k) || /:\/\//.test(String(v))) return 'hidden';
  return String(v).slice(0, 60);
}
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ locale: 'en-US', timezoneId: 'Asia/Karachi' });
  page.on('response', async (r) => {
    const u = new URL(r.url());
    if (!u.pathname.includes('/api/')) return;
    console.log('API', r.status(), r.request().method(), u.pathname);
    if (!/prevue|query\/+channels/i.test(u.pathname)) return;
    try {
      const t = await r.text();
      console.log('SIZE', t.length);
      const j = JSON.parse(t);
      if (Array.isArray(j.data) && j.data.length) chans = j.data;
      else if (/prevue/.test(u.pathname)) guide = j.data;
    } catch (e) { console.log('no body'); }
  });
  try {
    await page.goto('https://epg1008.shoqtv.com.pk:31444/iptvepg/frame1073/index.html',
      { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForTimeout(20000);
    await page.getByText('Live TV', { exact: true }).first().click({ timeout: 30000 });
    await page.waitForTimeout(30000);
    console.log('TITLE', await page.title(), '| PATH', new URL(page.url()).pathname);
    console.log('TEXT', (await page.innerText('body')).replace(/\s+/g, ' ').slice(0, 800));
  } catch (e) { console.log('ERROR', e.message.split('\n')[0]); }
  await browser.close();
  for (const c of chans || []) {
    const p = (guide || {})[c.channelcode] || [];
    const real = p.filter((x) => !/^\d\d:\d\d To \d\d:\d\d$/i.test(x.prevuename.trim())).length;
    console.log('CH', `${c.channelname}|${p.length}|${real}`);
  }
})();
