const puppeteer = require('puppeteer');

(async () => {
  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  
  console.log("Navigating to login...");
  await page.goto('http://localhost', { waitUntil: 'networkidle2' });
  
  console.log("Logging in as ubaig4567@gmail.com...");
  await page.type('input[type="email"]', 'ubaig4567@gmail.com');
  await page.type('input[type="password"]', '123456');
  await page.click('button[type="submit"]');
  
  console.log("Waiting for dashboard to load...");
  // Sometimes it's a SPA navigation so networkidle2 might not trigger a nav event, just wait for a dashboard element
  await page.waitForSelector('h3:contains("Portfolio Performance")', { timeout: 5000 }).catch(() => {});
  await new Promise(r => setTimeout(r, 4000)); // wait for fetches
  
  const chartExists = await page.evaluate(() => {
    const el = document.querySelector('.recharts-wrapper');
    return el ? { width: el.clientWidth, height: el.clientHeight } : null;
  });
  
  console.log("Chart rendered dims:", chartExists);
  
  const buttons = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('button')).map(b => b.innerText);
  });
  console.log("Buttons on screen include:", buttons.filter(b => b.includes('5M') || b.includes('15M')));

  await page.screenshot({ path: 'C:\\Users\\UzairAhmedBaig\\.gemini\\antigravity-ide\\brain\\be15442b-8b5d-4338-9882-0ae3bbbcd8cb\\final_chart_check.png', fullPage: true });
  console.log("Saved screenshot to artifacts dir!");
  
  await browser.close();
})();
