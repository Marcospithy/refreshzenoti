const puppeteer = require('puppeteer');

const CONFIG = {
  EMAIL:       'pithymarketing1@gmail.com',
  PASSWORD:    process.env.ZENOTI_PASSWORD,
  REPORTS_URL: 'https://mdesthetics.zenoti.com/Admin/Reports/ReportData.aspx?Report=appointments',
  WEBHOOK_URL: 'https://script.google.com/macros/s/AKfycbw8OzOGwKoXxBniFrNWDlRF3281-qLS6V-nJztIpmng9soQLRqL3oKXNnmRFBFmk0dm/exec',
  SECRET:      'pithy-zenoti-secret'
};

async function run() {
  console.log('Iniciando Zenoti token refresh...');

  const browser = await puppeteer.launch({
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-accelerated-2d-canvas',
      '--no-zygote',
      '--disable-gpu'
    ]
  });

  const page = await browser.newPage();
  let bearerToken = null;

  await page.setRequestInterception(true);
  page.on('request', (req) => {
    const headers = req.headers();
    const url = req.url();
    if (url.includes('apiamrs13') && headers['authorization'] && !bearerToken) {
      bearerToken = headers['authorization'];
      console.log('Token capturado');
    }
    req.continue();
  });

  await page.goto('https://mdesthetics.zenoti.com', {
    waitUntil: 'networkidle2',
    timeout: 60000
  });

  const currentUrl = page.url();
  console.log('URL actual:', currentUrl);

  if (currentUrl.includes('ids-az') || currentUrl.includes('Login')) {
    console.log('Login detectado, ingresando credenciales...');
    try {
      await page.waitForSelector('input', { timeout: 15000 });

      // Username
      const usernameSelectors = [
        'input[placeholder="Username"]',
        'input[name="username"]',
        'input[name="Username"]',
        'input[id="username"]',
        'input[type="text"]'
      ];

      for (const sel of usernameSelectors) {
        const el = await page.$(sel);
        if (el) {
          console.log('Username selector:', sel);
          await el.type(CONFIG.EMAIL, { delay: 50 });
          break;
        }
      }

      // Password
      const passwordSelectors = [
        'input[placeholder="Password"]',
        'input[name="password"]',
        'input[type="password"]'
      ];

      for (const sel of passwordSelectors) {
        const el = await page.$(sel);
        if (el) {
          console.log('Password selector:', sel);
          await el.type(CONFIG.PASSWORD, { delay: 50 });
          break;
        }
      }

      // Click Login
      const btn = await page.$('button[type="submit"], input[type="submit"], button');
      if (btn) await btn.click();
      else await page.keyboard.press('Enter');

      await page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 30000 });
      console.log('Login completado');

    } catch(e) {
      console.error('Error en login:', e.message);
      await browser.close();
      process.exit(1);
    }
  }

  console.log('Navegando a Reports...');
  await page.goto(CONFIG.REPORTS_URL, {
    waitUntil: 'networkidle0',
    timeout: 60000
  });

  await new Promise(r => setTimeout(r, 8000));
  await browser.close();

  if (!bearerToken) {
    console.error('Token no capturado');
    process.exit(1);
  }

  console.log('Enviando token al webhook...');
  const response = await fetch(CONFIG.WEBHOOK_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: bearerToken, secret: CONFIG.SECRET })
  });

  const result = await response.text();
  console.log('Respuesta:', result);

  if (result.includes('OK')) {
    console.log('Token guardado exitosamente');
  } else {
    console.error('Error guardando token:', result);
    process.exit(1);
  }
}

run().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});
