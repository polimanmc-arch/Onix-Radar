// intecEvaluation.js — Motor matemático del Tema V de INTEC LIF305 (Evaluación de la Gestión de Carteras).
// Implementa:
//   • Tema 5.1: Rentabilidad del Gestor (TWRR) vs. Rentabilidad del Inversor (MWRR / TIR mediante Newton-Raphson + bisección).
//   • Tema 5.2: Las 5 medidas de evaluación ajustada por riesgo:
//       5.2.1 Índice de Jensen (α)
//       5.2.2 Índice de Treynor
//       5.2.3 Índice de Sharpe
//       5.2.4 Medida de Modigliani (M² y M²-alfa)
//       5.2.5 Tracking Error (TE) y Ratio de Información (IR)
//   • Monitoreo histórico: Buy & Hold (con deriva de pesos) vs. Rebalanceo periódico vs. Benchmark, con curva de Drawdown.
//   • Serialización de Casos de Estudio (JSON) y exportación CSV del Tema V.
(function(){
  // Resuelve la TIR anualizada (MWRR) para una lista de flujos [{ tYears, amount }] donde:
  //   amount < 0 = aporte del inversor (salida de bolsillo hacia la cartera)
  //   amount > 0 = retiro del inversor o valor final liquidado de la cartera
  // Ecuación: sum_k amount_k / (1 + r)^t_k = 0, con r > -1.
  function solveAnnualIrr(cashFlows){
    if(!Array.isArray(cashFlows) || cashFlows.length < 2) return null;
    const hasNeg = cashFlows.some(cf => cf.amount < 0);
    const hasPos = cashFlows.some(cf => cf.amount > 0);
    if(!hasNeg || !hasPos) return null;

    const npv = r => {
      let s = 0;
      for(const cf of cashFlows){
        s += cf.amount / Math.pow(1 + r, cf.tYears);
      }
      return s;
    };
    const dNpv = r => {
      let s = 0;
      for(const cf of cashFlows){
        if(cf.tYears === 0) continue;
        s += -cf.tYears * cf.amount / Math.pow(1 + r, cf.tYears + 1);
      }
      return s;
    };

    // Intento 1: Newton-Raphson desde r = 0.08
    let r = 0.08;
    for(let iter = 0; iter < 60; iter++){
      if(!(r > -0.99 && r < 50)) break;
      const f = npv(r);
      if(Math.abs(f) < 1e-7) return r;
      const df = dNpv(r);
      if(!Number.isFinite(df) || Math.abs(df) < 1e-12) break;
      const next = r - f / df;
      if(!Number.isFinite(next) || next <= -0.995 || next > 50) break;
      if(Math.abs(next - r) < 1e-10) return next;
      r = next;
    }

    // Respaldo robusto: búsqueda de cambio de signo + bisección en (-0.98, 10.0).
    const grid = [-0.95, -0.8, -0.6, -0.4, -0.2, -0.1, 0, 0.05, 0.1, 0.2, 0.4, 0.8, 1.5, 3, 6, 10];
    let lo = null, hi = null;
    let fLo = npv(grid[0]);
    for(let i = 1; i < grid.length; i++){
      const fHi = npv(grid[i]);
      if(Number.isFinite(fLo) && Number.isFinite(fHi) && fLo * fHi <= 0){
        lo = grid[i - 1]; hi = grid[i];
        break;
      }
      fLo = fHi;
    }
    if(lo == null || hi == null) return null;
    fLo = npv(lo);
    for(let iter = 0; iter < 80; iter++){
      const mid = 0.5 * (lo + hi);
      const fMid = npv(mid);
      if(Math.abs(fMid) < 1e-8 || Math.abs(hi - lo) < 1e-10) return mid;
      if(fLo * fMid <= 0){ hi = mid; }
      else { lo = mid; fLo = fMid; }
    }
    return 0.5 * (lo + hi);
  }

  // Tema 5.1: Calcula TWRR (Gestor) vs. MWRR/TIR (Inversor) sobre la serie de retornos del portafolio
  // aplicando aportes (>0) o retiros (<0) en los índices de periodo indicados (1 .. T-1).
  function computeTwrrVsMwrr(portReturns, returnTimes, startTime, initialCapital, cashFlowEvents = [], ppy = 52){
    const T = Array.isArray(portReturns) ? portReturns.length : 0;
    const cap0 = Math.max(1, Number(initialCapital) || 100000);
    if(T < 2) return null;

    // Agrupar flujos por índice de periodo t in [1, T-1] (aplicados al cierre del periodo t, antes del periodo t+1).
    const flowByStep = new Map();
    const cleanEvents = [];
    (cashFlowEvents || []).forEach((ev, idx) => {
      const step = Math.max(1, Math.min(T - 1, Math.round(Number(ev.step) || 1)));
      const amount = Number(ev.amount) || 0; // positivo = aporte a la cartera, negativo = retiro
      if(Math.abs(amount) < 1e-6) return;
      flowByStep.set(step, (flowByStep.get(step) || 0) + amount);
      cleanEvents.push({
        id: ev.id || `cf_${idx}`,
        step,
        amount,
        label: ev.label || (amount > 0 ? 'Aporte' : 'Retiro'),
        time: returnTimes?.[step - 1] || startTime,
      });
    });

    // TWRR: composición pura de los retornos de subperiodo (inmune a aportes/retiros externos).
    let twrrFactor = 1;
    for(let t = 0; t < T; t++) twrrFactor *= Math.max(1e-9, 1 + portReturns[t]);
    const twrrTotal = twrrFactor - 1;
    const totalYears = T / ppy;
    const twrrAnnual = totalYears > 0 ? Math.pow(twrrFactor, 1 / totalYears) - 1 : 0;

    // Simulación del valor de la cuenta del inversor con aportes/retiros y construcción de flujos IRR.
    const accountPath = [{ step: 0, time: startTime || 0, value: cap0, flow: 0 }];
    const irrFlows = [{ tYears: 0, amount: -cap0 }];
    let balance = cap0;
    let netContributed = cap0;
    let totalInflows = cap0;
    let totalOutflows = 0;

    for(let t = 0; t < T; t++){
      balance = Math.max(0, balance * (1 + portReturns[t]));
      const stepNum = t + 1;
      let appliedFlow = 0;
      if(flowByStep.has(stepNum)){
        const rawFlow = flowByStep.get(stepNum);
        // No permitir retirar más del saldo disponible.
        appliedFlow = rawFlow < 0 ? Math.max(-balance * 0.99, rawFlow) : rawFlow;
        balance += appliedFlow;
        netContributed += appliedFlow;
        if(appliedFlow > 0) totalInflows += appliedFlow;
        else totalOutflows += Math.abs(appliedFlow);
        irrFlows.push({ tYears: stepNum / ppy, amount: -appliedFlow });
      }
      accountPath.push({
        step: stepNum,
        time: returnTimes?.[t] || 0,
        value: balance,
        flow: appliedFlow,
      });
    }

    const finalValue = balance;
    irrFlows.push({ tYears: totalYears, amount: finalValue });
    const mwrrAnnualRaw = solveAnnualIrr(irrFlows);
    const mwrrAnnual = Number.isFinite(mwrrAnnualRaw) ? mwrrAnnualRaw : twrrAnnual;
    const mwrrTotal = Math.pow(Math.max(1e-9, 1 + mwrrAnnual), totalYears) - 1;
    const timingGapAnnual = mwrrAnnual - twrrAnnual;
    const dollarGain = finalValue - netContributed;

    return {
      ok: true,
      initialCapital: cap0,
      finalValue,
      netContributed,
      totalInflows,
      totalOutflows,
      dollarGain,
      totalYears,
      twrrTotal,
      twrrAnnual,
      mwrrTotal,
      mwrrAnnual,
      timingGapAnnual,
      events: cleanEvents,
      accountPath,
    };
  }

  // Tema 5.2: Evalúa un vector de retornos periódicos del portafolio frente al mercado con las 5 medidas del sílabo:
  //   5.2.1 Índice de Jensen (α)
  //   5.2.2 Índice de Treynor
  //   5.2.3 Índice de Sharpe
  //   5.2.4 Medida de Modigliani (M² y M²-alfa)
  //   5.2.5 Tracking Error (TE) y Ratio de Información (IR)
  function evaluatePortfolioMetrics(portReturns, marketReturns, ppy, rfAnnual, label = 'Portafolio', weights = null){
    const T = Math.min(portReturns?.length || 0, marketReturns?.length || 0);
    if(T < 5) return null;

    const rfPer = rfAnnual / ppy;
    let sumP = 0, sumM = 0, growthP = 1, growthM = 1;
    const active = new Array(T);
    for(let t = 0; t < T; t++){
      const rp = portReturns[t], rm = marketReturns[t];
      sumP += rp; sumM += rm;
      growthP *= Math.max(1e-9, 1 + rp);
      growthM *= Math.max(1e-9, 1 + rm);
      active[t] = rp - rm;
    }
    const meanP = sumP / T;
    const meanM = sumM / T;
    const meanActive = active.reduce((a, b) => a + b, 0) / T;

    let varP = 0, varM = 0, covPM = 0, varActive = 0, downSq = 0;
    for(let t = 0; t < T; t++){
      const dp = portReturns[t] - meanP;
      const dm = marketReturns[t] - meanM;
      const da = active[t] - meanActive;
      varP += dp * dp;
      varM += dm * dm;
      covPM += dp * dm;
      varActive += da * da;
      const excessDown = Math.min(0, portReturns[t] - rfPer);
      downSq += excessDown * excessDown;
    }
    const denom = Math.max(1, T - 1);
    varP /= denom;
    varM /= denom;
    covPM /= denom;
    varActive /= denom;

    const annReturnArith = meanP * ppy;
    const annReturnGeom = Math.pow(growthP, ppy / T) - 1;
    const marketReturnArith = meanM * ppy;
    const marketReturnGeom = Math.pow(growthM, ppy / T) - 1;

    const volAnn = Math.sqrt(Math.max(0, varP * ppy));
    const marketVolAnn = Math.sqrt(Math.max(0, varM * ppy));
    const beta = varM > 1e-15 ? covPM / varM : 0;
    const corr = (varP > 1e-15 && varM > 1e-15) ? Math.max(-1, Math.min(1, covPM / Math.sqrt(varP * varM))) : 0;
    const rSquared = corr * corr;

    // 5.2.1 Índice de Jensen (α anualizada)
    const jensenAlpha = annReturnArith - (rfAnnual + beta * (marketReturnArith - rfAnnual));
    // 5.2.2 Índice de Treynor (sólo significativo si |beta| > 0.05)
    const treynor = Math.abs(beta) > 0.05 ? (annReturnArith - rfAnnual) / beta : null;
    const marketTreynor = marketReturnArith - rfAnnual;
    // 5.2.3 Índice de Sharpe
    const sharpe = volAnn > 1e-12 ? (annReturnArith - rfAnnual) / volAnn : 0;
    const marketSharpe = marketVolAnn > 1e-12 ? (marketReturnArith - rfAnnual) / marketVolAnn : 0;
    // 5.2.4 Medida de Modigliani (M² = Rf + Sharpe_p * σ_m; M²_alpha = M² - E(Rm))
    const modiglianiM2 = rfAnnual + sharpe * marketVolAnn;
    const modiglianiAlpha = modiglianiM2 - marketReturnArith;
    const modiglianiLeverage = volAnn > 1e-12 ? marketVolAnn / volAnn : 0;
    // 5.2.5 Tracking Error y Ratio de Información
    const activeReturnAnn = meanActive * ppy;
    const trackingError = Math.sqrt(Math.max(0, varActive * ppy));
    const informationRatio = trackingError > 1e-9 ? activeReturnAnn / trackingError : 0;

    // Métricas complementarias de monitoreo: Sortino y Máximo Drawdown
    const downDevAnn = Math.sqrt((downSq / T) * ppy);
    const sortino = downDevAnn > 1e-12 ? (annReturnArith - rfAnnual) / downDevAnn : 0;
    let eq = 1, peak = 1, maxDrawdown = 0;
    for(let t = 0; t < T; t++){
      eq *= Math.max(1e-9, 1 + portReturns[t]);
      if(eq > peak) peak = eq;
      const dd = peak > 0 ? (peak - eq) / peak : 0;
      if(dd > maxDrawdown) maxDrawdown = dd;
    }

    return {
      label,
      weights: weights ? [...weights] : null,
      obs: T,
      annReturnArith,
      annReturnGeom,
      totalReturn: growthP - 1,
      volAnn,
      beta,
      rSquared,
      jensenAlpha,
      treynor,
      marketTreynor,
      sharpe,
      marketSharpe,
      modiglianiM2,
      modiglianiAlpha,
      modiglianiLeverage,
      activeReturnAnn,
      trackingError,
      informationRatio,
      sortino,
      maxDrawdown,
      marketReturnArith,
      marketReturnGeom,
      marketVolAnn,
    };
  }

  // Simulación de evolución histórica para monitoreo: Rebalanceo periódico vs. Buy & Hold vs. Benchmark + Drawdowns.
  function simulateMonitoringPaths(dataset, benchmarkAligned, rawWeights, capital = 100000){
    if(!dataset?.ok || !dataset.assets?.length) return null;
    const n = dataset.assets.length;
    const cap0 = Math.max(1, Number(capital) || 100000);
    const weights = window.StockScannerCore?.IntecAnalytics?.normalizeWeights
      ? window.StockScannerCore.IntecAnalytics.normalizeWeights(rawWeights, n)
      : Array(n).fill(1 / n);

    const T = dataset.obsCount;
    const times = dataset.times;

    // 1) Rebalanceo periódico (pesos constantes al inicio de cada periodo)
    const rebalValues = [cap0];
    const rebalReturns = [];
    for(let t = 0; t < T; t++){
      let rp = 0;
      for(let i = 0; i < n; i++) rp += weights[i] * dataset.returnMatrix[i][t];
      rebalReturns.push(rp);
      rebalValues.push(rebalValues[rebalValues.length - 1] * Math.max(1e-6, 1 + rp));
    }

    // 2) Buy & Hold (sin rebalanceo: se compran unidades al inicio y los pesos derivan con los precios)
    const shares = dataset.assets.map((a, i) => (a.prices[0] > 0 ? (weights[i] * cap0) / a.prices[0] : 0));
    const bhValues = [];
    for(let t = 0; t <= T; t++){
      let val = 0;
      for(let i = 0; i < n; i++) val += shares[i] * dataset.assets[i].prices[t];
      bhValues.push(val);
    }
    const bhReturns = [];
    for(let t = 1; t < bhValues.length; t++){
      bhReturns.push(bhValues[t - 1] > 0 ? (bhValues[t] - bhValues[t - 1]) / bhValues[t - 1] : 0);
    }
    const bhFinalVal = bhValues[bhValues.length - 1] || 1;
    const finalDriftWeights = dataset.assets.map((a, i) => ({
      ticker: a.ticker,
      targetWeight: weights[i],
      finalWeight: (shares[i] * a.prices[T]) / bhFinalVal,
      drift: (shares[i] * a.prices[T]) / bhFinalVal - weights[i],
    }));

    // 3) Benchmark alineado (si está disponible y cubre el mismo calendario)
    let benchValues = null;
    if(benchmarkAligned?.ok && benchmarkAligned.fullMatch && benchmarkAligned.prices?.length === T + 1){
      const b0 = benchmarkAligned.prices[0] || 1;
      benchValues = benchmarkAligned.prices.map(p => (p / b0) * cap0);
    }

    const toDrawdown = vals => {
      let peak = vals[0] || 1;
      let maxDd = 0;
      const series = vals.map(v => {
        if(v > peak) peak = v;
        const dd = peak > 0 ? (v - peak) / peak : 0; // negativo o 0
        if(-dd > maxDd) maxDd = -dd;
        return dd;
      });
      return { series, maxDd };
    };

    const rebalDd = toDrawdown(rebalValues);
    const bhDd = toDrawdown(bhValues);
    const benchDd = benchValues ? toDrawdown(benchValues) : null;

    return {
      ok: true,
      capital: cap0,
      times,
      rebalanced: {
        values: rebalValues,
        returns: rebalReturns,
        finalValue: rebalValues[rebalValues.length - 1],
        totalReturn: rebalValues[rebalValues.length - 1] / cap0 - 1,
        drawdown: rebalDd.series,
        maxDrawdown: rebalDd.maxDd,
      },
      buyHold: {
        values: bhValues,
        returns: bhReturns,
        finalValue: bhFinalVal,
        totalReturn: bhFinalVal / cap0 - 1,
        drawdown: bhDd.series,
        maxDrawdown: bhDd.maxDd,
        finalDriftWeights,
      },
      benchmark: benchValues ? {
        ticker: benchmarkAligned.ticker,
        values: benchValues,
        finalValue: benchValues[benchValues.length - 1],
        totalReturn: benchValues[benchValues.length - 1] / cap0 - 1,
        drawdown: benchDd.series,
        maxDrawdown: benchDd.maxDd,
      } : null,
    };
  }

  // Evalúa un paquete completo de Tema V: comparativa de carteras clave + monitoreo Buy & Hold vs. Rebalanceo.
  function computeEvaluationSuite(dataset, benchmarkAligned, rawWeights, options = {}){
    if(!dataset?.ok || !benchmarkAligned?.ok || !dataset.assets?.length) return null;
    const n = dataset.assets.length;
    const ppy = dataset.ppy || 52;
    const rf = (Number(options.riskFreePct) || 0) / 100;
    const capital = Math.max(1, Number(options.capital) || 100000);
    const idxs = benchmarkAligned.returnIndices;
    const mktRets = benchmarkAligned.returns;

    const weights = window.StockScannerCore?.IntecAnalytics?.normalizeWeights
      ? window.StockScannerCore.IntecAnalytics.normalizeWeights(rawWeights, n)
      : Array(n).fill(1 / n);

    const buildPortRets = w => idxs.map(k => {
      let rp = 0;
      for(let i = 0; i < n; i++) rp += w[i] * dataset.returnMatrix[i][k];
      return rp;
    });

    const currRets = buildPortRets(weights);
    const eqW = Array(n).fill(1 / n);
    const eqRets = buildPortRets(eqW);

    const portfolios = [
      { id: 'current', ...evaluatePortfolioMetrics(currRets, mktRets, ppy, rf, 'Mi Cartera Actual', weights) },
      { id: 'equal',   ...evaluatePortfolioMetrics(eqRets, mktRets, ppy, rf, 'Pesos Iguales (1/N)', eqW) },
    ];

    // Agregar automáticamente GMV y Tangente Long-Only del Tema III si el motor de frontera está disponible.
    const fc = window.StockScannerCore?.IntecFrontier;
    if(fc && typeof fc.solveLongOnlyFrontier === 'function'){
      const mu = dataset.assets.map(a => a.stats.annReturnArith);
      const lo = fc.solveLongOnlyFrontier(mu, dataset.covAnn, rf, 36);
      if(lo?.ok){
        portfolios.push({
          id: 'gmv',
          ...evaluatePortfolioMetrics(buildPortRets(lo.gmv.weights), mktRets, ppy, rf, 'Mínima Varianza (GMV)', lo.gmv.weights),
        });
        portfolios.push({
          id: 'tangency',
          ...evaluatePortfolioMetrics(buildPortRets(lo.tangency.weights), mktRets, ppy, rf, 'Tangente (Máx. Sharpe)', lo.tangency.weights),
        });
      }
    }

    // Agregar el propio Benchmark como fila de referencia (β = 1, α = 0, TE = 0, IR = 0).
    portfolios.push({
      id: 'benchmark',
      isBenchmark: true,
      ...evaluatePortfolioMetrics(mktRets, mktRets, ppy, rf, `Benchmark (${benchmarkAligned.ticker})`, null),
    });

    const monitoring = simulateMonitoringPaths(dataset, benchmarkAligned, weights, capital);

    return {
      ok: true,
      rf,
      ppy,
      benchmarkTicker: benchmarkAligned.ticker,
      obsCount: mktRets.length,
      currentMetrics: portfolios[0],
      portfolios,
      currentReturns: currRets,
      returnTimes: idxs.map(k => dataset.returnTimes[k]),
      startTime: dataset.startTime,
      monitoring,
    };
  }

  // Serializa/valida un Caso de Estudio compartible (.json) para prácticas en clase.
  function serializeCaseStudy(state){
    return {
      type: 'intec-lif305-case',
      version: 1,
      exportedAt: new Date().toISOString(),
      name: String(state.name || 'Caso LIF305').trim(),
      tickers: Array.isArray(state.tickers) ? state.tickers : [],
      weights: Array.isArray(state.weights) ? state.weights : [],
      freq: state.freq || '1wk',
      range: state.range || '3y',
      capital: Number(state.capital) || 100000,
      riskFreePct: Number(state.riskFreePct) ?? 4.5,
      benchmarkTicker: state.benchmarkTicker || 'SPY',
      cashFlows: Array.isArray(state.cashFlows) ? state.cashFlows : [],
    };
  }

  function parseCaseStudyJson(text){
    try{
      const json = typeof text === 'string' ? JSON.parse(text) : text;
      if(!json || typeof json !== 'object') return { ok: false, error: 'Archivo JSON inválido.' };
      const tickers = (Array.isArray(json.tickers) ? json.tickers : [])
        .map(t => String(t || '').trim().toUpperCase())
        .filter(t => /^[A-Z0-9.^=\-]{1,14}$/.test(t));
      if(tickers.length < 2) return { ok: false, error: 'El caso debe incluir al menos 2 símbolos válidos.' };
      return {
        ok: true,
        caseStudy: {
          name: String(json.name || 'Caso importado').trim(),
          tickers: [...new Set(tickers)].slice(0, 15),
          weights: Array.isArray(json.weights) ? json.weights.map(Number).filter(Number.isFinite) : [],
          freq: ['1d', '1wk', '1mo'].includes(json.freq) ? json.freq : '1wk',
          range: ['1y', '2y', '3y', '5y'].includes(json.range) ? json.range : '3y',
          capital: Math.max(100, Number(json.capital) || 100000),
          riskFreePct: Math.max(0, Math.min(30, Number(json.riskFreePct) || 4.5)),
          benchmarkTicker: String(json.benchmarkTicker || 'SPY').trim().toUpperCase(),
          cashFlows: Array.isArray(json.cashFlows) ? json.cashFlows : [],
        },
      };
    }catch(e){
      return { ok: false, error: 'No se pudo leer el JSON del caso de estudio.' };
    }
  }

  // Exporta reporte CSV del Tema V (TWRR vs MWRR, las 5 medidas de evaluación y Monitoreo).
  function exportTema5Csv(evalSuite, twrrResult){
    if(!evalSuite?.ok) return '';
    const esc = v => {
      const s = String(v ?? '');
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const pct = v => (Number.isFinite(v) ? (v * 100).toFixed(4) + '%' : '');
    const num = (v, d = 4) => (Number.isFinite(v) ? v.toFixed(d) : '');
    const lines = [];
    const row = arr => lines.push(arr.map(esc).join(','));

    row(['INTEC LIF305 — Reporte Tema V (Evaluación de la Gestión de Carteras y Monitoreo)']);
    row(['Benchmark', evalSuite.benchmarkTicker, 'Observaciones', evalSuite.obsCount, 'Rf anual', pct(evalSuite.rf)]);
    row([]);
    if(twrrResult?.ok){
      row(['TEMA 5.1 — RENTABILIDAD DEL GESTOR (TWRR) VS. INVERSOR (MWRR / TIR)']);
      row(['Capital Inicial', num(twrrResult.initialCapital, 2), 'Aporte Neto Total', num(twrrResult.netContributed, 2), 'Valor Final', num(twrrResult.finalValue, 2), 'Ganancia ($)', num(twrrResult.dollarGain, 2)]);
      row(['TWRR Anual (Gestor)', pct(twrrResult.twrrAnnual), 'MWRR / TIR Anual (Inversor)', pct(twrrResult.mwrrAnnual), 'Brecha de Timing (MWRR - TWRR)', pct(twrrResult.timingGapAnnual)]);
      row([]);
    }
    row(['TEMA 5.2 — MEDIDAS DE EVALUACIÓN AJUSTADA POR RIESGO']);
    row(['Portafolio', 'Ret. Anual Arit.', 'CAGR', 'Volatilidad', 'Beta (β)', 'Índice de Jensen (α)', 'Índice de Treynor', 'Índice de Sharpe', 'Modigliani (M²)', 'M² Alfa', 'Tracking Error', 'Ratio de Información', 'Drawdown Máx.']);
    evalSuite.portfolios.forEach(p => row([
      p.label, pct(p.annReturnArith), pct(p.annReturnGeom), pct(p.volAnn), num(p.beta, 4),
      pct(p.jensenAlpha), p.treynor == null ? 'N/A' : num(p.treynor, 4), num(p.sharpe, 4),
      pct(p.modiglianiM2), pct(p.modiglianiAlpha), pct(p.trackingError), num(p.informationRatio, 4), pct(p.maxDrawdown),
    ]));
    if(evalSuite.monitoring?.ok){
      row([]);
      row(['MONITOREO — REBALANCEO PERIÓDICO VS. BUY & HOLD']);
      row(['Estrategia', 'Valor Final ($)', 'Retorno Total', 'Drawdown Máx.']);
      row(['Rebalanceo periódico', num(evalSuite.monitoring.rebalanced.finalValue, 2), pct(evalSuite.monitoring.rebalanced.totalReturn), pct(evalSuite.monitoring.rebalanced.maxDrawdown)]);
      row(['Buy & Hold (sin rebalanceo)', num(evalSuite.monitoring.buyHold.finalValue, 2), pct(evalSuite.monitoring.buyHold.totalReturn), pct(evalSuite.monitoring.buyHold.maxDrawdown)]);
      if(evalSuite.monitoring.benchmark){
        row([`Benchmark (${evalSuite.monitoring.benchmark.ticker})`, num(evalSuite.monitoring.benchmark.finalValue, 2), pct(evalSuite.monitoring.benchmark.totalReturn), pct(evalSuite.monitoring.benchmark.maxDrawdown)]);
      }
      row([]);
      row(['DERIVA DE PESOS EN BUY & HOLD']);
      row(['Ticker', 'Peso Objetivo', 'Peso Final', 'Deriva']);
      evalSuite.monitoring.buyHold.finalDriftWeights.forEach(d => row([d.ticker, pct(d.targetWeight), pct(d.finalWeight), pct(d.drift)]));
    }
    return '\uFEFF' + lines.join('\r\n');
  }

  window.StockScannerCore = Object.assign(window.StockScannerCore || {}, {
    IntecEvaluation: {
      solveAnnualIrr,
      computeTwrrVsMwrr,
      evaluatePortfolioMetrics,
      simulateMonitoringPaths,
      computeEvaluationSuite,
      serializeCaseStudy,
      parseCaseStudyJson,
      exportTema5Csv,
    },
  });
})();
