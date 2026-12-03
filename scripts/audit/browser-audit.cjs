// Read-only route samples. Never authenticate, submit a form, or permit HTTP writes.
const path = require('node:path');
const fs = require('node:fs');
const zlib = require('node:zlib');
const root = path.resolve(__dirname, '../..');
const modules = { paths: [path.join(root, 'frontend')] };
const { chromium } = require(require.resolve('@playwright/test', modules));
const AxeBuilder = require(require.resolve('@axe-core/playwright', modules)).default;
const origin = process.env.TNL_AUDIT_ORIGIN || 'https://labtnl.site';
const output = process.env.TNL_AUDIT_OUTPUT;
if (!output) throw new Error('TNL_AUDIT_OUTPUT is required');

(async () => {
  const browser = await chromium.launch();
  const results = [];
  try {
    const settings = await fetch(`${origin}/api/public/settings`).then(r => r.json());
    const events = await fetch(`${origin}/api/public/events`).then(r => r.json());
    for (const [name, width, locale, theme] of [
      ['desktop-en-light', 1440, 'en', 'light'], ['mobile-id-dark', 390, 'id', 'dark'],
    ]) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
      let blockedWrites = 0;
      await context.route('**/*', route => {
        if (!['GET', 'HEAD'].includes(route.request().method())) {
          blockedWrites++;
          return route.abort();
        }
        return route.continue();
      });
      await context.addInitScript(({ settings, ids, locale, theme }) => {
        localStorage.setItem('tnl-locale', locale);
        localStorage.setItem('tnl-theme', theme);
        for (const id of ids) localStorage.setItem(`tnl-announcement-${settings.announcement?.version}-event-${id}`, 'dismissed');
        localStorage.setItem(`tnl-announcement-${settings.announcement?.version}`, 'dismissed');
        new PerformanceObserver(list => {
          for (const entry of list.getEntries()) window.__auditLcp = entry.startTime;
        }).observe({ type: 'largest-contentful-paint', buffered: true });
        window.__auditCls = 0;
        new PerformanceObserver(list => {
          for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.__auditCls += entry.value;
        }).observe({ type: 'layout-shift', buffered: true });
      }, { settings, ids: events.map(e => e.id), locale, theme });
      for (const route of ['/', '/member', '/activity', '/activity/events/item', '/news', '/publications', '/contact', '/open-house', '/privacy', '/terms', '/admin/login']) {
        const page = await context.newPage();
        let jsErrors = 0;
        page.on('pageerror', () => jsErrors++);
        const response = await page.goto(origin + route, { waitUntil: 'networkidle', timeout: 45000 });
        const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
        const metrics = await page.evaluate(() => {
          const nav = performance.getEntriesByType('navigation')[0];
          const resources = performance.getEntriesByType('resource');
          const body = document.documentElement;
          return {
            titlePresent: !!document.title, h1Count: document.querySelectorAll('h1').length,
            canonicalCount: document.querySelectorAll('link[rel=canonical]').length,
            overflowPx: Math.max(0, body.scrollWidth - innerWidth),
            ttfbMs: Math.round(nav.responseStart), domCompleteMs: Math.round(nav.domComplete),
            // Diagnostic sum only; official CLS uses maximum session windows.
            lcpMs: Math.round(window.__auditLcp || 0), layoutShiftSum: window.__auditCls,
            sameOriginTransferBytes: resources.filter(r => new URL(r.name).origin === location.origin).reduce((s, r) => s + r.transferSize, nav.transferSize),
            jsResources: resources.filter(r => /\.js(?:\?|$)/.test(r.name)).length,
            imagesMissingAlt: document.querySelectorAll('img:not([alt])').length,
            brokenImages: [...document.images].filter(i => i.complete && !i.naturalWidth).length,
          };
        });
        const violations = axe.violations.map(v => ({ id: v.id, impact: v.impact, count: v.nodes.length,
          // Selectors only: HTML snippets may contain public profiles or form data.
          targets: v.nodes.slice(0, 8).map(n => n.target), help: v.helpUrl }));
        const row = { profile: name, route, status: response.status(), jsErrors, ...metrics, violations };
        results.push(row);
        console.log(JSON.stringify(row));
        await page.close();
      }
      results.push({ profile: name, blockedWrites, applicationWritesSent: 0 });
      await context.close();
    }
  } finally {
    await browser.close();
    fs.writeFileSync(output, JSON.stringify({ at: new Date().toISOString(), origin, results }, null, 2));
  }
  const dist = path.join(root, 'frontend/dist/assets');
  const sizes = fs.readdirSync(dist).filter(f => /\.(js|css)$/.test(f)).map(file => {
    const bytes = fs.readFileSync(path.join(dist, file));
    return { file, bytes: bytes.length, gzipBytes: zlib.gzipSync(bytes).length };
  }).sort((a, b) => b.gzipBytes - a.gzipBytes);
  fs.writeFileSync(output.replace(/\.json$/, '-bundle.json'), JSON.stringify(sizes, null, 2));
})().catch(error => { console.error(error.message); process.exitCode = 1; });
