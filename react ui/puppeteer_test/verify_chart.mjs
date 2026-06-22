import puppeteer from 'puppeteer';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

(async () => {
  console.log('Launching browser...');
  const browser = await puppeteer.launch({ 
    headless: 'new', 
    args: ['--no-sandbox', '--disable-setuid-sandbox'] 
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  
  page.on('console', msg => console.log('BROWSER:', msg.text())); console.log('Navigating to login...');
  await page.goto('http://127.0.0.1/login', { waitUntil: 'networkidle2' });
  
  console.log('Logging in...');
  await page.type('input[type="email"]', 'ubaig4567@gmail.com');
  await page.type('input[type="password"]', '123456');
  await page.click('button[type="submit"]');
  
  console.log('Waiting for dashboard...');
  await page.waitForNavigation({ waitUntil: 'networkidle2' });
  await new Promise(r => setTimeout(r, 3000)); // Give chart time to render

  console.log('Taking screenshot...');
  await page.screenshot({ path: 'dashboard_screenshot.png' });
  
  console.log('Clicking 30M...');
  // Find the button with text '30M'
  const buttons = await page.$$('button');
  for (const btn of buttons) {
    const text = await page.evaluate(el => el.textContent, btn);
    if (text === '30M') {
      await btn.click();
      break;
    }
  }
  
  await new Promise(r => setTimeout(r, 1000));
  await page.screenshot({ path: 'dashboard_30m.png' });

  await browser.close();
  console.log('Done!');
})();
