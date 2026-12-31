import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.join(__dirname, '.env');

if (!fs.existsSync(envPath)) {
  console.error('[SCREENSHOTS] Missing demo/.env file.');
  process.exit(1);
}

dotenv.config({ path: envPath });

const APP_URL = (process.env.DEMO_APP_URL || 'http://localhost:5173').replace(/\/$/, '');
const COMPANY_CODE = (process.env.DEMO_COMPANY_CODE || '').trim();
const ADMIN_EMAIL = (process.env.DEMO_ADMIN_EMAIL || '').trim();
const ADMIN_PASSWORD = process.env.DEMO_ADMIN_PASSWORD || '';
const MANAGER_EMAIL = (process.env.DEMO_MANAGER_EMAIL || '').trim();
const MANAGER_PASSWORD = process.env.DEMO_MANAGER_PASSWORD || '';
const WORKER_EMAIL = (process.env.DEMO_WORKER_EMAIL || '').trim();
const WORKER_PASSWORD = process.env.DEMO_WORKER_PASSWORD || '';

const OUT_ROOT = path.join(__dirname, 'screenshots');
const DIRS = {
  admin: path.join(OUT_ROOT, 'admin'),
  manager: path.join(OUT_ROOT, 'manager'),
  worker: path.join(OUT_ROOT, 'worker'),
  workerPhone: path.join(OUT_ROOT, 'worker', 'phone'),
};

for (const d of Object.values(DIRS)) {
  fs.mkdirSync(d, { recursive: true });
}

const manifest = [];

async function waitForPageReady(page, extraMs = 900) {
  await page.waitForLoadState('networkidle').catch(() => {});
  // Wait for spinners and skeletons to vanish
  await page
    .waitForFunction(
      () =>
        document.querySelectorAll('.animate-spin, .animate-pulse').length === 0,
      { timeout: 10000 }
    )
    .catch(() => {});

  // Wait for all visible <img> elements to finish loading
  await page
    .evaluate(async () => {
      const imgs = Array.from(document.querySelectorAll('img'));
      await Promise.all(
        imgs.map((img) => {
          if (img.complete) return Promise.resolve();
          return new Promise((res) => {
            img.addEventListener('load', res, { once: true });
            img.addEventListener('error', res, { once: true });
            setTimeout(res, 4000);
          });
        })
      );
    })
    .catch(() => {});

  // Wait for Google Fonts (Inter) to be ready
  await page.evaluate(() => document.fonts?.ready).catch(() => {});
  await page.waitForTimeout(extraMs);
}

async function prepareDomForCleanShot(page, { fullPage = true, isPhone = false } = {}) {
  await page.evaluate(
    ({ fullPageMode, phoneMode }) => {
      // Mask 10-digit phone numbers in visible text nodes so no real personal phone numbers appear
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const nodes = [];
      let n;
      while ((n = walker.nextNode())) nodes.push(n);
      for (const node of nodes) {
        if (!node.nodeValue) continue;
        if (/(?:\+91[\s-]?)?[6-9]\d{9}\b/.test(node.nodeValue)) {
          node.nodeValue = node.nodeValue.replace(
            /(\+91[\s-]?)?([6-9]\d)\d{6}(\d{2})\b/g,
            (_, prefix = '', head, tail) => `${prefix}${head}••••••${tail}`
          );
        }
      }

      // Remove any previous shot helper style
      document.getElementById('ss-shot-fix')?.remove();

      if (fullPageMode) {
        const style = document.createElement('style');
        style.id = 'ss-shot-fix';
        style.textContent = `
          /* Ensure full-page screenshots never repeat sticky headers or cut off scrollable sidebars/tables */
          header.sticky { position: relative !important; top: auto !important; }
          aside.fixed.lg\\:block { position: absolute !important; top: 0 !important; bottom: 0 !important; height: 100% !important; min-height: 100vh !important; }
          .min-h-screen { position: relative !important; }
          .ss-table-sticky thead th { position: static !important; }
          ${
            phoneMode
              ? `nav[aria-label="Worker quick navigation"] { position: static !important; margin-top: 16px !important; }
                 main { padding-bottom: 16px !important; }`
              : ''
          }
        `;
        document.head.appendChild(style);
      }
    },
    { fullPageMode: fullPage, phoneMode: isPhone }
  );
  await page.waitForTimeout(250);
}

async function cleanupDomAfterShot(page) {
  await page.evaluate(() => {
    document.getElementById('ss-shot-fix')?.remove();
  }).catch(() => {});
}

async function capture(page, { panel, filename, caption, fullPage = true, isPhone = false, extraMs = 900 }) {
  const dir = DIRS[panel];
  const outPath = path.join(dir, filename);
  const relPath = path.relative(OUT_ROOT, outPath).replace(/\\/g, '/');

  try {
    await waitForPageReady(page, extraMs);
    await prepareDomForCleanShot(page, { fullPage, isPhone });

    await page.screenshot({
      path: outPath,
      fullPage,
      animations: 'disabled',
    });

    const bodyText = await page.locator('body').innerText().catch(() => '');
    const issues = [];
    if (/Page not found|Access Denied \(403\)|Something went wrong/i.test(bodyText)) {
      issues.push('Error or blocked screen detected');
    }
    if (/No .* yet|No matching|No records|No data/i.test(bodyText) && bodyText.length < 450) {
      issues.push('Empty state shown');
    }

    await cleanupDomAfterShot(page);

    manifest.push({
      panel,
      relPath,
      caption,
      status: issues.length > 0 ? `WARN: ${issues.join('; ')}` : 'OK',
    });
    console.log(`[SHOT] ${relPath} — ${caption}${issues.length ? ` (${issues.join('; ')})` : ''}`);
  } catch (err) {
    await cleanupDomAfterShot(page);
    manifest.push({
      panel,
      relPath,
      caption,
      status: `FAIL: ${err.message.split('\n')[0]}`,
    });
    console.log(`[FAIL] ${relPath} — ${err.message.split('\n')[0]}`);
  }
}

async function signIn(page, { email, password }) {
  await page.goto(`${APP_URL}/login`, { waitUntil: 'networkidle' });
  await page.locator('#login-email').fill(email);
  await page.locator('#login-password').fill(password);
  if (COMPANY_CODE) {
    const codeToggle = page.getByRole('button', { name: /Use a Company Code/i });
    if (await codeToggle.isVisible().catch(() => false)) await codeToggle.click();
    const codeInput = page.locator('#login-company-code');
    if (await codeInput.isVisible().catch(() => false)) await codeInput.fill(COMPANY_CODE);
  }
  const [loginRes] = await Promise.all([
    page.waitForResponse((r) => r.url().includes('/api/auth/login') && r.request().method() === 'POST', { timeout: 15000 }).catch(() => null),
    page.getByRole('button', { name: /^Sign in$/i }).click(),
  ]);
  if (loginRes && !loginRes.ok()) {
    const body = await loginRes.json().catch(() => ({}));
    throw new Error(`Login HTTP ${loginRes.status()}: ${body.message || 'Failed'}`);
  }
  await page.waitForURL((u) => !u.pathname.endsWith('/login'), { timeout: 15000 });
  await waitForPageReady(page, 1000);
}

function writeIndex() {
  const counts = {
    admin: manifest.filter((m) => m.panel === 'admin').length,
    manager: manifest.filter((m) => m.panel === 'manager').length,
    worker: manifest.filter((m) => m.panel === 'worker').length,
    workerPhone: manifest.filter((m) => m.panel === 'workerPhone').length,
  };

  const renderSection = (title, panelKey) => {
    const items = manifest.filter((m) => m.panel === panelKey);
    return [
      `## ${title} (${items.length} screenshots)`,
      '',
      '| File | Caption | Status |',
      '| :--- | :--- | :--- |',
      ...items.map((m) => `| \`${m.relPath}\` | ${m.caption} | ${m.status} |`),
      '',
    ].join('\n');
  };

  const md = [
    '# ShramSetu — Screenshot Index',
    '',
    `- **Generated:** ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST`,
    `- **Laptop Viewport:** \`1440×900\` (\`deviceScaleFactor: 2\`, full-page PNG)`,
    `- **Worker Phone Viewport:** \`390×844\` (\`deviceScaleFactor: 3\`, full-page PNG)`,
    `- **Totals:** Admin = **${counts.admin}**, Manager = **${counts.manager}**, Worker (Laptop) = **${counts.worker}**, Worker (Phone) = **${counts.workerPhone}** (Grand Total: **${manifest.length}**)`,
    '',
    renderSection('Admin Panel & Auth', 'admin'),
    renderSection('Site Manager Panel', 'manager'),
    renderSection('Worker Panel (Laptop)', 'worker'),
    renderSection('Worker Panel (Phone 390×844)', 'workerPhone'),
  ].join('\n');

  fs.writeFileSync(path.join(OUT_ROOT, 'index.md'), md, 'utf8');
}

async function main() {
  // Clean old screenshots for a fresh, accurate set
  for (const d of Object.values(DIRS)) {
    for (const f of fs.readdirSync(d)) {
      const full = path.join(d, f);
      if (fs.statSync(full).isFile() && f.endsWith('.png')) fs.unlinkSync(full);
    }
  }

  const browser = await chromium.launch({ headless: true });

  try {
    // ═══════════════════════════════════════════════════════════════════════
    // 1. PUBLIC + ADMIN PANEL (1440x900 @2x)
    // ═══════════════════════════════════════════════════════════════════════
    const ctxAdmin = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 2,
    });
    const pAdmin = await ctxAdmin.newPage();

    await pAdmin.goto(`${APP_URL}/login`, { waitUntil: 'networkidle' });
    await capture(pAdmin, { panel: 'admin', filename: '00a-login.png', caption: 'Split-screen Login page with ShramSetu branding' });

    await pAdmin.goto(`${APP_URL}/register`, { waitUntil: 'networkidle' });
    await capture(pAdmin, { panel: 'admin', filename: '00b-register.png', caption: 'Split-screen Company Registration page' });

    await pAdmin.goto(`${APP_URL}/health`, { waitUntil: 'networkidle' });
    await capture(pAdmin, { panel: 'admin', filename: '00c-health.png', caption: 'System Health Check showing live API and MongoDB status' });

    await signIn(pAdmin, { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });

    // 01 Dashboard
    await pAdmin.goto(`${APP_URL}/admin`, { waitUntil: 'networkidle' });
    await capture(pAdmin, { panel: 'admin', filename: '01-dashboard.png', caption: 'Admin Operations Dashboard with KPIs and 4 Recharts charts', extraMs: 1400 });

    // 02 Projects + 03 New Project Modal + 04 Project Detail + 05 Add Site Map Modal
    await pAdmin.goto(`${APP_URL}/admin/projects`, { waitUntil: 'networkidle' });
    await capture(pAdmin, { panel: 'admin', filename: '02-projects.png', caption: 'Admin Projects directory with search and status filters' });

    const firstProjHref = await pAdmin.locator('a[href^="/admin/projects/"]').first().getAttribute('href').catch(() => null);

    const newProjBtn = pAdmin.getByRole('button', { name: /New Project|Create Project/i }).first();
    if (await newProjBtn.isVisible().catch(() => false)) {
      await newProjBtn.click();
      await pAdmin.waitForTimeout(400);
      await capture(pAdmin, { panel: 'admin', filename: '03-project-new-modal.png', caption: 'Create New Project modal form', fullPage: false });
    }

    if (firstProjHref) {
      await pAdmin.goto(`${APP_URL}${firstProjHref}`, { waitUntil: 'networkidle' });
      await capture(pAdmin, { panel: 'admin', filename: '04-project-detail.png', caption: 'Project Detail page with construction sites list' });

      const addSiteBtn = pAdmin.getByRole('button', { name: /Add Site|New Site/i }).first();
      if (await addSiteBtn.isVisible().catch(() => false)) {
        await addSiteBtn.click();
        await pAdmin.waitForTimeout(1600); // Wait for Leaflet OpenStreetMap tiles
        await capture(pAdmin, { panel: 'admin', filename: '05-site-new-modal.png', caption: 'Add Site modal with interactive Leaflet geofence map', fullPage: false, extraMs: 1200 });
      }
    }

    // 06 Workers + 07 Worker Detail
    await pAdmin.goto(`${APP_URL}/admin/workers`, { waitUntil: 'networkidle' });
    await capture(pAdmin, { panel: 'admin', filename: '06-workers.png', caption: 'Admin Workers directory with wage types and filters' });

    const firstWorkerHref = await pAdmin.locator('a[href^="/admin/workers/"]').first().getAttribute('href').catch(() => null);
    if (firstWorkerHref) {
      await pAdmin.goto(`${APP_URL}${firstWorkerHref}`, { waitUntil: 'networkidle' });
      await capture(pAdmin, { panel: 'admin', filename: '07-worker-detail.png', caption: 'Worker Detail profile with wage history timeline' });
    }

    // 08 Tasks
    await pAdmin.goto(`${APP_URL}/admin/tasks`, { waitUntil: 'networkidle' });
    await capture(pAdmin, { panel: 'admin', filename: '08-tasks.png', caption: 'Admin Task Management list and priority filters' });

    // 09 Attendance QR + 10 Attendance Daily
    await pAdmin.goto(`${APP_URL}/admin/attendance`, { waitUntil: 'networkidle' });
    const qrTabA = pAdmin.getByRole('button', { name: /Site QR/i }).first();
    if (await qrTabA.isVisible().catch(() => false)) {
      await qrTabA.click();
      await capture(pAdmin, { panel: 'admin', filename: '09-attendance-qr.png', caption: 'Admin Attendance — Live rotating 60s signed Site QR screen', extraMs: 1200 });
    }
    const dailyTabA = pAdmin.getByRole('button', { name: /Daily/i }).first();
    if (await dailyTabA.isVisible().catch(() => false)) {
      await dailyTabA.click();
      await capture(pAdmin, { panel: 'admin', filename: '10-attendance-daily.png', caption: 'Admin Attendance — Daily register and manual marking controls' });
    }

    // 11 Inventory
    await pAdmin.goto(`${APP_URL}/admin/inventory`, { waitUntil: 'networkidle' });
    await capture(pAdmin, { panel: 'admin', filename: '11-inventory.png', caption: 'Admin Materials & Inventory stock ledger with low-stock alerts' });

    // 12 Progress
    await pAdmin.goto(`${APP_URL}/admin/progress`, { waitUntil: 'networkidle' });
    await capture(pAdmin, { panel: 'admin', filename: '12-progress.png', caption: 'Admin Project & Site Milestone Progress tracker' });

    // 13 Safety
    await pAdmin.goto(`${APP_URL}/admin/safety`, { waitUntil: 'networkidle' });
    await capture(pAdmin, { panel: 'admin', filename: '13-safety.png', caption: 'Admin Safety daily PPE checklists and incident register' });

    // 14 Problems + 15 Problem Detail Modal
    await pAdmin.goto(`${APP_URL}/admin/problems`, { waitUntil: 'networkidle' });
    await capture(pAdmin, { panel: 'admin', filename: '14-problems.png', caption: 'Admin AI Site Problem Management with status tabs' });

    const revBtnA = pAdmin.locator('table tbody button:has-text("Review")').first();
    if (await revBtnA.isVisible().catch(() => false)) {
      await revBtnA.click();
      await pAdmin.waitForTimeout(1400);
      await capture(pAdmin, { panel: 'admin', filename: '15-problem-detail-modal.png', caption: 'Problem Review modal with private photos, AI suggestion, and chat', fullPage: false, extraMs: 1200 });
    }

    // 16 Payroll + 17 Payroll Detail
    await pAdmin.goto(`${APP_URL}/admin/payroll`, { waitUntil: 'networkidle' });
    await capture(pAdmin, { panel: 'admin', filename: '16-payroll.png', caption: 'Admin Monthly Payroll summary and generation screen' });

    const payDetailHref = await pAdmin.locator('a[href^="/admin/payroll/"]:not([href="/admin/payroll/advances"])').first().getAttribute('href').catch(() => null);
    if (payDetailHref) {
      await pAdmin.goto(`${APP_URL}${payDetailHref}`, { waitUntil: 'networkidle' });
      await capture(pAdmin, { panel: 'admin', filename: '17-payroll-detail.png', caption: 'Payroll Detail with day-wise breakdown, advance deductions, and payments' });
    }

    // 18 Advances
    await pAdmin.goto(`${APP_URL}/admin/payroll/advances`, { waitUntil: 'networkidle' });
    await capture(pAdmin, { panel: 'admin', filename: '18-advances.png', caption: 'Admin Salary Advance Management and payment recording' });

    // 19-21 Reports tabs
    await pAdmin.goto(`${APP_URL}/admin/reports`, { waitUntil: 'networkidle' });
    await capture(pAdmin, { panel: 'admin', filename: '19-reports-attendance.png', caption: 'Admin Reports — Attendance tab with CSV and PDF export' });

    const payRepTab = pAdmin.getByRole('button', { name: /^Payroll$/i }).first();
    if (await payRepTab.isVisible().catch(() => false)) {
      await payRepTab.click();
      await capture(pAdmin, { panel: 'admin', filename: '20-reports-payroll.png', caption: 'Admin Reports — Payroll tab with provisional and approved totals' });
    }

    const invRepTab = pAdmin.getByRole('button', { name: /^Inventory$/i }).first();
    if (await invRepTab.isVisible().catch(() => false)) {
      await invRepTab.click();
      await capture(pAdmin, { panel: 'admin', filename: '21-reports-inventory.png', caption: 'Admin Reports — Inventory stock and purchase spend summary' });
    }

    // 22 AI Assistant
    await pAdmin.goto(`${APP_URL}/admin/ai`, { waitUntil: 'networkidle' });
    await capture(pAdmin, { panel: 'admin', filename: '22-ai-assistant.png', caption: 'Admin Read-Only AI Assistant chat interface' });

    // 23 Users
    await pAdmin.goto(`${APP_URL}/admin/users`, { waitUntil: 'networkidle' });
    await capture(pAdmin, { panel: 'admin', filename: '23-users.png', caption: 'Admin Users & Roles management directory' });

    // 24 Notifications Popup
    await pAdmin.goto(`${APP_URL}/admin`, { waitUntil: 'networkidle' });
    const bellA = pAdmin.locator('button[aria-label*="notification" i]').first();
    if (await bellA.isVisible().catch(() => false)) {
      await bellA.click();
      await pAdmin.waitForTimeout(600);
      await capture(pAdmin, { panel: 'admin', filename: '24-notifications-popup.png', caption: 'Real-time Socket.IO Notifications dropdown popup', fullPage: false });
    }

    await ctxAdmin.close();

    // ═══════════════════════════════════════════════════════════════════════
    // 2. SITE MANAGER PANEL (1440x900 @2x)
    // ═══════════════════════════════════════════════════════════════════════
    const ctxMgr = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 2,
    });
    const pMgr = await ctxMgr.newPage();
    await signIn(pMgr, { email: MANAGER_EMAIL, password: MANAGER_PASSWORD });

    await pMgr.goto(`${APP_URL}/manager`, { waitUntil: 'networkidle' });
    await capture(pMgr, { panel: 'manager', filename: '01-dashboard.png', caption: 'Site Manager Dashboard scoped to assigned sites (zero financial data)', extraMs: 1400 });

    await pMgr.goto(`${APP_URL}/manager/sites`, { waitUntil: 'networkidle' });
    await capture(pMgr, { panel: 'manager', filename: '02-my-sites.png', caption: 'Site Manager My Sites list without project budgets' });

    await pMgr.goto(`${APP_URL}/manager/workers`, { waitUntil: 'networkidle' });
    await capture(pMgr, { panel: 'manager', filename: '03-my-workers.png', caption: 'Site Manager My Workers directory without wage details' });

    await pMgr.goto(`${APP_URL}/manager/tasks`, { waitUntil: 'networkidle' });
    await capture(pMgr, { panel: 'manager', filename: '04-tasks.png', caption: 'Site Manager Task assignment and tracking screen' });

    await pMgr.goto(`${APP_URL}/manager/attendance`, { waitUntil: 'networkidle' });
    const qrTabM = pMgr.getByRole('button', { name: /Site QR/i }).first();
    if (await qrTabM.isVisible().catch(() => false)) {
      await qrTabM.click();
      await capture(pMgr, { panel: 'manager', filename: '05-attendance-qr.png', caption: 'Site Manager live rotating Attendance QR screen', extraMs: 1200 });
    }
    const dailyTabM = pMgr.getByRole('button', { name: /Daily/i }).first();
    if (await dailyTabM.isVisible().catch(() => false)) {
      await dailyTabM.click();
      await capture(pMgr, { panel: 'manager', filename: '06-attendance-daily.png', caption: 'Site Manager Daily Attendance register for assigned sites' });
    }

    await pMgr.goto(`${APP_URL}/manager/inventory`, { waitUntil: 'networkidle' });
    await capture(pMgr, { panel: 'manager', filename: '07-inventory.png', caption: 'Site Manager Inventory usage view (purchase prices hidden)' });

    await pMgr.goto(`${APP_URL}/manager/progress`, { waitUntil: 'networkidle' });
    await capture(pMgr, { panel: 'manager', filename: '08-progress.png', caption: 'Site Manager Milestone Progress for assigned sites' });

    await pMgr.goto(`${APP_URL}/manager/safety`, { waitUntil: 'networkidle' });
    await capture(pMgr, { panel: 'manager', filename: '09-safety.png', caption: 'Site Manager Daily Safety Checklist & Incident Log' });

    await pMgr.goto(`${APP_URL}/manager/problems`, { waitUntil: 'networkidle' });
    await capture(pMgr, { panel: 'manager', filename: '10-problems.png', caption: 'Site Manager Site Problem Reports queue' });

    const revBtnM = pMgr.locator('table tbody button:has-text("Review")').first();
    if (await revBtnM.isVisible().catch(() => false)) {
      await revBtnM.click();
      await pMgr.waitForTimeout(1400);
      await capture(pMgr, { panel: 'manager', filename: '11-problem-detail-modal.png', caption: 'Site Manager Problem Resolution modal and report chat', fullPage: false, extraMs: 1200 });
    }

    await pMgr.goto(`${APP_URL}/manager/reports`, { waitUntil: 'networkidle' });
    await capture(pMgr, { panel: 'manager', filename: '12-reports.png', caption: 'Site Manager Operational Reports (financial tabs hidden)' });

    await pMgr.goto(`${APP_URL}/manager/ai`, { waitUntil: 'networkidle' });
    await capture(pMgr, { panel: 'manager', filename: '13-ai-assistant.png', caption: 'Site Manager Read-Only AI Assistant (Assigned Sites Only)' });

    await pMgr.goto(`${APP_URL}/manager`, { waitUntil: 'networkidle' });
    const bellM = pMgr.locator('button[aria-label*="notification" i]').first();
    if (await bellM.isVisible().catch(() => false)) {
      await bellM.click();
      await pMgr.waitForTimeout(600);
      await capture(pMgr, { panel: 'manager', filename: '14-notifications-popup.png', caption: 'Site Manager real-time Notifications dropdown', fullPage: false });
    }

    await ctxMgr.close();

    // ═══════════════════════════════════════════════════════════════════════
    // 3. WORKER PANEL — LAPTOP (1440x900 @2x)
    // ═══════════════════════════════════════════════════════════════════════
    const workerRoutes = [
      ['01-dashboard.png', '/worker', 'Worker Dashboard with quick links'],
      ['02-attendance.png', '/worker/attendance', 'Worker QR + GPS Attendance check-in/out and history'],
      ['03-tasks.png', '/worker/tasks', 'Worker My Tasks list and status controls'],
      ['04-problems.png', '/worker/problems', 'Worker Report Site Problem form, AI triage, and report chat'],
      ['05-advances.png', '/worker/advances', 'Worker Salary & Advance balance and request form'],
      ['06-salary-slips.png', '/worker/slips', 'Worker approved Salary Slips and PDF download'],
      ['07-profile.png', '/worker/profile', 'Worker My Profile details'],
    ];

    const ctxWrkDesk = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 2,
    });
    const pWrkDesk = await ctxWrkDesk.newPage();
    await signIn(pWrkDesk, { email: WORKER_EMAIL, password: WORKER_PASSWORD });

    for (const [filename, route, caption] of workerRoutes) {
      await pWrkDesk.goto(`${APP_URL}${route}`, { waitUntil: 'networkidle' });
      await capture(pWrkDesk, { panel: 'worker', filename, caption });
    }
    const workerStorage = await ctxWrkDesk.storageState();
    await ctxWrkDesk.close();

    // ═══════════════════════════════════════════════════════════════════════
    // 4. WORKER PANEL — PHONE (390x844 @3x, reuses worker session cookie)
    // ═══════════════════════════════════════════════════════════════════════
    const ctxWrkPhone = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
      storageState: workerStorage,
    });
    const pWrkPhone = await ctxWrkPhone.newPage();

    for (const [filename, route, caption] of workerRoutes) {
      await pWrkPhone.goto(`${APP_URL}${route}`, { waitUntil: 'networkidle' });
      await capture(pWrkPhone, {
        panel: 'workerPhone',
        filename,
        caption: `${caption} (Mobile 390×844)`,
        isPhone: true,
      });
    }
    await ctxWrkPhone.close();
  } finally {
    await browser.close();
  }

  writeIndex();
  console.log('\n════════════════ SCREENSHOTS COMPLETE ════════════════');
  console.log(`Index written to: ${path.join(OUT_ROOT, 'index.md')}`);
}

main().catch((err) => {
  console.error('[SCREENSHOTS FATAL]', err);
  process.exit(1);
});
