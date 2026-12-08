// intecCapm.js — Motor matemático del Tema IV de INTEC LIF305 (Modelo de Equilibrio CAPM).
// Implementa:
//   • Regresión OLS (Línea Característica de Títulos - SCL): Beta, Beta ajustada de Blume, Alfa de Jensen, R²,
//     error estándar, estadísticos t y descomposición de varianza (riesgo sistemático vs. no sistemático).
//   • Recta del Mercado de Títulos (SML): retorno esperado de equilibrio CAPM y detección de sobre/infravaloración.
//   • Recta del Mercado de Capitales (CML) usando el portafolio de mercado (benchmark).
//   • Calculadora de Costo del Capital Propio (Ke) y WACC bajo CAPM (con prima de riesgo país opcional).
//   • Exportación CSV del Tema IV.
(function(){
  const BENCHMARKS = [
    { id: 'SPY',  label: 'S&P 500 (SPY)' },
    { id: 'QQQ',  label: 'Nasdaq 100 (QQQ)' },
    { id: 'ACWI', label: 'MSCI Global (ACWI)' },
    { id: 'DIA',  label: 'Dow Jones (DIA)' },
    { id: 'IWM',  label: 'Russell 2000 (IWM)' },
  ];

  // Alinea una serie de precios de benchmark (oldest-first) contra las claves comunes del dataset del portafolio.
  function alignBenchmarkToDataset(benchmarkParsed, dataset){
    if(!benchmarkParsed?.ok || !dataset?.ok || !Array.isArray(dataset.keys) || dataset.keys.length < 12){
      return { ok: false, error: 'No se pudo alinear el índice de mercado con el portafolio.' };
    }
    const periodKey = window.StockScannerCore?.IntecAnalytics?.periodKey;
    const computeAssetStats = window.StockScannerCore?.IntecAnalytics?.computeAssetStats;
    if(!periodKey || !computeAssetStats) return { ok: false, error: 'Falta el módulo base IntecAnalytics.' };

    const map = new Map();
    for(let i = 0; i < benchmarkParsed.times.length; i++){
      const k = periodKey(benchmarkParsed.times[i], dataset.tf);
      if(k) map.set(k, benchmarkParsed.closes[i]);
    }

    // Mapea sobre las claves del dataset; si faltara alguna fecha aislada del benchmark, la omite en el par.
    const alignedIndices = [];
    const prices = [];
    dataset.keys.forEach((k, idx) => {
      if(map.has(k)){
        alignedIndices.push(idx);
        prices.push(map.get(k));
      }
    });

    if(alignedIndices.length < 12){
      return { ok: false, error: `El índice ${benchmarkParsed.ticker} sólo comparte ${alignedIndices.length} periodos con la cartera.` };
    }

    // Si el benchmark cubre el 100 % de las fechas del dataset (caso habitual), alinea 1 a 1 con returnMatrix.
    const fullMatch = alignedIndices.length === dataset.keys.length;
    const returns = [];
    const returnIndices = []; // índice dentro de dataset.returnMatrix[i]
    for(let t = 1; t < alignedIndices.length; t++){
      // Sólo calcula retorno si corresponde a dos fechas consecutivas del dataset (o secuencia alineada).
      if(alignedIndices[t] === alignedIndices[t - 1] + 1){
        returns.push((prices[t] - prices[t - 1]) / prices[t - 1]);
        returnIndices.push(alignedIndices[t] - 1);
      }
    }
    if(returns.length < 10){
      return { ok: false, error: `Muy pocos retornos consecutivos comunes con ${benchmarkParsed.ticker}.` };
    }

    const base = prices[0] || 1;
    const stats = computeAssetStats(returns, dataset.ppy);
    return {
      ok: true,
      ticker: benchmarkParsed.ticker,
      name: benchmarkParsed.name || benchmarkParsed.ticker,
      fullMatch,
      prices,
      base100: prices.map(p => (p / base) * 100),
      returns,
      returnIndices,
      obsCount: returns.length,
      stats,
    };
  }

  // Regresión lineal ordinaria (SCL): (r_i - rf_per) = alpha_per + beta * (r_m - rf_per) + eps.
  function regressAssetAgainstMarket(assetReturns, marketReturns, ppy, rfAnnual, marketReturnAnnOverride = null){
    const T = Math.min(assetReturns.length, marketReturns.length);
    if(T < 5) return null;
    const rfPer = rfAnnual / ppy;

    let sumX = 0, sumY = 0;
    for(let t = 0; t < T; t++){
      sumX += marketReturns[t] - rfPer;
      sumY += assetReturns[t] - rfPer;
    }
    const meanX = sumX / T;
    const meanY = sumY / T;

    let sxx = 0, syy = 0, sxy = 0;
    for(let t = 0; t < T; t++){
      const dx = (marketReturns[t] - rfPer) - meanX;
      const dy = (assetReturns[t] - rfPer) - meanY;
      sxx += dx * dx;
      syy += dy * dy;
      sxy += dx * dy;
    }

    const varX = sxx / (T - 1);
    const varY = syy / (T - 1);
    const covXY = sxy / (T - 1);
    const beta = varX > 1e-15 ? covXY / varX : 0;
    const alphaPer = meanY - beta * meanX;
    const alphaAnn = alphaPer * ppy;
    const corr = (varX > 1e-15 && varY > 1e-15) ? Math.max(-1, Math.min(1, covXY / Math.sqrt(varX * varY))) : 0;
    const rSquared = corr * corr;

    // Residuos e idiosincrático
    let sse = 0;
    for(let t = 0; t < T; t++){
      const x = marketReturns[t] - rfPer;
      const y = assetReturns[t] - rfPer;
      const resid = y - (alphaPer + beta * x);
      sse += resid * resid;
    }
    const dof = Math.max(1, T - 2);
    const residVarPer = sse / dof;
    const seBeta = (sxx > 1e-15) ? Math.sqrt(residVarPer / sxx) : 0;
    const seAlphaPer = Math.sqrt(residVarPer * (1 / T + (sxx > 1e-15 ? (meanX * meanX) / sxx : 0)));
    const tBeta = seBeta > 1e-12 ? beta / seBeta : 0;
    const tAlpha = seAlphaPer > 1e-12 ? alphaPer / seAlphaPer : 0;

    // Descomposición exacta de varianza anualizada: σ_i² = β² σ_m² + σ_ε² (usando denominador T-1 consistente).
    const totalVarAnn = varY * ppy;
    const totalVolAnn = Math.sqrt(Math.max(0, totalVarAnn));
    const marketVarAnn = varX * ppy;
    const systematicVarAnn = beta * beta * marketVarAnn;
    const idiosyncraticVarAnn = Math.max(0, totalVarAnn - systematicVarAnn);
    const systematicShare = totalVarAnn > 1e-15 ? Math.min(1, systematicVarAnn / totalVarAnn) : 0;
    const idiosyncraticShare = Math.max(0, 1 - systematicShare);

    // Retorno observado anualizado vs. retorno de equilibrio CAPM (SML).
    const obsReturnAnn = (meanY + rfPer) * ppy;
    const histMarketReturnAnn = (meanX + rfPer) * ppy;
    const usedMarketReturnAnn = Number.isFinite(marketReturnAnnOverride) ? marketReturnAnnOverride : histMarketReturnAnn;
    const erp = usedMarketReturnAnn - rfAnnual;
    const capmExpectedAnn = rfAnnual + beta * erp;
    const smlAlpha = obsReturnAnn - capmExpectedAnn; // coincide con alphaAnn si se usa E(Rm) histórico
    const blumeBeta = (2 / 3) * beta + (1 / 3);

    const status = smlAlpha > 0.005 ? 'undervalued' : smlAlpha < -0.005 ? 'overvalued' : 'fair';

    // Puntos para el diagrama de dispersión SCL (retornos periódicos crudos o en exceso).
    const scatter = [];
    for(let t = 0; t < T; t++){
      scatter.push({ x: marketReturns[t] - rfPer, y: assetReturns[t] - rfPer });
    }

    return {
      obs: T,
      beta,
      blumeBeta,
      alphaPer,
      alphaAnn,
      smlAlpha,
      corr,
      rSquared,
      seBeta,
      tBeta,
      tAlpha,
      totalVarAnn,
      totalVolAnn,
      systematicVarAnn,
      systematicVolAnn: Math.sqrt(Math.max(0, systematicVarAnn)),
      idiosyncraticVarAnn,
      idiosyncraticVolAnn: Math.sqrt(Math.max(0, idiosyncraticVarAnn)),
      systematicShare,
      idiosyncraticShare,
      obsReturnAnn,
      capmExpectedAnn,
      status,
      scatter,
    };
  }

  // Análisis completo del Tema IV (CAPM): cada activo + portafolio ponderado frente al benchmark.
  function computeCapmAnalysis(dataset, benchmarkAligned, rawWeights, options = {}){
    if(!dataset?.ok || !benchmarkAligned?.ok || !dataset.assets?.length) return null;
    const n = dataset.assets.length;
    const ppy = dataset.ppy || 52;
    const rf = (Number(options.riskFreePct) || 0) / 100;
    const marketOverride = (options.useCustomMarketReturn && Number.isFinite(Number(options.customMarketReturnPct)))
      ? Number(options.customMarketReturnPct) / 100
      : null;

    const weights = window.StockScannerCore?.IntecAnalytics?.normalizeWeights
      ? window.StockScannerCore.IntecAnalytics.normalizeWeights(rawWeights, n)
      : Array(n).fill(1 / n);

    const idxs = benchmarkAligned.returnIndices;
    const mktRets = benchmarkAligned.returns;

    const assetResults = dataset.assets.map((a, i) => {
      const alignedAssetRets = benchmarkAligned.fullMatch
        ? a.returns
        : idxs.map(k => a.returns[k]);
      const reg = regressAssetAgainstMarket(alignedAssetRets, mktRets, ppy, rf, marketOverride);
      return {
        ticker: a.ticker,
        name: a.name,
        weight: weights[i],
        ...reg,
      };
    });

    // Retornos del portafolio alineados con el benchmark.
    const portRets = idxs.map(k => {
      let rp = 0;
      for(let i = 0; i < n; i++) rp += weights[i] * dataset.returnMatrix[i][k];
      return rp;
    });
    const portfolioReg = regressAssetAgainstMarket(portRets, mktRets, ppy, rf, marketOverride);
    const weightedBetaSum = assetResults.reduce((acc, a) => acc + a.weight * a.beta, 0);

    const marketHistReturnAnn = benchmarkAligned.stats.annReturnArith;
    const marketReturnAnn = Number.isFinite(marketOverride) ? marketOverride : marketHistReturnAnn;
    const marketVolAnn = benchmarkAligned.stats.volAnn;
    const erp = marketReturnAnn - rf;
    const cmlSlope = marketVolAnn > 1e-12 ? erp / marketVolAnn : 0;

    return {
      ok: true,
      rf,
      ppy,
      obsCount: mktRets.length,
      benchmark: {
        ticker: benchmarkAligned.ticker,
        name: benchmarkAligned.name,
        histReturnAnn: marketHistReturnAnn,
        expectedReturnAnn: marketReturnAnn,
        volAnn: marketVolAnn,
        varAnn: benchmarkAligned.stats.varAnn,
        sharpe: cmlSlope,
        usingCustomReturn: Number.isFinite(marketOverride),
      },
      erp,
      cmlSlope,
      assets: assetResults,
      portfolio: {
        ticker: 'PORTAFOLIO',
        name: 'Mi Cartera Actual',
        weight: 1,
        ...portfolioReg,
        weightedBetaSum,
      },
    };
  }

  // Calculadora de Costo de Capital Propio (Ke) y WACC bajo CAPM (Tema 4.7).
  function computeCostOfCapital(params = {}){
    const rf = (Number(params.riskFreePct) || 0) / 100;
    const beta = Number.isFinite(Number(params.beta)) ? Number(params.beta) : 1;
    const marketReturn = (Number(params.marketReturnPct) || 0) / 100;
    const erp = marketReturn - rf;
    const countryRisk = Math.max(0, (Number(params.countryRiskPct) || 0) / 100);
    const ke = rf + beta * erp + countryRisk;

    const debtWeight = Math.max(0, Math.min(1, (Number(params.debtWeightPct) || 0) / 100));
    const equityWeight = 1 - debtWeight;
    const kd = Math.max(0, (Number(params.debtCostPct) || 0) / 100);
    const taxRate = Math.max(0, Math.min(0.6, (Number(params.taxRatePct) || 0) / 100));
    const afterTaxKd = kd * (1 - taxRate);
    const wacc = equityWeight * ke + debtWeight * afterTaxKd;

    return {
      rf,
      beta,
      marketReturn,
      erp,
      countryRisk,
      ke,
      debtWeight,
      equityWeight,
      kd,
      taxRate,
      afterTaxKd,
      wacc,
    };
  }

  // Exporta reporte CSV del Tema IV (CAPM, SML, Regresión Beta y Costo de Capital).
  function exportTema4Csv(capmResult, costOfCapital){
    if(!capmResult?.ok) return '';
    const esc = v => {
      const s = String(v ?? '');
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const pct = v => (Number.isFinite(v) ? (v * 100).toFixed(4) + '%' : '');
    const num = (v, d = 4) => (Number.isFinite(v) ? v.toFixed(d) : '');
    const statusEs = s => (s === 'undervalued' ? 'Infravalorado (Alfa > 0)' : s === 'overvalued' ? 'Sobrevalorado (Alfa < 0)' : 'En equilibrio');
    const lines = [];
    const row = arr => lines.push(arr.map(esc).join(','));

    row(['INTEC LIF305 — Reporte Tema IV (CAPM, CML, SML, Regresión Beta y Costo de Capital)']);
    row(['Índice de mercado', capmResult.benchmark.ticker, 'Observaciones', capmResult.obsCount, 'Rf', pct(capmResult.rf), 'E(Rm)', pct(capmResult.benchmark.expectedReturnAnn), 'Prima de Mercado (ERP)', pct(capmResult.erp)]);
    row([]);
    row(['TABLA CAPM / SML Y DESCOMPOSICIÓN DE RIESGO']);
    row(['Activo', 'Peso', 'Beta (β)', 'Beta Blume', 't(β)', 'R² (Sistemático)', 'Idiosincrático %', 'Ret. Observado', 'E(R) CAPM (SML)', 'Alfa vs SML', 'Diagnóstico SML']);
    capmResult.assets.forEach(a => row([
      a.ticker, pct(a.weight), num(a.beta, 4), num(a.blumeBeta, 4), num(a.tBeta, 2),
      pct(a.systematicShare), pct(a.idiosyncraticShare),
      pct(a.obsReturnAnn), pct(a.capmExpectedAnn), pct(a.smlAlpha), statusEs(a.status),
    ]));
    const p = capmResult.portfolio;
    row([
      'PORTAFOLIO', '100.0000%', num(p.beta, 4), num(p.blumeBeta, 4), num(p.tBeta, 2),
      pct(p.systematicShare), pct(p.idiosyncraticShare),
      pct(p.obsReturnAnn), pct(p.capmExpectedAnn), pct(p.smlAlpha), statusEs(p.status),
    ]);
    if(costOfCapital){
      row([]);
      row(['COSTO DEL CAPITAL (CAPM / WACC)']);
      row(['Rf', pct(costOfCapital.rf), 'Beta', num(costOfCapital.beta, 4), 'ERP', pct(costOfCapital.erp), 'Riesgo País', pct(costOfCapital.countryRisk), 'Ke (CAPM)', pct(costOfCapital.ke), 'WACC', pct(costOfCapital.wacc)]);
    }
    return '\uFEFF' + lines.join('\r\n');
  }

  window.StockScannerCore = Object.assign(window.StockScannerCore || {}, {
    IntecCapm: {
      BENCHMARKS,
      alignBenchmarkToDataset,
      regressAssetAgainstMarket,
      computeCapmAnalysis,
      computeCostOfCapital,
      exportTema4Csv,
    },
  });
})();
