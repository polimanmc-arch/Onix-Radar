const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');

function loadIntecFrontier(){
  const ctx = vm.createContext({ window: {}, console, Math, Date, Number, Array, Map, Set, Object, String });
  const files = [
    'public/app/config/timeframes.js',
    'public/app/core/indicators.js',
    'public/app/core/engine.js',
    'public/app/core/intecAnalytics.js',
    'public/app/core/intecFrontier.js',
  ];
  for(const f of files){
    vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
  }
  return {
    IA: ctx.window.StockScannerCore.IntecAnalytics,
    IF: ctx.window.StockScannerCore.IntecFrontier,
  };
}

test('unconstrained and long-only solvers match closed-form 2-asset GMV and Tangency exactly', () => {
  const { IF } = loadIntecFrontier();
  // μ = [8%, 16%], σ = [10%, 20%], ρ = 0, Rf = 2%.
  const mu = [0.08, 0.16];
  const covAnn = [[0.01, 0], [0, 0.04]];
  const rf = 0.02;

  const unc = IF.solveUnconstrainedFrontier(mu, covAnn, rf, 30);
  const lo = IF.solveLongOnlyFrontier(mu, covAnn, rf, 30);

  // GMV exacto: w = [0.8, 0.2], vol = sqrt(0.008)
  assert.ok(Math.abs(unc.gmv.weights[0] - 0.8) < 1e-9);
  assert.ok(Math.abs(unc.gmv.weights[1] - 0.2) < 1e-9);
  assert.ok(Math.abs(unc.gmv.vol - Math.sqrt(0.008)) < 1e-9);

  assert.ok(Math.abs(lo.gmv.weights[0] - 0.8) < 1e-6);
  assert.ok(Math.abs(lo.gmv.weights[1] - 0.2) < 1e-6);

  // Tangente exacto: z = [6, 3.5] => w = [6/9.5, 3.5/9.5]
  const expW0 = 6 / 9.5;
  const expW1 = 3.5 / 9.5;
  assert.equal(unc.tangencyValid, true);
  assert.ok(Math.abs(unc.tangency.weights[0] - expW0) < 1e-9);
  assert.ok(Math.abs(unc.tangency.weights[1] - expW1) < 1e-9);

  assert.equal(lo.tangencyValid, true);
  assert.ok(Math.abs(lo.tangency.weights[0] - expW0) < 1e-4, `got ${lo.tangency.weights[0]}, expected ${expW0}`);
  assert.ok(Math.abs(lo.tangency.weights[1] - expW1) < 1e-4);
  assert.ok(Math.abs(lo.tangency.sharpe - unc.tangency.sharpe) < 1e-5);
});

test('short-selling dominance (Tema 3.4): unconstrained frontier dominates long-only and feasible cloud', () => {
  const { IF } = loadIntecFrontier();
  // Activo 2 tiene alta correlación con Activo 1 (0.85) pero retorno mucho menor => el óptimo sin cortos vende en corto el Activo 2.
  const mu = [0.15, 0.04, 0.09];
  const s = [0.22, 0.20, 0.12];
  const rho = [
    [1.00, 0.85, 0.15],
    [0.85, 1.00, 0.20],
    [0.15, 0.20, 1.00],
  ];
  const covAnn = rho.map((row, i) => row.map((r, j) => r * s[i] * s[j]));
  const rf = 0.03;

  const unc = IF.solveUnconstrainedFrontier(mu, covAnn, rf, 40);
  const lo = IF.solveLongOnlyFrontier(mu, covAnn, rf, 40);
  const cloud = IF.sampleFeasibleCloud(mu, covAnn, rf, 800, 42);

  assert.equal(unc.ok, true);
  assert.equal(unc.tangencyValid, true);
  // El óptimo sin restricciones debe vender en corto el activo 2 (peso negativo).
  assert.ok(unc.tangency.weights[1] < -0.05, `expected short on asset 2, got ${unc.tangency.weights[1]}`);
  // Restricción long-only estricta: w_i >= 0, suma = 1.
  assert.ok(lo.tangency.weights.every(w => w >= -1e-9));
  assert.ok(Math.abs(lo.tangency.weights.reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.ok(lo.gmv.weights.every(w => w >= -1e-9));

  // Dominancia teórica: permitir cortos logra menor volatilidad GMV y mayor Sharpe máximo.
  assert.ok(unc.gmv.vol <= lo.gmv.vol + 1e-9);
  assert.ok(unc.tangency.sharpe > lo.tangency.sharpe + 1e-3);

  // Toda cartera aleatoria long-only debe tener Sharpe <= tangente long-only y vol >= GMV long-only.
  for(const pt of cloud){
    assert.ok(pt.vol >= lo.gmv.vol - 1e-5, `cloud vol ${pt.vol} below GMV ${lo.gmv.vol}`);
    assert.ok(pt.sharpe <= lo.tangency.sharpe + 1e-4, `cloud sharpe ${pt.sharpe} above tangency ${lo.tangency.sharpe}`);
  }
});

test('Separation Theorem (Temas 3.5-3.8): constant Sharpe along CAL, invariant risky ratios, and optimal utility at y*', () => {
  const { IF } = loadIntecFrontier();
  const mu = [0.12, 0.08, 0.06];
  const covAnn = [
    [0.040, 0.008, 0.002],
    [0.008, 0.022, 0.004],
    [0.002, 0.004, 0.012],
  ];
  const rf = 0.03;
  const lo = IF.solveLongOnlyFrontier(mu, covAnn, rf, 36);
  const T = lo.tangency;

  // Sharpe idéntico y proporciones relativas constantes para cualquier y > 0.
  const sep30 = IF.computeSeparationPortfolio(T, rf, { riskyFraction: 0.3, riskAversion: 4 });
  const sep130 = IF.computeSeparationPortfolio(T, rf, { riskyFraction: 1.3, riskAversion: 4 });
  assert.ok(Math.abs(sep30.sharpe - T.sharpe) < 1e-9);
  assert.ok(Math.abs(sep130.sharpe - T.sharpe) < 1e-9);
  assert.equal(sep30.isLending, true);
  assert.equal(sep130.isLeveraged, true);
  assert.ok(Math.abs(sep130.rfWeight - (-0.3)) < 1e-12);
  // Proporción interna w_0 / w_1 invariante
  if(T.weights[1] > 1e-6){
    const ratioT = T.weights[0] / T.weights[1];
    assert.ok(Math.abs(sep30.assetWeights[0] / sep30.assetWeights[1] - ratioT) < 1e-9);
    assert.ok(Math.abs(sep130.assetWeights[0] / sep130.assetWeights[1] - ratioT) < 1e-9);
  }

  // Para aversión al riesgo A = 5, y* maximiza estrictamente la utilidad cuadrática U = E(R) - 0.5*A*σ^2.
  const A = 5;
  const opt = IF.computeSeparationPortfolio(T, rf, { riskAversion: A });
  const less = IF.computeSeparationPortfolio(T, rf, { riskyFraction: Math.max(0, opt.y - 0.15), riskAversion: A });
  const more = IF.computeSeparationPortfolio(T, rf, { riskyFraction: Math.min(1.5, opt.y + 0.15), riskAversion: A });
  assert.ok(opt.utility >= less.utility - 1e-12);
  assert.ok(opt.utility >= more.utility - 1e-12);

  // Caso borde: Rf >= retorno GMV => tangencia analítica no válida en rama superior, sin NaN.
  const highRf = IF.solveUnconstrainedFrontier(mu, covAnn, 0.25, 20);
  assert.equal(highRf.ok, true);
  assert.equal(highRf.tangencyValid, false);
});

test('exportTema3Csv outputs valid UTF-8 BOM CSV with frontier tables', () => {
  const { IA, IF } = loadIntecFrontier();
  const week = 7 * 86400;
  const start = 1704067200;
  const mk = (tk, fn) => {
    const times = [start], closes = [100];
    for(let i = 0; i < 45; i++){
      times.push(start + (i + 1) * week);
      closes.push(closes[closes.length - 1] * (1 + fn(i)));
    }
    return { ticker: tk, name: tk, ok: true, times, closes, lastPrice: closes[closes.length - 1], prevPrice: closes[closes.length - 2] };
  };
  const ds = IA.alignAssetSeries([
    mk('SPY', i => 0.002 + Math.sin(i) * 0.015),
    mk('TLT', i => 0.001 - Math.sin(i) * 0.010 + Math.cos(i * 0.7) * 0.008),
    mk('GLD', i => 0.0018 + Math.cos(i * 1.1) * 0.012),
  ], '1wk');
  const fr = IF.computeEfficientFrontier(ds, [0.4, 0.3, 0.3], { riskFreePct: 3 });
  const sep = IF.computeSeparationPortfolio(fr.longOnly.tangency, fr.rf, { riskyFraction: 0.75 });
  const csv = IF.exportTema3Csv(fr, sep, 'longOnly');
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('COMPARATIVA DE PORTAFOLIOS'));
  assert.ok(csv.includes('FRONTERA EFICIENTE LONG-ONLY'));
  assert.ok(csv.includes('FRONTERA EFICIENTE SIN RESTRICCIONES'));
});
