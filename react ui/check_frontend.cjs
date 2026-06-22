const puppeteer = require('puppeteer');

(async () => {
  const browser = await puppeteer.launch({ headless: 'new' });
  const page = await browser.newPage();

  page.on('console', msg => console.log('PAGE LOG:', msg.text()));
  page.on('pageerror', error => console.log('PAGE ERROR:', error.message));
  page.on('requestfailed', request =>
    console.log('REQUEST FAILED:', request.url(), request.failure().errorText)
  );

  try {
    await page.goto('http://localhost:5174/', { waitUntil: 'networkidle2', timeout: 10000 });
    
    await page.evaluate(() => {
      localStorage.setItem('ft_token', 'fake-jwt-token');
      localStorage.setItem('ft_user', JSON.stringify({
        id: 1,
        fullName: 'Test User',
        email: 'test@example.com',
        role: 'USER',
        trustScore: 80,
        kycStatus: 'VERIFIED'
      }));
    });

    await page.goto('http://localhost:5174/profile', { waitUntil: 'networkidle2', timeout: 10000 });
    
    const bodyHTML = await page.evaluate(() => document.body.innerHTML);
    console.log('Page loaded. Body length:', bodyHTML.length);
    if (bodyHTML.length < 500) console.log('Body:', bodyHTML);
  } catch (err) {
    console.log('Error loading page:', err.message);
  }

  await browser.close();
})();
