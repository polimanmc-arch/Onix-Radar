const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');

function loadIntecEvaluation(){
  const ctx = vm.createContext({ window: {}, console, Math, Date, Number, Array, Map, Set, Object, String, JSON });
  const files = [
    'public/app/config/timeframes.js',
    'public/app/core/indicators.js',
    'public/app/core/engine.js',
    'public/app/core/intecAnalytics.js',
    'public/app/core/intecFrontier.js',
    'public/app/core/intecCapm.js',
    'public/app/core/intecEvaluation.js',
  ];
  for(const f of files){
    vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
  }
  return {
    IA: ctx.window.StockScannerCore.IntecAnalytics,
    IC: ctx.window.StockScannerCore.IntecCapm,
    IE: ctx.window.StockScannerCore.IntecEvaluation,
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

test('TWRR vs MWRR (Tema 5.1) matches exact textbook 2-year cash flow example and timing sensitivity', () => {
  const { IE } = loadIntecEvaluation();
  // Caso de libro de texto: Año 1 = +50 %, Año 2 = -20 %, capital inicial $100 (ppy = 1).
  const rets = [0.5, -0.2];
  const times = [1735689600, 1767225600];
  const start = 1704067200;

  // Sin flujos externos: TWRR anual = MWRR anual = sqrt(1.2) - 1 ≈ 9.5445 %.
  const noFlows = IE.computeTwrrVsMwrr(rets, times, start, 100, [], 1);
  const expTwrr = Math.sqrt(1.2) - 1;
  assert.ok(Math.abs(noFlows.twrrAnnual - expTwrr) < 1e-9);
  assert.ok(Math.abs(noFlows.mwrrAnnual - expTwrr) < 1e-7);
  assert.ok(Math.abs(noFlows.timingGapAnnual) < 1e-7);

  // Con aporte de $100 al final del Año 1 (justo antes del -20 %):
  // Saldo final = (150 + 100) * 0.8 = $200 sobre $200 aportados => MWRR = 0.00 % exacto, TWRR sigue siendo +9.5445 %!
  const badTiming = IE.computeTwrrVsMwrr(rets, times, start, 100, [{ step: 1, amount: 100, label: 'Aporte' }], 1);
  assert.ok(Math.abs(badTiming.twrrAnnual - expTwrr) < 1e-9, 'TWRR must be invariant to external inflows');
  assert.ok(Math.abs(badTiming.finalValue - 200) < 1e-9);
  assert.ok(Math.abs(badTiming.mwrrAnnual - 0) < 1e-7, `expected 0% MWRR, got ${badTiming.mwrrAnnual}`);
  assert.ok(badTiming.timingGapAnnual < -0.05);

  // Retiro de $100 al final del Año 1 (antes de la caída): el inversor protege sus ganancias => MWRR > TWRR.
  const goodTiming = IE.computeTwrrVsMwrr(rets, times, start, 100, [{ step: 1, amount: -100, label: 'Retiro' }], 1);
  assert.ok(Math.abs(goodTiming.twrrAnnual - expTwrr) < 1e-9);
  assert.ok(goodTiming.mwrrAnnual > goodTiming.twrrAnnual + 0.05);
});

test('Tema 5.2 computes exact Jensen, Treynor, Sharpe, Modigliani M², Tracking Error and Information Ratio', () => {
  const { IE } = loadIntecEvaluation();
  const ppy = 52;
  const rf = 0.04;
  const mkt = Array.from({ length: 60 }, (_, i) => 0.002 + Math.sin(i * 0.8) * 0.02);

  // Benchmark contra sí mismo: β = 1, α = 0, M² = E(Rm), TE = 0, IR = 0.
  const selfEval = IE.evaluatePortfolioMetrics(mkt, mkt, ppy, rf, 'SPY');
  assert.ok(Math.abs(selfEval.beta - 1) < 1e-10);
  assert.ok(Math.abs(selfEval.jensenAlpha) < 1e-10);
  assert.ok(Math.abs(selfEval.modiglianiM2 - selfEval.marketReturnArith) < 1e-10);
  assert.ok(Math.abs(selfEval.modiglianiAlpha) < 1e-10);
  assert.ok(selfEval.trackingError < 1e-12);

  // Portafolio que replica al mercado + alfa constante de +0.001 semanal (+5.2 % anual) + pequeño ruido activo:
  const activeNoise = Array.from({ length: 60 }, (_, i) => 0.001 + Math.cos(i * 1.9) * 0.004);
  const port = mkt.map((r, i) => r + activeNoise[i]);
  const ev = IE.evaluatePortfolioMetrics(port, mkt, ppy, rf, 'Activa');

  // Verificar identidad exacta de Modigliani: M² = Rf + Sharpe_p * σ_m.
  const expM2 = rf + ev.sharpe * ev.marketVolAnn;
  assert.ok(Math.abs(ev.modiglianiM2 - expM2) < 1e-12);
  // Verificar Treynor = (Rp - Rf) / β.
  assert.ok(Math.abs(ev.treynor - (ev.annReturnArith - rf) / ev.beta) < 1e-12);
  // Verificar Jensen = Rp - [Rf + β(Rm - Rf)].
  const expJensen = ev.annReturnArith - (rf + ev.beta * (ev.marketReturnArith - rf));
  assert.ok(Math.abs(ev.jensenAlpha - expJensen) < 1e-12);
  // Verificar Information Ratio = activeReturnAnn / trackingError.
  assert.ok(ev.trackingError > 0.01);
  assert.ok(Math.abs(ev.informationRatio - ev.activeReturnAnn / ev.trackingError) < 1e-12);
  assert.ok(ev.jensenAlpha > 0.03);
  assert.ok(ev.informationRatio > 1);
});

test('monitoring simulation tracks Buy & Hold drift, Case Study JSON round-trip and Tema V CSV', () => {
  const { IA, IC, IE } = loadIntecEvaluation();
  const week = 7 * 86400;
  const start = 1704067200;
  const sWin = makeSeries('WIN', start, week, Array.from({ length: 40 }, () => 0.015));
  const sLag = makeSeries('LAG', start, week, Array.from({ length: 40 }, () => -0.003));
  const sMkt = makeSeries('SPY', start, week, Array.from({ length: 40 }, (_, i) => 0.004 + Math.sin(i) * 0.01));

  const ds = IA.alignAssetSeries([sWin, sLag], '1wk');
  const bench = IC.alignBenchmarkToDataset(sMkt, ds);
  const suite = IE.computeEvaluationSuite(ds, bench, [0.5, 0.5], { riskFreePct: 4, capital: 100000 });
  assert.equal(suite.ok, true);
  assert.ok(suite.portfolios.length >= 4, 'includes current, equal, GMV, tangency and benchmark');

  const drift = suite.monitoring.buyHold.finalDriftWeights;
  const sumFinal = drift.reduce((a, d) => a + d.finalWeight, 0);
  const sumDrift = drift.reduce((a, d) => a + d.drift, 0);
  assert.ok(Math.abs(sumFinal - 1) < 1e-10);
  assert.ok(Math.abs(sumDrift) < 1e-10);
  assert.ok(drift[0].drift > 0.1, 'winner drifts above initial 50% target');
  assert.ok(drift[1].drift < -0.1, 'laggard drifts below initial 50% target');

  // Round-trip de Caso de Estudio (.json)
  const serialized = IE.serializeCaseStudy({
    name: 'Práctica Grupo 1',
    tickers: ['WIN', 'LAG'],
    weights: [60, 40],
    freq: '1wk',
    range: '3y',
    capital: 50000,
    riskFreePct: 4.5,
    benchmarkTicker: 'SPY',
  });
  const parsed = IE.parseCaseStudyJson(JSON.stringify(serialized));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.caseStudy.name, 'Práctica Grupo 1');
  assert.deepEqual(Array.from(parsed.caseStudy.tickers), ['WIN', 'LAG']);
  assert.equal(IE.parseCaseStudyJson('{"tickers":["SOLO"]}').ok, false);

  const twrr = IE.computeTwrrVsMwrr(suite.currentReturns, suite.returnTimes, suite.startTime, 100000, [], 52);
  const csv = IE.exportTema5Csv(suite, twrr);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('TWRR'));
  assert.ok(csv.includes('Modigliani (M²)'));
  assert.ok(csv.includes('DERIVA DE PESOS'));
});
