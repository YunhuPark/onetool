const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

// gukbap.html 의 실제 인라인 스크립트를 최소 DOM 으로 실행한다.
// 로컬스토리지에 사용자가 넣은 값(이름·아이콘·단위 등)이 HTML 로 해석되지 않아야 한다.
function app(customGukbap) {
  const nodes = new Map();
  const storage = new Map();
  if (customGukbap !== undefined) storage.set('customGukbap', JSON.stringify(customGukbap));
  const node = id => {
    if (!nodes.has(id)) nodes.set(id, { id, value: '', innerText: '', innerHTML: '', style: {} });
    return nodes.get(id);
  };
  const ctx = vm.createContext({
    document: { getElementById: node },
    localStorage: {
      getItem: key => (storage.has(key) ? storage.get(key) : null),
      setItem: (key, value) => storage.set(key, String(value)),
    },
    alert() {},
    console,
  });
  const html = fs.readFileSync(path.join(__dirname, '../gukbap.html'), 'utf8');
  vm.runInContext(html.match(/<script>([\s\S]*?)<\/script>/)[1], ctx);
  return { ctx, nodes };
}

test('custom items loaded from localStorage are escaped before innerHTML', () => {
  const { ctx, nodes } = app([
    {
      id: 'custom_1',
      icon: '<img src=x onerror=alert(1)>',
      name: '<script>alert(1)</script>',
      desc: '<b>desc</b>',
      price: 1000,
      unit: '"><svg onload=alert(1)>',
      color: 'highlight-green" onmouseover="alert(1)',
    },
  ]);

  ctx.addAmount(10000);
  const html = nodes.get('resultList').innerHTML;

  assert.ok(!html.includes('<script>alert(1)</script>'), 'script tag must not be emitted');
  assert.ok(!html.includes('<img src=x'), 'img tag must not be emitted');
  assert.ok(!html.includes('<svg onload'), 'svg tag must not be emitted');
  assert.ok(!html.includes('onmouseover="'), 'attribute must not break out of class');
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.ok(html.includes('&lt;b&gt;desc&lt;/b&gt;'));
});

test('default items still render normally', () => {
  const { ctx, nodes } = app();
  ctx.addAmount(9000);
  const html = nodes.get('resultList').innerHTML;
  assert.ok(html.includes('뜨끈한 국밥'));
  assert.ok(html.includes('highlight-orange'));
  assert.ok(html.includes('>1<'), '국밥 9,000원 기준 9,000원 입력 시 1그릇');
});
