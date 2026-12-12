// Playwright 端到端验证：羊群突围渲染、物理撞晕与冲锋撞狼、四大道具、TNT 炸药、自动通关至胜利页、AE 导出、8 渠道 H5 导出、搭建器
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const shotDir = process.env.SHOT_DIR || '';

function findChrome() {
  const cands = [
    process.env.CHROME,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].filter(Boolean);
  for (const p of cands) if (fs.existsSync(p)) return p;
  return undefined;
}

const server = http.createServer((req, res) => {
  const fp = path.join(root, req.url === '/' ? 'index.html' : req.url.split('?')[0]);
  if (fs.existsSync(fp) && fs.statSync(fp).isFile()) {
    res.writeHead(200, { 'Content-Type': fp.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream' });
    fs.createReadStream(fp).pipe(res);
  } else { res.writeHead(404); res.end('Not found'); }
});

let pass = 0, fail = 0;
const check = (c, m) => { console.log(c ? 'PASS' : 'FAIL', m); c ? pass++ : fail++; };

await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/index.html`;
const browser = await chromium.launch({ executablePath: findChrome(), headless: true, args: ['--no-sandbox', '--disable-gpu-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 920 } });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

try {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.__app && !!window.__app.G, null, { timeout: 10000 });
  await page.waitForTimeout(450);

  // 1. 初始加载第 1 关（经典高密牧场，10×14）
  const init = await page.evaluate(() => ({
    n: __app.G.n,
    cols: __app.LV.cols, rows: __app.LV.rows,
    pieces: __app.LV.pieces.length,
    bossHp: __app.G.wolves[0].hp,
    panelRows: document.querySelectorAll('#panelBody .row').length,
  }));
  check(init.n === 1 && init.cols === 10 && init.rows === 14 && init.pieces >= 60,
    `初始加载第 1 关（${init.cols}×${init.rows}，${init.pieces} 只动物，领头狼 HP=${init.bossHp}，面板 ${init.panelRows} 项设置）`);

  if (shotDir) {
    fs.mkdirSync(shotDir, { recursive: true });
    await page.screenshot({ path: path.join(shotDir, 'editor_L1.png') });
    await page.locator('#stage').screenshot({ path: path.join(shotDir, 'stage_L1.png') });
  }

  // 2. 验证：畅通小羊飞奔撞狼（扣血 + 击退） + 被阻挡小羊撞晕弹回 + 土路 TNT 引爆
  const actRes = await page.evaluate(async () => {
    const sol = __app.LV.solution;
    const hp0 = __app.G.wolves[0].hp;
    const blockedId = sol[sol.length - 1];
    const blkOk = __app.tapAnimal(blockedId);
    const hasBonk = __app.G.bonks.has(blockedId);
    // 间隔放飞前 8 只畅通羊形成连续冲锋流
    for (let i = 0; i < 8; i++) {
      __app.tapAnimal(sol[i]);
      if (i < 7) await new Promise(r => setTimeout(r, 110));
    }
    return { blkOk, hasBonk, runners: __app.G.runners.length, hp0 };
  });
  check(actRes.blkOk === false && actRes.hasBonk, '点击被阻挡小羊触发撞晕弹回动画且停留在原位');
  check(actRes.runners >= 5, `连续放飞 8 只畅通羊进入土路顺时针冲锋 (活跃 runners=${actRes.runners})`);

  // 等待 700ms 正好捕捉小羊迎面撞穿狼群、白尘满道、黄绿「3」飘字的高燃瞬间
  await page.waitForTimeout(700);
  if (shotDir) await page.locator('#stage').screenshot({ path: path.join(shotDir, 'stage_mid.png') });
  await page.waitForTimeout(700);
  const afterCombat = await page.evaluate(() => ({
    bossHp: __app.G.wolves[0].hp,
    tntOk: __app.triggerTrackTnt(),
    tntLeft: __app.G.tntLeft,
  }));
  check(afterCombat.bossHp < actRes.hp0, `顺时针飞奔小羊成功迎面撞击狼群扣血 (${actRes.hp0} → ${afterCombat.bossHp})`);
  check(afterCombat.tntOk && afterCombat.tntLeft === 0, '土路左侧 TNT 红炸药可引爆击退狼群');

  // 3. 第 2 关（快局）开 AE 记录 + 自动通关弹出「胜利」结算页
  await page.evaluate(() => {
    __app.setSetting('autoSpeed', 6.5);
    __app.setSetting('autoNext', false);
    __app.setSetting('moveMin', 25); __app.setSetting('moveMax', 35);
    __app.setSetting('delayMin', 0); __app.setSetting('delayMax', 10);
    __app.setSetting('handImage', '');
    __app.newGame(true, 2);
    __app.aeStart();
    __app.autoSolve();
  });
  await page.waitForFunction(() => __app.G.panel === 'win', null, { timeout: 25000 });
  await page.waitForTimeout(450);
  check(await page.evaluate(() => __app.G.cleared && __app.G.panel === 'win'), '第 2 关自动通关成功弹出「胜利」聚光灯结算页');
  if (shotDir) await page.locator('#stage').screenshot({ path: path.join(shotDir, 'stage_win.png') });

  // 4. AE 工程导出验证
  const aeRes = await page.evaluate(() => __app.aeStopAndExport());
  check(aeRes && aeRes.size > 5000 && aeRes.stats.layers >= 8, `AE 工程导出成功 (${aeRes ? (aeRes.size / 1024).toFixed(1) + 'KB, ' + aeRes.stats.layers + ' 图层' : 'null'})`);

  // 5. 8 渠道 H5 试玩包导出验证
  const h5Res = await page.evaluate(() => __app.exportH5Zip());
  check(h5Res && h5Res.formats.length === 8 && h5Res.sizes.facebook < 2 * 1048576,
    `H5 8 渠道导出成功（Facebook 单文件 ${(h5Res.sizes.facebook / 1024).toFixed(0)} KB ≤ 2MB，ZIP ${(h5Res.totalBytes / 1024).toFixed(0)} KB）`);

  // 6. 工作室级关卡搭建器验证（打开 + 显示解序 + 一键修死锁 + 截图）
  await page.evaluate(() => { __app.newGame(true, 1); __app.BUILDER.open(); });
  await page.waitForTimeout(350);
  check(await page.evaluate(() => __app.BUILDER.isOpen() && !!document.getElementById('se-canvas')), '工作室级关卡搭建器正常打开');
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('.se-cbar button')].find(x => x.textContent.includes('显示解序'));
    if (b) b.click();
  });
  await page.waitForTimeout(300);
  if (shotDir) await page.screenshot({ path: path.join(shotDir, 'builder.png') });
  const footTxt = await page.evaluate(() => document.querySelector('.se-foot')?.textContent || '');
  check(footTxt.includes('可解') && footTxt.includes('动物') && footTxt.includes('小怪'), `关卡搭建器实时可解性校验通过 (${footTxt.slice(0, 28)})`);

  // 6b. 小怪波次搭建验证（切到小怪标签 -> 载入双Boss预设 -> 新增棕毛狼 -> 立即试玩验证主舞台同步）
  await page.evaluate(() => {
    const t = [...document.querySelectorAll('.se-tab')].find(x => x.textContent.includes('小怪'));
    if (t) t.click();
  });
  await page.waitForTimeout(220);
  if (shotDir) await page.screenshot({ path: path.join(shotDir, 'builder_wolves.png') });
  await page.evaluate(() => {
    const p = [...document.querySelectorAll('.se-pane button')].find(x => x.textContent.includes('双Boss压境'));
    if (p) p.click();
  });
  await page.waitForTimeout(180);
  await page.evaluate(() => {
    const add = [...document.querySelectorAll('.se-pane button')].find(x => x.textContent.includes('+ 🦊 棕狼'));
    if (add) add.click();
  });
  await page.waitForTimeout(180);
  await page.evaluate(() => {
    const play = [...document.querySelectorAll('.se-foot button')].find(x => x.textContent.includes('立即试玩'));
    if (play) play.click();
  });
  await page.waitForTimeout(260);
  const customWave = await page.evaluate(() => ({
    count: __app.G.wolves.length,
    bosses: __app.G.wolves.filter(w => w.variant === 'boss').length,
    lastVariant: __app.G.wolves[__app.G.wolves.length - 1]?.variant,
    firstHp: __app.G.wolves[0]?.hp,
  }));
  check(customWave.count === 9 && customWave.bosses === 2 && customWave.lastVariant === 'brown' && customWave.firstHp === 450,
    `关卡搭建器小怪波次同步试玩成功 (共 ${customWave.count} 只, ${customWave.bosses} Boss, 领头HP=${customWave.firstHp})`);

  // 7. 重开第 1 关（69 只动物经典高密牧场）验证极速全盘自动通关！
  await page.evaluate(() => {
    __app.BUILDER.close();
    __app.setSetting('autoSpeed', 8.0);
    __app.setSetting('moveMin', 20); __app.setSetting('moveMax', 25);
    __app.setSetting('delayMin', 0); __app.setSetting('delayMax', 5);
    __app.newGame(true, 1);
    __app.autoSolve();
  });
  await page.waitForFunction(() => __app.G.cleared && __app.ST.remaining === 0, null, { timeout: 35000 });
  check(await page.evaluate(() => __app.G.cleared && __app.ST.remaining === 0), '第 1 关（经典高密牧场）自动通关清空全部动物！');

  check(errors.length === 0, '零控制台/页面报错' + (errors.length ? ': ' + errors.join(' | ') : ''));
} finally {
  await browser.close();
  server.close();
}

console.log(`run-test: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
