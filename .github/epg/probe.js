// Opens the public live TV page like any visitor and records what the page itself loads.
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ locale: 'en-US', timezoneId: 'Asia/Karachi' });
  page.on('response', async (r) => {
    const u = new URL(r.url());
    if (!u.pathname.includes('/api/')) return;
    console.log('API', r.status(), r.request().method(), u.pathname);
    if (!/prevue|allchannel/i.test(u.pathname)) return;
    try {
      const t = await r.text();
      console.log('SIZE', t.length);
      console.log('SAMPLE', t.slice(0, 2500));
    } catch (e) { console.log('no body'); }
  });
  try {
    await page.goto('https://epg1008.shoqtv.com.pk:31444/iptvepg/frame1073/index.html',
      { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForTimeout(45000);
    console.log('TITLE', await page.title(), '| PATH', new URL(page.url()).pathname);
    console.log('TEXT', (await page.innerText('body')).replace(/\s+/g, ' ').slice(0, 800));
  } catch (e) { console.log('ERROR', e.message.split('\n')[0]); }
  await browser.close();
})();
