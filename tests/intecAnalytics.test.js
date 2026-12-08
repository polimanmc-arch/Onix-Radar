const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');

function loadIntecCore(){
  const ctx = vm.createContext({ window: {}, console, Math, Date, Number, Array, Map, Set, Object, String });
  const files = [
    'public/app/config/timeframes.js',
    'public/app/core/indicators.js',
    'public/app/core/engine.js',
    'public/app/core/intecAnalytics.js',
  ];
  for(const f of files){
    vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
  }
  return ctx.window.StockScannerCore.IntecAnalytics;
}

function makeSeries(ticker, startEpoch, stepSec, returns){
  const times = [startEpoch];
  const closes = [100];
  for(let i = 0; i < returns.length; i++){
    times.push(startEpoch + (i + 1) * stepSec);
    closes.push(closes[closes.length - 1] * (1 + returns[i]));
  }
  return { ticker, name: ticker, ok: true, times, closes, lastPrice: closes[closes.length - 1], prevPrice: closes[closes.length - 2] };
}

test('normInv matches standard normal quantiles accurately', () => {
  const IA = loadIntecCore();
  assert.ok(Math.abs(IA.normInv(0.90) - 1.2815515655) < 1e-6);
  assert.ok(Math.abs(IA.normInv(0.95) - 1.6448536269) < 1e-6);
  assert.ok(Math.abs(IA.normInv(0.99) - 2.3263478740) < 1e-6);
});

test('alignAssetSeries intersects common dates and computes exact correlation, covariance and diversification', () => {
  const IA = loadIntecCore();
  const week = 7 * 86400;
  const start = 1704067200; // 2024-01-01 UTC
  // 40 semanas de retornos sintéticos: A y B perfectamente opuestos en desviación (ρ = -1), C ortogonal.
  const retsA = Array.from({ length: 40 }, (_, i) => (i % 2 === 0 ? 0.02 : -0.01));
  const retsB = Array.from({ length: 40 }, (_, i) => (i % 2 === 0 ? -0.01 : 0.02));
  const retsC = Array.from({ length: 40 }, (_, i) => (Math.floor(i / 2) % 2 === 0 ? 0.015 : -0.005));

  const sA = makeSeries('AAA', start, week, retsA);
  // sB tiene 5 semanas extra al inicio que deben quedar fuera de la intersección común.
  const sBExtra = makeSeries('BBB', start - 5 * week, week, [0.01, -0.01, 0.01, -0.01, 0.01, ...retsB]);
  const sC = makeSeries('CCC', start, week, retsC);

  const ds = IA.alignAssetSeries([sA, sBExtra, sC], '1wk');
  assert.equal(ds.ok, true);
  assert.equal(ds.obsCount, 40, 'aligns strictly to the 40 common return periods');
  assert.equal(ds.ppy, 52);

  // Correlación AAA vs BBB debe ser exactamente -1.0; AAA vs CCC debe ser 0.0.
  assert.ok(Math.abs(ds.corr[0][0] - 1) < 1e-12);
  assert.ok(Math.abs(ds.corr[0][1] - (-1)) < 1e-9, `expected -1, got ${ds.corr[0][1]}`);
  assert.ok(Math.abs(ds.corr[0][2]) < 1e-9, `expected 0, got ${ds.corr[0][2]}`);

  // Covarianza anualizada = ppy * covarianza periódica.
  assert.ok(Math.abs(ds.covAnn[0][0] - ds.covPeriod[0][0] * 52) < 1e-12);

  // Con 50 % AAA y 50 % BBB (ρ = -1 y misma volatilidad), el riesgo del portafolio se anula completamente.
  const hedge = IA.computePortfolioRisk(ds, [0.5, 0.5, 0], { capital: 100000, riskFreePct: 3, confidence: 0.95 });
  assert.ok(hedge.stats.volAnn < 1e-8, `expected ~0 vol for perfect hedge, got ${hedge.stats.volAnn}`);

  // Con 50 % AAA y 50 % CCC (ρ = 0), la varianza debe ser 0.25*varA + 0.25*varC y PCR suma 1.
  const uncorr = IA.computePortfolioRisk(ds, [0.5, 0, 0.5], { capital: 100000, riskFreePct: 3, confidence: 0.95 });
  const expectedVol = Math.sqrt(0.25 * ds.assets[0].stats.varAnn + 0.25 * ds.assets[2].stats.varAnn);
  assert.ok(Math.abs(uncorr.stats.volAnn - expectedVol) < 1e-10);
  assert.ok(uncorr.stats.diversificationRatio > 1.25);

  // Propiedad de Euler: sum(CCR_i) = volAnn y sum(PCR_i) = 1.
  const sumCcr = uncorr.riskContributions.reduce((a, r) => a + r.ccr, 0);
  const sumPcr = uncorr.riskContributions.reduce((a, r) => a + r.pcr, 0);
  assert.ok(Math.abs(sumCcr - uncorr.stats.volAnn) < 1e-10);
  assert.ok(Math.abs(sumPcr - 1) < 1e-10);
});

test('VaR and CVaR obey monotonicity, horizon scaling, CVaR >= VaR and Monte Carlo reproducibility', () => {
  const IA = loadIntecCore();
  const day = 86400;
  const start = 1704067200;
  // 120 retornos diarios determinísticos con colas moderadas.
  const r1 = Array.from({ length: 120 }, (_, i) => Math.sin(i * 1.7) * 0.014 + (i % 19 === 0 ? -0.032 : 0.0005));
  const r2 = Array.from({ length: 120 }, (_, i) => Math.cos(i * 1.3) * 0.009 + (i % 23 === 0 ? -0.021 : 0.0003));
  const ds = IA.alignAssetSeries([makeSeries('SPY', start, day, r1), makeSeries('TLT', start, day, r2)], '1d');

  const res90 = IA.computePortfolioRisk(ds, [0.6, 0.4], { capital: 100000, confidence: 0.90, horizonPeriods: 1, mcSims: 6000, mcSeed: 77 });
  const res95 = IA.computePortfolioRisk(ds, [0.6, 0.4], { capital: 100000, confidence: 0.95, horizonPeriods: 1, mcSims: 6000, mcSeed: 77 });
  const res99 = IA.computePortfolioRisk(ds, [0.6, 0.4], { capital: 100000, confidence: 0.99, horizonPeriods: 1, mcSims: 6000, mcSeed: 77 });
  const res95Repeat = IA.computePortfolioRisk(ds, [0.6, 0.4], { capital: 100000, confidence: 0.95, horizonPeriods: 1, mcSims: 6000, mcSeed: 77 });
  const res95h5 = IA.computePortfolioRisk(ds, [0.6, 0.4], { capital: 100000, confidence: 0.95, horizonPeriods: 5, mcSims: 6000, mcSeed: 77 });

  // Monotonicidad por confianza: 90 % < 95 % < 99 %.
  assert.ok(res90.varAnalysis.parametric.varPct < res95.varAnalysis.parametric.varPct);
  assert.ok(res95.varAnalysis.parametric.varPct < res99.varAnalysis.parametric.varPct);

  // CVaR >= VaR en los 3 métodos.
  for(const method of ['parametric', 'historical', 'monteCarlo']){
    const m = res95.varAnalysis[method];
    assert.ok(m.cvarPct >= m.varPct - 1e-12, `${method}: CVaR (${m.cvarPct}) must be >= VaR (${m.varPct})`);
    assert.ok(Math.abs(m.varAmt - m.varPct * 100000) < 1e-6);
  }

  // Reproducibilidad exacta con misma semilla.
  assert.equal(res95.varAnalysis.monteCarlo.varPct, res95Repeat.varAnalysis.monteCarlo.varPct);
  assert.equal(res95.varAnalysis.monteCarlo.cvarPct, res95Repeat.varAnalysis.monteCarlo.cvarPct);

  // Escalamiento del horizonte paramétrico: σ_h = σ_1 * sqrt(5).
  assert.ok(Math.abs(res95h5.varAnalysis.parametric.horizonVol - res95.varAnalysis.parametric.horizonVol * Math.sqrt(5)) < 1e-12);

  // Monte Carlo con 6.000 muestras converge cerca del paramétrico normal.
  const diffMcParam = Math.abs(res95.varAnalysis.monteCarlo.varPct - res95.varAnalysis.parametric.varPct);
  assert.ok(diffMcParam < 0.002, `MC VaR should track parametric VaR closely (diff=${diffMcParam})`);

  // Exportación CSV válida con BOM y secciones clave.
  const csv = IA.exportTemas12Csv(ds, res95);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('MATRIZ DE CORRELACIONES'));
  assert.ok(csv.includes('MATRIZ DE COVARIANZAS ANUALIZADAS'));
  assert.ok(csv.includes('VALOR EN RIESGO'));
});

test('buildOfflineDemoBundle creates a deterministic 3-year 5-asset classroom dataset', () => {
  const IA = loadIntecCore();
  const a = IA.buildOfflineDemoBundle(2026);
  const b = IA.buildOfflineDemoBundle(2026);
  assert.equal(a.ok, true);
  assert.equal(a.dataset.assets.length, 5);
  assert.equal(a.dataset.obsCount, 156);
  assert.equal(a.dataset.assets[0].lastPrice, b.dataset.assets[0].lastPrice, 'deterministic across runs');
  // TLT y SPY deben mostrar baja o negativa correlación para ilustrar diversificación en clase.
  const spyIdx = a.dataset.assets.findIndex(x => x.ticker === 'SPY');
  const tltIdx = a.dataset.assets.findIndex(x => x.ticker === 'TLT');
  assert.ok(a.dataset.corr[spyIdx][tltIdx] < 0.25, `expected low SPY/TLT correlation, got ${a.dataset.corr[spyIdx][tltIdx]}`);
});
