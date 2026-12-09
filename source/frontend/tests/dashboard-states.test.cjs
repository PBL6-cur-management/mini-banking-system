// SSR checks for financial privacy and independent service degradation.
// Run with: node tests/dashboard-states.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

function render(name, query, hidden = false, hoveredDay = null) {
  const cache = new Map();
  function load(file) {
    if (cache.has(file)) return cache.get(file);
    const output = {};
    cache.set(file, output);
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    function imports(id) {
      if (id === 'react') return { ...React, useState: () => [hoveredDay, () => {}] };
      if (id === '@tanstack/react-query') return { useQuery: () => query };
      if (id.includes('/api/')) return {};
      if (id.endsWith('/useHideAmounts')) return { useHideAmounts: () => [hidden, () => {}] };
      if (id.endsWith('/Button')) return { Button: ({ children }) => React.createElement('button', null, children) };
      if (!id.startsWith('.')) return require(id);
      const base = path.resolve(path.dirname(file), id);
      const resolved = ['.tsx', '.ts'].map(ext => base + ext).find(fs.existsSync);
      return load(resolved);
    }
    new Function('require', 'exports', code)(imports, output);
    return output;
  }
  const component = load(path.resolve(__dirname, '../src/features/dashboard', name + '.tsx'))[name];
  return renderToStaticMarkup(React.createElement(component));
}
const cashflow = {
  days: 14, from: '2026-12-01', to: '2026-12-14', dataAsOf: null,
  totals: { inflow: 1234567, outflow: 234567, net: 1000000, count: 2 },
  series: [{ date: '2026-12-01', label: '01/12', inflow: 1234567, outflow: 234567, net: 1000000, count: 2 }],
};
const limit = { usedAmount: 80000000, dailyLimit: 100000000, remainingAmount: 20000000, perTransactionLimit: 50000000, utilizationPercent: 80 };
test('cashflow renders real paired bars and an exact-date detail tooltip', () => {
  const html = render('CashflowChart', { data: cashflow }, false, 0);
  assert.match(html, /var\(--color-credit\)/);
  assert.match(html, /var\(--color-debit\)/);
  assert.match(html, /role="tooltip"/);
  assert.match(html, /01\/12\/2026/);
  assert.match(html, /1\.234\.567/);
  assert.match(html, /Chênh lệch ròng/);
});
test('privacy removes chart geometry, tooltip, and all exact amounts', () => {
  const html = render('CashflowChart', { data: cashflow }, true, 0);
  assert.doesNotMatch(html, /<svg|role="tooltip"|1\.234\.567|234567|1000000/);
  assert.match(html, /đang được ẩn/);
});
test('cashflow degradation offers retry and does not present stale data as live', () => {
  const html = render('CashflowChart', { isError: true, data: cashflow });
  assert.match(html, /tạm thời chưa sẵn sàng/);
  assert.match(html, /Thử lại/);
  assert.doesNotMatch(html, /<svg|1\.234\.567/);
});
test('loading and empty cashflow have distinct Vietnamese states', () => {
  assert.match(render('CashflowChart', {}), /Đang tải dòng tiền/);
  assert.match(render('CashflowChart', { data: { ...cashflow, totals: { ...cashflow.totals, count: 0 }, series: [] } }), /Chưa có giao dịch/);
});
test('daily quota turns amber at 80 percent and clamps oversized progress', () => {
  assert.match(render('DailyLimitMeter', { data: limit }), /bg-warning/);
  assert.match(render('DailyLimitMeter', { data: limit }), /width:80%/);
  assert.match(render('DailyLimitMeter', { data: { ...limit, utilizationPercent: 150 } }), /width:100%/);
  assert.match(render('DailyLimitMeter', { data: { ...limit, utilizationPercent: 79 } }), /bg-brand-600/);
});
test('quota privacy masks amounts and removes the accessible utilization value', () => {
  const html = render('DailyLimitMeter', { data: limit }, true);
  assert.doesNotMatch(html, /80\.000\.000|100\.000\.000|aria-valuenow|width:80%/);
  assert.match(html, /width:0%/);
});
test('quota failure remains independent and does not invent a fallback limit', () => {
  const html = render('DailyLimitMeter', { isError: true });
  assert.match(html, /Chưa tải được hạn mức hôm nay/);
  assert.doesNotMatch(html, /100\.000\.000|50\.000\.000/);
});
