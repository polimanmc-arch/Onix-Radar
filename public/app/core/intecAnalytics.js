// intecAnalytics.js — Motor matemático para el modo académico INTEC (LIF305: Portafolios e Instrumentos de Inversión).
// Fase 1: Temas I y II (Retorno, Riesgo, Matrices de Covarianza/Correlación, Contribución al Riesgo y Valor en Riesgo VaR/CVaR).
// Diseñado como módulo puro sin dependencias de UI para reutilización directa en Temas III, IV y V.
(function(){
  const PRESETS = [
    {
      id: 'classic',
      name: 'Cartera Multi-Activo Clásica',
      blurb: 'Renta variable EE. UU., desarrollados, bonos largos del Tesoro y oro: ideal para ver diversificación.',
      tickers: ['SPY', 'QQQ', 'EFA', 'TLT', 'GLD'],
      benchmark: 'SPY',
    },
    {
      id: 'sectors',
      name: 'Tecnología vs. Defensivos',
      blurb: 'Contrasta alta volatilidad tecnológica frente a consumo básico y salud en contribución al riesgo.',
      tickers: ['AAPL', 'MSFT', 'NVDA', 'JNJ', 'PG', 'KO'],
      benchmark: 'SPY',
    },
    {
      id: 'global',
      name: 'Clases de Activos Globales',
      blurb: 'Acciones EE. UU., acciones internacionales, bonos agregados, oro e inmobiliario (REITs).',
      tickers: ['VTI', 'VEU', 'BND', 'GLD', 'VNQ'],
      benchmark: 'SPY',
    },
    {
      id: 'bluechips',
      name: 'Blue Chips Multisectorial',
      blurb: 'Seis grandes compañías de sectores distintos para estudiar correlaciones y reducción de varianza.',
      tickers: ['AAPL', 'JPM', 'JNJ', 'XOM', 'WMT', 'CAT'],
      benchmark: 'SPY',
    },
  ];

  const FREQUENCIES = [
    {
      id: '1d', label: 'Diario', shortLabel: 'día', ppy: 252, yahooInterval: '1d',
      horizons: [
        { id: 1, label: '1 día' },
        { id: 5, label: '5 días (1 sem.)' },
        { id: 21, label: '21 días (1 mes)' },
      ],
    },
    {
      id: '1wk', label: 'Semanal', shortLabel: 'sem.', ppy: 52, yahooInterval: '1wk',
      horizons: [
        { id: 1, label: '1 semana' },
        { id: 4, label: '4 semanas (1 mes)' },
        { id: 13, label: '13 semanas (1 trim.)' },
      ],
    },
    {
      id: '1mo', label: 'Mensual', shortLabel: 'mes', ppy: 12, yahooInterval: '1mo',
      horizons: [
        { id: 1, label: '1 mes' },
        { id: 3, label: '3 meses' },
        { id: 12, label: '1 año' },
      ],
    },
  ];

  const RANGES = [
    { id: '1y', label: '1 año' },
    { id: '2y', label: '2 años' },
    { id: '3y', label: '3 años' },
    { id: '5y', label: '5 años' },
  ];

  const CONFIDENCE_LEVELS = [0.90, 0.95, 0.99];

  // Clave de periodo alineada (+6 h UTC, igual que portfolioWorkflow.js) para emparejar cierres
  // de EE. UU. y Europa sin desplazar días ni semanas.
  function periodKey(ts, tf){
    if(ts == null || !Number.isFinite(Number(ts))) return null;
    const d = new Date((Number(ts) + 21600) * 1000);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    if(tf === '1mo') return `${y}-${m}`;
    if(tf === '1wk'){
      const dt = new Date(Date.UTC(y, d.getUTCMonth(), d.getUTCDate()));
      const dow = dt.getUTCDay() || 7;
      dt.setUTCDate(dt.getUTCDate() + 4 - dow);
      const yStart = Date.UTC(dt.getUTCFullYear(), 0, 1);
      const wk = String(Math.ceil(((dt - yStart) / 86400000 + 1) / 7)).padStart(2, '0');
      return `${dt.getUTCFullYear()}-W${wk}`;
    }
    return `${y}-${m}-${day}`;
  }

  // Extrae serie cronológica (más antigua → más reciente) desde el formato de Yahoo /api/charts.
  function parseYahooChartPayload(ticker, payload){
    const r = payload?.chart?.result?.[0];
    if(!r?.timestamp || !Array.isArray(r.timestamp)) return { ticker, ok: false, error: payload?.error || 'Sin datos históricos' };
    const q = r.indicators?.quote?.[0] || {};
    const closesRaw = q.close || [];
    const rows = [];
    for(let i = 0; i < r.timestamp.length; i++){
      const t = Number(r.timestamp[i]);
      const c = Number(closesRaw[i]);
      if(Number.isFinite(t) && Number.isFinite(c) && c > 0){
        rows.push({ time: t, close: c });
      }
    }
    rows.sort((a, b) => a.time - b.time);
    if(rows.length < 10) return { ticker, ok: false, error: 'Historial insuficiente' };
    return {
      ticker,
      name: r.meta?.shortName || r.meta?.longName || ticker,
      ok: true,
      times: rows.map(x => x.time),
      closes: rows.map(x => x.close),
      lastPrice: rows[rows.length - 1].close,
      prevPrice: rows[rows.length - 2].close,
    };
  }

  // Alinea todos los activos por la intersección exacta de fechas/periodos comunes.
  // Garantiza una matriz de retornos T × N completa y una covarianza semidefinida positiva.
  function alignAssetSeries(seriesList, tf = '1wk'){
    const valid = (seriesList || []).filter(s => s && s.ok && Array.isArray(s.closes) && s.closes.length >= 10);
    if(valid.length < 2){
      return { ok: false, error: 'Se necesitan al menos 2 activos con datos históricos válidos.' };
    }
    const perAssetMaps = valid.map(s => {
      const map = new Map();
      for(let i = 0; i < s.times.length; i++){
        const k = periodKey(s.times[i], tf);
        if(k) map.set(k, { time: s.times[i], close: s.closes[i] });
      }
      return map;
    });

    // Intersección de claves conservando orden cronológico del primer activo.
    const commonKeys = [];
    for(const key of perAssetMaps[0].keys()){
      if(perAssetMaps.every(m => m.has(key))) commonKeys.push(key);
    }
    commonKeys.sort((a, b) => perAssetMaps[0].get(a).time - perAssetMaps[0].get(b).time);

    if(commonKeys.length < 12){
      return {
        ok: false,
        error: `Sólo se encontraron ${commonKeys.length} periodos comunes entre todos los activos (mínimo 12). Prueba reducir el horizonte o quitar activos recientes.`,
      };
    }

    const times = commonKeys.map(k => perAssetMaps[0].get(k).time);
    const freqDef = FREQUENCIES.find(f => f.id === tf) || FREQUENCIES[1];
    const ppy = freqDef.ppy;

    const assets = valid.map((s, idx) => {
      const map = perAssetMaps[idx];
      const prices = commonKeys.map(k => map.get(k).close);
      const base = prices[0] || 1;
      const base100 = prices.map(p => (p / base) * 100);
      const returns = [];
      for(let t = 1; t < prices.length; t++){
        returns.push((prices[t] - prices[t - 1]) / prices[t - 1]);
      }
      const stats = computeAssetStats(returns, ppy);
      return {
        ticker: s.ticker,
        name: s.name || s.ticker,
        lastPrice: prices[prices.length - 1],
        firstPrice: prices[0],
        totalReturn: prices[prices.length - 1] / prices[0] - 1,
        prices,
        base100,
        returns,
        stats,
      };
    });

    const returnMatrix = assets.map(a => a.returns);
    const matrices = computeMatrices(returnMatrix, ppy);
    assets.forEach((a, i) => { a.avgCorr = matrices.avgCorrByAsset[i]; });

    return {
      ok: true,
      tf,
      ppy,
      freqLabel: freqDef.label,
      keys: commonKeys,
      times,
      returnTimes: times.slice(1),
      obsCount: commonKeys.length - 1,
      priceCount: commonKeys.length,
      startTime: times[0],
      endTime: times[times.length - 1],
      assets,
      returnMatrix,
      covPeriod: matrices.covPeriod,
      covAnn: matrices.covAnn,
      corr: matrices.corr,
      avgCorr: matrices.avgCorr,
    };
  }

  // Estadísticos descriptivos del Tema I y II para una serie de retornos periódicos.
  function computeAssetStats(returns, ppy = 52){
    const T = Array.isArray(returns) ? returns.length : 0;
    if(T < 2){
      return {
        obs: T, meanPeriod: 0, annReturnArith: 0, annReturnGeom: 0,
        varPeriod: 0, stdPeriod: 0, varAnn: 0, volAnn: 0,
        skewness: 0, excessKurtosis: 0, minReturn: 0, maxReturn: 0, positivePct: 0,
      };
    }
    let sum = 0;
    let growth = 1;
    let minR = Infinity, maxR = -Infinity, posCount = 0;
    for(let i = 0; i < T; i++){
      const r = returns[i];
      sum += r;
      growth *= Math.max(1e-9, 1 + r);
      if(r < minR) minR = r;
      if(r > maxR) maxR = r;
      if(r > 0) posCount++;
    }
    const mean = sum / T;
    let m2 = 0, m3 = 0, m4 = 0;
    for(let i = 0; i < T; i++){
      const d = returns[i] - mean;
      const d2 = d * d;
      m2 += d2;
      m3 += d2 * d;
      m4 += d2 * d2;
    }
    const varSample = m2 / (T - 1);
    const stdSample = Math.sqrt(Math.max(0, varSample));
    const varPop = m2 / T;
    const stdPop = Math.sqrt(Math.max(0, varPop));
    // Asimetría ajustada (Fisher-Pearson G1) y exceso de curtosis muestral.
    let skewness = 0;
    let excessKurtosis = 0;
    if(stdPop > 1e-15){
      const g1 = (m3 / T) / (stdPop ** 3);
      skewness = T > 2 ? (Math.sqrt(T * (T - 1)) / (T - 2)) * g1 : g1;
      excessKurtosis = (m4 / T) / (varPop * varPop) - 3;
    }
    const annReturnArith = mean * ppy;
    const annReturnGeom = Math.pow(growth, ppy / T) - 1;
    const varAnn = varSample * ppy;
    const volAnn = Math.sqrt(Math.max(0, varAnn));
    return {
      obs: T,
      meanPeriod: mean,
      annReturnArith,
      annReturnGeom,
      varPeriod: varSample,
      stdPeriod: stdSample,
      varAnn,
      volAnn,
      skewness,
      excessKurtosis,
      minReturn: minR,
      maxReturn: maxR,
      positivePct: posCount / T,
    };
  }

  // Matrices muestrales de covarianza (periódica y anualizada) y correlaciones.
  function computeMatrices(returnMatrix, ppy = 52){
    const n = Array.isArray(returnMatrix) ? returnMatrix.length : 0;
    if(!n) return { covPeriod: [], covAnn: [], corr: [], avgCorr: 0, avgCorrByAsset: [] };
    const T = returnMatrix[0]?.length || 0;
    const means = returnMatrix.map(rs => (T ? rs.reduce((a, b) => a + b, 0) / T : 0));
    const covPeriod = Array.from({ length: n }, () => Array(n).fill(0));
    const covAnn = Array.from({ length: n }, () => Array(n).fill(0));
    const corr = Array.from({ length: n }, () => Array(n).fill(0));

    const denom = Math.max(1, T - 1);
    for(let i = 0; i < n; i++){
      for(let j = i; j < n; j++){
        let s = 0;
        const ri = returnMatrix[i], rj = returnMatrix[j];
        const mi = means[i], mj = means[j];
        for(let t = 0; t < T; t++) s += (ri[t] - mi) * (rj[t] - mj);
        const c = T >= 2 ? s / denom : 0;
        covPeriod[i][j] = covPeriod[j][i] = c;
        covAnn[i][j] = covAnn[j][i] = c * ppy;
      }
    }
    const sds = covPeriod.map((row, i) => Math.sqrt(Math.max(0, row[i])));
    let offSum = 0, offCount = 0;
    const avgCorrByAsset = Array(n).fill(0);
    for(let i = 0; i < n; i++){
      corr[i][i] = 1;
      for(let j = i + 1; j < n; j++){
        const rho = (sds[i] > 1e-15 && sds[j] > 1e-15)
          ? Math.max(-1, Math.min(1, covPeriod[i][j] / (sds[i] * sds[j])))
          : 0;
        corr[i][j] = corr[j][i] = rho;
        offSum += rho;
        offCount++;
      }
    }
    for(let i = 0; i < n; i++){
      if(n <= 1){ avgCorrByAsset[i] = 0; continue; }
      let s = 0;
      for(let j = 0; j < n; j++) if(i !== j) s += corr[i][j];
      avgCorrByAsset[i] = s / (n - 1);
    }
    return {
      covPeriod,
      covAnn,
      corr,
      avgCorr: offCount ? offSum / offCount : 0,
      avgCorrByAsset,
    };
  }

  // Distribución normal estándar: densidad y cuantil inverso (aproximación de Peter Acklam, error < 1.15e-9).
  function normPdf(z){
    return Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);
  }

  function normInv(p){
    if(!(p > 0 && p < 1)) return 0;
    const a = [-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02, 1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00];
    const b = [-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02, 6.680131188771972e+01, -1.328068155288572e+01];
    const c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00, -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00];
    const d = [7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00, 3.754408661907416e+00];
    const pLow = 0.02425, pHigh = 1 - pLow;
    let q, r;
    if(p < pLow){
      q = Math.sqrt(-2 * Math.log(p));
      return (((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5]) / ((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1);
    }
    if(p <= pHigh){
      q = p - 0.5;
      r = q * q;
      return (((((a[0]*r+a[1])*r+a[2])*r+a[3])*r+a[4])*r+a[5])*q / (((((b[0]*r+b[1])*r+b[2])*r+b[3])*r+b[4])*r+1);
    }
    q = Math.sqrt(-2 * Math.log(1 - p));
    return -(((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5]) / ((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1);
  }

  // Factorización de Cholesky (L * L^T = A) con pequeña regularización si la matriz es casi singular.
  function cholesky(matrix){
    const n = matrix.length;
    const jitters = [0, 1e-12, 1e-10, 1e-8, 1e-6];
    for(const jitter of jitters){
      const L = Array.from({ length: n }, () => Array(n).fill(0));
      let ok = true;
      for(let i = 0; i < n; i++){
        for(let j = 0; j <= i; j++){
          let sum = 0;
          for(let k = 0; k < j; k++) sum += L[i][k] * L[j][k];
          if(i === j){
            const val = matrix[i][i] + jitter - sum;
            if(val < 0){ ok = false; break; }
            L[i][j] = Math.sqrt(Math.max(0, val));
          } else {
            L[i][j] = L[j][j] > 1e-15 ? (matrix[i][j] - sum) / L[j][j] : 0;
          }
        }
        if(!ok) break;
      }
      if(ok) return L;
    }
    // Respaldo diagonal si la entrada estuviera numéricamente degenerada.
    return matrix.map((row, i) => row.map((_, j) => (i === j ? Math.sqrt(Math.max(0, row[i])) : 0)));
  }

  // Cuantil empírico por interpolación lineal sobre un arreglo ordenado ascendentemente.
  function sortedQuantile(sorted, q){
    const n = sorted.length;
    if(!n) return 0;
    if(n === 1) return sorted[0];
    const pos = Math.max(0, Math.min(n - 1, q * (n - 1)));
    const lo = Math.floor(pos);
    const hi = Math.min(n - 1, lo + 1);
    const frac = pos - lo;
    return sorted[lo] + frac * (sorted[hi] - sorted[lo]);
  }

  // Normaliza un vector de pesos (por defecto pesos iguales si la suma es 0).
  function normalizeWeights(weights, n){
    const raw = Array.from({ length: n }, (_, i) => {
      const v = Number(weights?.[i]);
      return Number.isFinite(v) ? v : 0;
    });
    const sum = raw.reduce((a, b) => a + b, 0);
    if(Math.abs(sum) < 1e-12) return Array(n).fill(1 / Math.max(1, n));
    return raw.map(v => v / sum);
  }

  // Construye el histograma empírico + densidad normal ajustada para graficar la distribución y colas de VaR.
  function buildReturnHistogram(series, mean, std, varCutoff, binCount = 24){
    if(!series.length) return { bins: [], min: 0, max: 0, maxDensity: 1 };
    const sorted = [...series].sort((a, b) => a - b);
    const lo = Math.min(sorted[0], mean - 3.2 * std, varCutoff);
    const hi = Math.max(sorted[sorted.length - 1], mean + 3.2 * std);
    const span = (hi - lo) || 0.01;
    const width = span / binCount;
    const counts = Array(binCount).fill(0);
    for(const r of series){
      const idx = Math.max(0, Math.min(binCount - 1, Math.floor((r - lo) / width)));
      counts[idx]++;
    }
    let maxDensity = 0;
    const bins = counts.map((count, i) => {
      const from = lo + i * width;
      const to = from + width;
      const mid = (from + to) / 2;
      const density = count / (series.length * width);
      const normalDensity = std > 1e-12 ? normPdf((mid - mean) / std) / std : 0;
      if(density > maxDensity) maxDensity = density;
      if(normalDensity > maxDensity) maxDensity = normalDensity;
      return { from, to, mid, count, density, normalDensity, isTail: mid <= varCutoff };
    });
    return { bins, min: lo, max: hi, width, maxDensity: maxDensity || 1 };
  }

  // Evalúa el riesgo completo del portafolio (Temas I y II): métricas agregadas,
  // efecto diversificación, contribución al riesgo (MCR/CCR/PCR) y VaR/CVaR por 3 métodos.
  function computePortfolioRisk(dataset, rawWeights, options = {}){
    if(!dataset?.ok || !dataset.assets?.length) return null;
    const n = dataset.assets.length;
    const T = dataset.obsCount;
    const ppy = dataset.ppy || 52;
    const capital = Math.max(1, Number(options.capital) || 100000);
    const rf = (Number(options.riskFreePct) || 0) / 100;
    const confidence = Math.max(0.5, Math.min(0.999, Number(options.confidence) || 0.95));
    const horizonPeriods = Math.max(1, Math.round(Number(options.horizonPeriods) || 1));
    const mcSims = Math.max(500, Math.min(50000, Math.round(Number(options.mcSims) || 10000)));
    const mcSeed = Math.round(Number(options.mcSeed) || 42);

    const weights = options.keepRawWeights
      ? Array.from({ length: n }, (_, i) => (Number.isFinite(Number(rawWeights?.[i])) ? Number(rawWeights[i]) : 0))
      : normalizeWeights(rawWeights, n);

    // Serie histórica de retornos del portafolio (rebalanceo periódico constante = w^T r_t).
    const portReturns = Array(T).fill(0);
    for(let t = 0; t < T; t++){
      let rp = 0;
      for(let i = 0; i < n; i++) rp += weights[i] * dataset.returnMatrix[i][t];
      portReturns[t] = rp;
    }

    // Curva Base 100 y drawdown máximo.
    const base100 = [100];
    let peak = 100, maxDrawdown = 0;
    for(let t = 0; t < T; t++){
      const next = base100[base100.length - 1] * Math.max(1e-6, 1 + portReturns[t]);
      base100.push(next);
      if(next > peak) peak = next;
      const dd = peak > 0 ? (peak - next) / peak : 0;
      if(dd > maxDrawdown) maxDrawdown = dd;
    }

    // Varianza analítica desde la matriz de covarianzas (debe coincidir con la de portReturns).
    let varPeriod = 0;
    const covAnnW = Array(n).fill(0);
    for(let i = 0; i < n; i++){
      let cwAnn = 0;
      for(let j = 0; j < n; j++){
        varPeriod += weights[i] * weights[j] * dataset.covPeriod[i][j];
        cwAnn += dataset.covAnn[i][j] * weights[j];
      }
      covAnnW[i] = cwAnn;
    }
    const stdPeriod = Math.sqrt(Math.max(0, varPeriod));
    const varAnn = varPeriod * ppy;
    const volAnn = Math.sqrt(Math.max(0, varAnn));

    const stats = computeAssetStats(portReturns, ppy);
    const weightedAvgVol = dataset.assets.reduce((acc, a, i) => acc + Math.abs(weights[i]) * a.stats.volAnn, 0);
    const diversificationRatio = volAnn > 1e-12 ? weightedAvgVol / volAnn : 1;
    const riskReductionPct = weightedAvgVol > 1e-12 ? Math.max(0, 1 - volAnn / weightedAvgVol) : 0;
    const sharpe = volAnn > 1e-12 ? (stats.annReturnArith - rf) / volAnn : 0;

    // Descomposición del riesgo (Euler): MCR_i = (Σ w)_i / σ_p, CCR_i = w_i * MCR_i, PCR_i = CCR_i / σ_p.
    const riskContributions = dataset.assets.map((a, i) => {
      const mcr = volAnn > 1e-12 ? covAnnW[i] / volAnn : 0;
      const ccr = weights[i] * mcr;
      const pcr = volAnn > 1e-12 ? ccr / volAnn : 0;
      return {
        ticker: a.ticker,
        name: a.name,
        weight: weights[i],
        volAnn: a.stats.volAnn,
        mcr,
        ccr,
        pcr,
      };
    });

    // ── Valor en Riesgo (VaR) y CVaR (Expected Shortfall) ───────────────────
    const alphaTail = 1 - confidence;
    const z = normInv(confidence); // positivo (ej. 1.6449 para 95%, 2.3263 para 99%)

    // 1) Paramétrico (Normal / Varianza-Covarianza)
    const hMean = stats.meanPeriod * horizonPeriods;
    const hStd = stdPeriod * Math.sqrt(horizonPeriods);
    const paramCutoff = hMean - z * hStd; // retorno en la cola izquierda
    const paramVarPct = Math.max(0, -paramCutoff);
    const paramCvarPct = Math.max(0, hStd * (normPdf(z) / alphaTail) - hMean);

    // 2) Histórico (No paramétrico)
    let histSeries = portReturns;
    let scaledBySqrtH = false;
    if(horizonPeriods > 1){
      if(T - horizonPeriods + 1 >= 20){
        histSeries = [];
        for(let t = 0; t <= T - horizonPeriods; t++){
          let prod = 1;
          for(let k = 0; k < horizonPeriods; k++) prod *= (1 + portReturns[t + k]);
          histSeries.push(prod - 1);
        }
      } else {
        scaledBySqrtH = true;
      }
    }
    const histSorted = [...histSeries].sort((a, b) => a - b);
    const rawHistQ = sortedQuantile(histSorted, alphaTail);
    const histTail = histSorted.filter(x => x <= rawHistQ + 1e-15);
    const rawHistEs = histTail.length ? histTail.reduce((a, b) => a + b, 0) / histTail.length : histSorted[0];
    const scaleH = scaledBySqrtH ? Math.sqrt(horizonPeriods) : 1;
    const histCutoff = rawHistQ * scaleH;
    const histVarPct = Math.max(0, -histCutoff);
    const histCvarPct = Math.max(0, -(rawHistEs * scaleH));

    // 3) Monte Carlo multivariado (Cholesky sobre covPeriod + Box-Muller reproducible)
    const L = cholesky(dataset.covPeriod);
    const assetMeans = dataset.assets.map(a => a.stats.meanPeriod);
    const rng = window.StockScannerCore?.seededRandom
      ? window.StockScannerCore.seededRandom(mcSeed)
      : (() => { let s = mcSeed || 42; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();
    const sqrtH = Math.sqrt(horizonPeriods);
    const mcReturns = new Array(mcSims);
    const zVec = new Array(n);
    for(let s = 0; s < mcSims; s++){
      for(let i = 0; i < n; i += 2){
        const u1 = Math.max(1e-12, rng());
        const u2 = rng();
        const mag = Math.sqrt(-2 * Math.log(u1));
        const ang = 2 * Math.PI * u2;
        zVec[i] = mag * Math.cos(ang);
        if(i + 1 < n) zVec[i + 1] = mag * Math.sin(ang);
      }
      let rp = 0;
      for(let i = 0; i < n; i++){
        let shock = 0;
        for(let k = 0; k <= i; k++) shock += L[i][k] * zVec[k];
        const ri = assetMeans[i] * horizonPeriods + sqrtH * shock;
        rp += weights[i] * ri;
      }
      mcReturns[s] = rp;
    }
    mcReturns.sort((a, b) => a - b);
    const mcQ = sortedQuantile(mcReturns, alphaTail);
    const mcTailCount = Math.max(1, Math.floor(mcSims * alphaTail));
    let mcTailSum = 0;
    for(let i = 0; i < mcTailCount; i++) mcTailSum += mcReturns[i];
    const mcVarPct = Math.max(0, -mcQ);
    const mcCvarPct = Math.max(0, -(mcTailSum / mcTailCount));

    // Histograma basado en la serie histórica usada para VaR (si fue escalada, muestra 1 periodo con marcadores coherentes).
    const histDisplaySeries = scaledBySqrtH ? portReturns.map(r => r * scaleH) : histSeries;
    const histogram = buildReturnHistogram(histDisplaySeries, hMean, hStd, histCutoff, 24);

    return {
      weights,
      capital,
      riskFreePct: rf * 100,
      confidence,
      horizonPeriods,
      portReturns,
      base100,
      stats: {
        ...stats,
        varPeriod,
        stdPeriod,
        varAnn,
        volAnn,
        sharpe,
        maxDrawdown,
        weightedAvgVol,
        diversificationRatio,
        riskReductionPct,
      },
      riskContributions,
      varAnalysis: {
        confidence,
        horizonPeriods,
        capital,
        parametric: {
          varPct: paramVarPct,
          varAmt: paramVarPct * capital,
          cvarPct: paramCvarPct,
          cvarAmt: paramCvarPct * capital,
          cutoff: paramCutoff,
          zScore: z,
          horizonMean: hMean,
          horizonVol: hStd,
        },
        historical: {
          varPct: histVarPct,
          varAmt: histVarPct * capital,
          cvarPct: histCvarPct,
          cvarAmt: histCvarPct * capital,
          cutoff: histCutoff,
          sampleCount: histSeries.length,
          tailCount: histTail.length,
          scaledBySqrtH,
        },
        monteCarlo: {
          varPct: mcVarPct,
          varAmt: mcVarPct * capital,
          cvarPct: mcCvarPct,
          cvarAmt: mcCvarPct * capital,
          cutoff: mcQ,
          sims: mcSims,
          seed: mcSeed,
        },
        histogram,
      },
    };
  }

  // Exporta un reporte CSV listo para abrir en Excel con los resultados de Temas I y II.
  function exportTemas12Csv(dataset, riskResult){
    if(!dataset?.ok || !riskResult) return '';
    const esc = v => {
      const s = String(v ?? '');
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const pct = v => (Number.isFinite(v) ? (v * 100).toFixed(4) + '%' : '');
    const num = (v, d = 6) => (Number.isFinite(v) ? v.toFixed(d) : '');
    const lines = [];
    const row = arr => lines.push(arr.map(esc).join(','));

    row(['INTEC LIF305 — Reporte Temas I y II (Retorno, Riesgo, Correlaciones y VaR)']);
    row(['Frecuencia', dataset.freqLabel, 'Observaciones comunes', dataset.obsCount, 'Capital', riskResult.capital]);
    row([]);
    row(['RESUMEN DEL PORTAFOLIO']);
    row(['Métrica', 'Valor']);
    row(['Retorno Anualizado (Aritmético)', pct(riskResult.stats.annReturnArith)]);
    row(['Retorno Anualizado (CAGR / Geométrico)', pct(riskResult.stats.annReturnGeom)]);
    row(['Volatilidad Anualizada', pct(riskResult.stats.volAnn)]);
    row(['Varianza Anualizada', num(riskResult.stats.varAnn, 6)]);
    row(['Volatilidad Ponderada sin Diversificar', pct(riskResult.stats.weightedAvgVol)]);
    row(['Ratio de Diversificación', num(riskResult.stats.diversificationRatio, 4)]);
    row(['Reducción de Riesgo por Diversificación', pct(riskResult.stats.riskReductionPct)]);
    row(['Ratio de Sharpe', num(riskResult.stats.sharpe, 4)]);
    row(['Drawdown Máximo', pct(riskResult.stats.maxDrawdown)]);
    row([]);
    row(['ESTADÍSTICAS POR ACTIVO Y CONTRIBUCIÓN AL RIESGO']);
    row(['Ticker', 'Nombre', 'Peso', 'Precio Final', 'Ret. Medio Periodo', 'Ret. Anual Arit.', 'CAGR', 'Volatilidad Anual', 'Varianza Anual', 'Asimetría', 'Exceso Curtosis', 'Corr. Media', 'MCR', 'CCR', 'Contribución % Riesgo']);
    dataset.assets.forEach((a, i) => {
      const rc = riskResult.riskContributions[i];
      row([
        a.ticker, a.name, pct(rc.weight), num(a.lastPrice, 2),
        pct(a.stats.meanPeriod), pct(a.stats.annReturnArith), pct(a.stats.annReturnGeom),
        pct(a.stats.volAnn), num(a.stats.varAnn, 6), num(a.stats.skewness, 4),
        num(a.stats.excessKurtosis, 4), num(a.avgCorr, 4),
        pct(rc.mcr), pct(rc.ccr), pct(rc.pcr),
      ]);
    });
    row([]);
    row(['VALOR EN RIESGO (VaR) Y CVaR (EXPECTED SHORTFALL)']);
    const va = riskResult.varAnalysis;
    row(['Confianza', pct(va.confidence), 'Horizonte (periodos)', va.horizonPeriods, 'Capital', va.capital]);
    row(['Método', 'VaR (%)', 'VaR ($)', 'CVaR / ES (%)', 'CVaR / ES ($)']);
    row(['Paramétrico (Normal)', pct(va.parametric.varPct), num(va.parametric.varAmt, 2), pct(va.parametric.cvarPct), num(va.parametric.cvarAmt, 2)]);
    row(['Histórico (Empírico)', pct(va.historical.varPct), num(va.historical.varAmt, 2), pct(va.historical.cvarPct), num(va.historical.cvarAmt, 2)]);
    row([`Monte Carlo (${va.monteCarlo.sims} sims, semilla ${va.monteCarlo.seed})`, pct(va.monteCarlo.varPct), num(va.monteCarlo.varAmt, 2), pct(va.monteCarlo.cvarPct), num(va.monteCarlo.cvarAmt, 2)]);
    row([]);
    row(['MATRIZ DE CORRELACIONES']);
    row(['', ...dataset.assets.map(a => a.ticker)]);
    dataset.assets.forEach((a, i) => row([a.ticker, ...dataset.corr[i].map(v => num(v, 4))]));
    row([]);
    row(['MATRIZ DE COVARIANZAS ANUALIZADAS']);
    row(['', ...dataset.assets.map(a => a.ticker)]);
    dataset.assets.forEach((a, i) => row([a.ticker, ...dataset.covAnn[i].map(v => num(v, 6))]));

    return '\uFEFF' + lines.join('\r\n');
  }

  // Genera un conjunto determinístico realista de 3 años semanales (156 retornos) para clase offline
  // (por si Yahoo Finance limita peticiones o la red del aula falla durante una práctica o examen).
  function buildOfflineDemoBundle(seed = 2026){
    const rng = window.StockScannerCore?.seededRandom
      ? window.StockScannerCore.seededRandom(seed)
      : (() => { let s = seed; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();
    const gauss = () => {
      const u1 = Math.max(1e-12, rng()), u2 = rng();
      return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    };
    const weeks = 156;
    const weekSec = 7 * 86400;
    const startEpoch = 1672963200; // 2023-01-06 UTC (viernes)
    const times = Array.from({ length: weeks + 1 }, (_, i) => startEpoch + i * weekSec);

    // Factores latentes realistas: mercado global, tasas/bonos, oro/materias primas + ciclo bajista en semanas 45-58.
    const fMkt = [], fBond = [], fGold = [];
    for(let t = 0; t < weeks; t++){
      const regimeDrag = (t >= 45 && t <= 58) ? -0.011 : (t >= 95 && t <= 112) ? 0.004 : 0;
      fMkt.push(0.0021 + regimeDrag + gauss() * 0.020);
      fBond.push(0.0007 - regimeDrag * 0.45 + gauss() * 0.017);
      fGold.push(0.0017 + gauss() * 0.017);
    }

    const specs = [
      { ticker: 'SPY', name: 'SPDR S&P 500 ETF (Demo)',       p0: 388, fn: t => fMkt[t] },
      { ticker: 'QQQ', name: 'Invesco QQQ Nasdaq 100 (Demo)', p0: 270, fn: t => 0.0009 + 1.28 * fMkt[t] + gauss() * 0.011 },
      { ticker: 'EFA', name: 'iShares MSCI EAFE (Demo)',      p0: 66,  fn: t => -0.0002 + 0.82 * fMkt[t] + gauss() * 0.012 },
      { ticker: 'TLT', name: 'iShares 20+ Yr Treasury (Demo)',p0: 103, fn: t => -0.18 * fMkt[t] + 0.92 * fBond[t] + gauss() * 0.007 },
      { ticker: 'GLD', name: 'SPDR Gold Shares (Demo)',       p0: 173, fn: t => 0.08 * fMkt[t] + 0.22 * fBond[t] + 0.85 * fGold[t] + gauss() * 0.007 },
    ];

    const seriesList = specs.map(sp => {
      const closes = [sp.p0];
      for(let t = 0; t < weeks; t++){
        const r = Math.max(-0.25, Math.min(0.25, sp.fn(t)));
        closes.push(Number((closes[closes.length - 1] * (1 + r)).toFixed(2)));
      }
      return {
        ticker: sp.ticker,
        name: sp.name,
        ok: true,
        times,
        closes,
        lastPrice: closes[closes.length - 1],
        prevPrice: closes[closes.length - 2],
      };
    });

    const dataset = alignAssetSeries(seriesList, '1wk');
    return {
      ok: dataset.ok,
      isOfflineDemo: true,
      dataset,
      benchmarkParsed: seriesList[0], // SPY
      tickers: specs.map(s => s.ticker),
      benchmarkTicker: 'SPY',
    };
  }

  window.StockScannerCore = Object.assign(window.StockScannerCore || {}, {
    IntecAnalytics: {
      PRESETS,
      FREQUENCIES,
      RANGES,
      CONFIDENCE_LEVELS,
      periodKey,
      parseYahooChartPayload,
      alignAssetSeries,
      computeAssetStats,
      computeMatrices,
      normPdf,
      normInv,
      cholesky,
      sortedQuantile,
      normalizeWeights,
      computePortfolioRisk,
      exportTemas12Csv,
      buildOfflineDemoBundle,
    },
  });
})();
