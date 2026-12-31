// Reads the two schedule pages found: full text and any timetable images.
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  for (const [name, url] of [['Kay2', 'https://kay2.tv/schedule/'], ['AurLife', 'https://aurlife.tv/schedule/']]) {
    const page = await browser.newPage();
    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.waitForTimeout(12000);
      const text = (await page.innerText('body')).replace(/\s+/g, ' ');
      const images = await page.$$eval('img', (all) => all.filter((i) => i.naturalWidth > 500).map((i) => i.src));
      const frames = page.frames().map((f) => f.url()).filter((u) => u.startsWith('http') && u !== page.url());
      console.log(`PAGE|${name}|TEXT|${text.slice(0, 1800)}`);
      console.log(`PAGE|${name}|IMAGES|${images.slice(0, 6).join(' ')}|FRAMES|${frames.slice(0, 3).join(' ')}`);
    } catch (e) { console.log(`PAGE|${name}|FAIL|${e.message.split('\n')[0]}`); }
    await page.close();
  }
  await browser.close();
})();
