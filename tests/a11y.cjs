// 접근성 자동 검사 (axe-core, WCAG 2.1 A·AA)
//   npm install --prefix /tmp/a11y --no-package-lock playwright@1.65.1 axe-core@4.14.1
//   NODE_PATH=/tmp/a11y/node_modules node tests/a11y.cjs
// 각 페이지를 처음 연 상태만 검사한다. 통과가 "접근성 문제 없음"을 뜻하지는 않는다.
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..');
const axeSource = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const pages = fs.readdirSync(root).filter((name) => name.endsWith('.html'));

(async () => {
  // CHROME_PATH: 이미 설치된 크롬을 쓸 때만 지정한다.
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  let failed = 0;
  for (const name of pages) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    // 광고·폰트 같은 외부 응답에 결과가 흔들리지 않게 막는다.
    await context.route(/^https?:/, (route) => route.abort());
    const page = await context.newPage();
    await page.goto(pathToFileURL(path.join(root, name)).href, { waitUntil: 'load' });
    // 나타나는 애니메이션이 끝난 뒤에 재야 글자색이 정확하다.
    await page.evaluate(() => Promise.all(document.getAnimations()
      .filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))));
    await page.evaluate(axeSource);
    const { violations } = await page.evaluate(() =>
      window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }));
    const found = violations.flatMap((v) => v.nodes.map((n) => `   ${v.id} | ${n.target.join(' ')} | ${n.any[0]?.message ?? v.help}`));
    console.log(`${found.length ? '✗' : '✓'} ${name}`);
    if (found.length) console.log(found.join('\n'));
    failed += found.length;
    await context.close();
  }
  await browser.close();
  if (failed) { console.error(`\n접근성 문제 ${failed}곳`); process.exitCode = 1; }
})();
