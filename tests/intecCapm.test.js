const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');

function loadIntecCapm(){
  const ctx = vm.createContext({ window: {}, console, Math, Date, Number, Array, Map, Set, Object, String });
  const files = [
    'public/app/config/timeframes.js',
    'public/app/core/indicators.js',
    'public/app/core/engine.js',
    'public/app/core/intecAnalytics.js',
    'public/app/core/intecCapm.js',
  ];
  for(const f of files){
    vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
  }
  return {
    IA: ctx.window.StockScannerCore.IntecAnalytics,
    IC: ctx.window.StockScannerCore.IntecCapm,
  };
}

function makeSeries(ticker, startEpoch, stepSec, returns){
  const times = [startEpoch], closes = [100];
  for(let i = 0; i < returns.length; i++){
    times.push(startEpoch + (i + 1) * stepSec);
    closes.push(closes[closes.length - 1] * (1 + returns[i]));
  }
  return { ticker, name: ticker, ok: true, times, closes, lastPrice: closes[closes.length - 1], prevPrice: closes[closes.length - 2] };
}

test('CAPM OLS regression recovers exact Beta, Alpha, R², variance split and portfolio beta linearity', () => {
  const { IA, IC } = loadIntecCapm();
  const week = 7 * 86400;
  const start = 1704067200;
  const rfAnnual = 0.04;
  const rfPer = rfAnnual / 52;
  const T = 60;

  // Retornos del mercado (oscilación determinística con media positiva)
  const mktRets = Array.from({ length: T }, (_, i) => 0.002 + Math.sin(i * 0.9) * 0.02);
  // Activo A: relación lineal exacta con β = 1.5 y α = +0.001 por semana (+5.2 % anual), sin ruido idiosincrático.
  const alphaA = 0.001;
  const retsA = mktRets.map(rm => rfPer + alphaA + 1.5 * (rm - rfPer));
  // Activo B: β ≈ 0.5 + componente idiosincrático (coseno) y alfa negativo.
  const retsB = mktRets.map((rm, i) => rfPer - 0.0012 + 0.5 * (rm - rfPer) + Math.cos(i * 2.1) * 0.015);

  const sMkt = makeSeries('SPY', start, week, mktRets);
  const sA = makeSeries('AAA', start, week, retsA);
  const sB = makeSeries('BBB', start, week, retsB);

  const ds = IA.alignAssetSeries([sA, sB], '1wk');
  const bench = IC.alignBenchmarkToDataset(sMkt, ds);
  assert.equal(bench.ok, true);
  assert.equal(bench.fullMatch, true);

  const capm = IC.computeCapmAnalysis(ds, bench, [0.6, 0.4], { riskFreePct: 4 });
  assert.equal(capm.ok, true);

  // Activo A: β = 1.5 exacto, α_anual = 5.2 %, R² = 1, infravalorado.
  const aRes = capm.assets[0];
  assert.ok(Math.abs(aRes.beta - 1.5) < 1e-8, `expected beta 1.5, got ${aRes.beta}`);
  assert.ok(Math.abs(aRes.alphaAnn - alphaA * 52) < 1e-8);
  assert.ok(Math.abs(aRes.smlAlpha - aRes.alphaAnn) < 1e-8);
  assert.ok(Math.abs(aRes.rSquared - 1) < 1e-8);
  assert.ok(Math.abs(aRes.systematicShare - 1) < 1e-8);
  assert.ok(aRes.idiosyncraticShare < 1e-8);
  assert.equal(aRes.status, 'undervalued');
  // Beta de Blume: (2/3)*1.5 + 1/3 = 4/3
  assert.ok(Math.abs(aRes.blumeBeta - (4 / 3)) < 1e-8);

  // Activo B: descomposición exacta de varianza total = sistemática + idiosincrática.
  const bRes = capm.assets[1];
  assert.ok(bRes.rSquared > 0.05 && bRes.rSquared < 0.95);
  assert.ok(Math.abs((bRes.systematicVarAnn + bRes.idiosyncraticVarAnn) - bRes.totalVarAnn) < 1e-12);
  assert.ok(Math.abs((bRes.systematicShare + bRes.idiosyncraticShare) - 1) < 1e-12);

  // Linealidad de Beta del portafolio: β_p = w_A β_A + w_B β_B exactamente.
  assert.ok(Math.abs(capm.portfolio.beta - capm.portfolio.weightedBetaSum) < 1e-10);

  // Sobrescritura manual de E(Rm) = 12 % mantiene β y R² pero actualiza ERP y E(R) CAPM.
  const custom = IC.computeCapmAnalysis(ds, bench, [0.6, 0.4], {
    riskFreePct: 4,
    useCustomMarketReturn: true,
    customMarketReturnPct: 12,
  });
  assert.ok(Math.abs(custom.erp - 0.08) < 1e-12);
  assert.ok(Math.abs(custom.assets[0].beta - 1.5) < 1e-8);
  assert.ok(Math.abs(custom.assets[0].capmExpectedAnn - (0.04 + 1.5 * 0.08)) < 1e-8);
});

test('computeCostOfCapital computes exact Ke (CAPM + CRP) and WACC and exports valid CSV', () => {
  const { IC } = loadIntecCapm();
  const coc = IC.computeCostOfCapital({
    riskFreePct: 4,
    beta: 1.2,
    marketReturnPct: 10,
    countryRiskPct: 2,
    debtCostPct: 8,
    taxRatePct: 27,
    debtWeightPct: 40,
  });
  // Ke = 4% + 1.2*(10% - 4%) + 2% = 13.2%
  assert.ok(Math.abs(coc.ke - 0.132) < 1e-12);
  // Kd*(1-T) = 8% * 0.73 = 5.84%
  assert.ok(Math.abs(coc.afterTaxKd - 0.0584) < 1e-12);
  // WACC = 0.6*13.2% + 0.4*5.84% = 10.256%
  assert.ok(Math.abs(coc.wacc - 0.10256) < 1e-12);

  const csv = IC.exportTema4Csv({
    ok: true,
    rf: 0.04,
    obsCount: 52,
    erp: 0.06,
    benchmark: { ticker: 'SPY', expectedReturnAnn: 0.10 },
    assets: [{ ticker: 'AAPL', weight: 1, beta: 1.2, blumeBeta: 1.1333, tBeta: 8, systematicShare: 0.6, idiosyncraticShare: 0.4, obsReturnAnn: 0.14, capmExpectedAnn: 0.112, smlAlpha: 0.028, status: 'undervalued' }],
    portfolio: { ticker: 'PORTAFOLIO', weight: 1, beta: 1.2, blumeBeta: 1.1333, tBeta: 8, systematicShare: 0.6, idiosyncraticShare: 0.4, obsReturnAnn: 0.14, capmExpectedAnn: 0.112, smlAlpha: 0.028, status: 'undervalued' },
  }, coc);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('TABLA CAPM / SML'));
  assert.ok(csv.includes('COSTO DEL CAPITAL'));
});
