// intecFrontier.js — Motor matemático del Tema III de INTEC LIF305 (Construcción de la Frontera Eficiente).
// Implementa:
//   • Frontera eficiente sin restricción de ventas descubiertas (solución analítica exacta de Markowitz-Merton).
//   • Frontera eficiente con restricción long-only (w_i >= 0, sum w_i = 1) vía FISTA con proyección exacta al simplex.
//   • Portafolios GMV (Mínima Varianza Global) y Tangente (Máximo Sharpe) en ambos regímenes.
//   • Recta de Asignación de Capitales (CAL), Teorema de Separación (y, 1-y) y curva de indiferencia por aversión al riesgo (A).
//   • Exportación CSV del Tema III.
(function(){
  // Evalúa retorno, volatilidad y Sharpe anualizados de un vector de pesos w.
  function evalPortfolio(w, mu, covAnn, rf){
    const n = mu.length;
    let ret = 0, variance = 0;
    for(let i = 0; i < n; i++){
      ret += w[i] * mu[i];
      for(let j = 0; j < n; j++) variance += w[i] * w[j] * covAnn[i][j];
    }
    const vol = Math.sqrt(Math.max(0, variance));
    const sharpe = vol > 1e-12 ? (ret - rf) / vol : 0;
    return { weights: [...w], ret, variance: Math.max(0, variance), vol, sharpe };
  }

  // Inversión de matriz simétrica mediante eliminación de Gauss-Jordan con pivoteo parcial.
  // Aplica regularización mínima creciente sólo si la matriz es casi singular.
  function invertMatrix(matrix){
    const n = matrix.length;
    const jitters = [0, 1e-10, 1e-8, 1e-6, 1e-4];
    for(const jitter of jitters){
      const aug = matrix.map((row, i) => [
        ...row.map((v, j) => v + (i === j ? jitter : 0)),
        ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
      ]);
      let ok = true;
      for(let col = 0; col < n; col++){
        let pivotRow = col;
        let maxAbs = Math.abs(aug[col][col]);
        for(let r = col + 1; r < n; r++){
          const a = Math.abs(aug[r][col]);
          if(a > maxAbs){ maxAbs = a; pivotRow = r; }
        }
        if(maxAbs < 1e-13){ ok = false; break; }
        if(pivotRow !== col){
          const tmp = aug[col]; aug[col] = aug[pivotRow]; aug[pivotRow] = tmp;
        }
        const piv = aug[col][col];
        for(let c = 0; c < 2 * n; c++) aug[col][c] /= piv;
        for(let r = 0; r < n; r++){
          if(r === col) continue;
          const factor = aug[r][col];
          if(Math.abs(factor) < 1e-18) continue;
          for(let c = 0; c < 2 * n; c++) aug[r][c] -= factor * aug[col][c];
        }
      }
      if(ok) return aug.map(row => row.slice(n));
    }
    return null;
  }

  // Proyección euclidiana exacta sobre el simplex de probabilidad { w >= 0, sum(w) = 1 } (Duchi et al., 2008).
  function projectSimplex(v){
    const n = v.length;
    const u = [...v].sort((a, b) => b - a);
    let cssv = 0, rho = 0;
    for(let i = 0; i < n; i++){
      cssv += u[i];
      if(u[i] - (cssv - 1) / (i + 1) > 0) rho = i;
    }
    let sum = 0;
    for(let i = 0; i <= rho; i++) sum += u[i];
    const theta = (sum - 1) / (rho + 1);
    const out = v.map(x => Math.max(0, x - theta));
    const s = out.reduce((a, b) => a + b, 0);
    return s > 0 ? out.map(x => x / s) : Array(n).fill(1 / n);
  }

  // Estima el autovalor máximo de Σ (constante de Lipschitz del gradiente) mediante iteración de potencias.
  function largestEigenvalue(cov){
    const n = cov.length;
    let v = Array(n).fill(1 / Math.sqrt(n));
    let eig = 1;
    for(let it = 0; it < 20; it++){
      const w = Array(n).fill(0);
      for(let i = 0; i < n; i++) for(let j = 0; j < n; j++) w[i] += cov[i][j] * v[j];
      const norm = Math.sqrt(w.reduce((a, x) => a + x * x, 0));
      if(norm < 1e-15) return 1e-6;
      eig = norm;
      v = w.map(x => x / norm);
    }
    return Math.max(eig, 1e-8);
  }

  // Resuelve min_{w in Δ_N} 0.5 * w^T Σ w - tau * μ^T w mediante FISTA con reinicio adaptativo.
  // tau = 0 produce exactamente el portafolio GMV sin cortos; tau -> ∞ converge al activo de mayor retorno.
  function solveLongOnlyScalarized(mu, covAnn, tau, warmStart = null, lip = null){
    const n = mu.length;
    const L = lip || largestEigenvalue(covAnn);
    const step = 1 / L;
    let x = warmStart ? projectSimplex(warmStart) : Array(n).fill(1 / n);
    let y = [...x];
    let t = 1;
    const grad = Array(n);

    for(let iter = 0; iter < 500; iter++){
      for(let i = 0; i < n; i++){
        let g = -tau * mu[i];
        const row = covAnn[i];
        for(let j = 0; j < n; j++) g += row[j] * y[j];
        grad[i] = g;
      }
      const next = projectSimplex(y.map((yi, i) => yi - step * grad[i]));
      let diffNorm = 0;
      let restartDot = 0;
      for(let i = 0; i < n; i++){
        const dx = next[i] - x[i];
        diffNorm += dx * dx;
        restartDot += (y[i] - next[i]) * dx;
      }
      if(restartDot > 0){
        // Reinicio adaptativo de O'Donoghue & Candès: evita oscilaciones y acelera convergencia.
        t = 1;
        y = [...next];
      } else {
        const tNext = 0.5 * (1 + Math.sqrt(1 + 4 * t * t));
        const beta = (t - 1) / tNext;
        y = next.map((ni, i) => ni + beta * (ni - x[i]));
        t = tNext;
      }
      x = next;
      if(diffNorm < 1e-18) break;
    }
    return x;
  }

  // Solución analítica cerrada de Markowitz sin restricción de ventas descubiertas (sum w_i = 1).
  function solveUnconstrainedFrontier(mu, covAnn, rf, nPoints = 48){
    const n = mu.length;
    const inv = invertMatrix(covAnn);
    if(!inv) return { ok: false, error: 'Matriz de covarianzas singular.' };

    const inv1 = Array(n).fill(0);
    const invMu = Array(n).fill(0);
    for(let i = 0; i < n; i++){
      for(let j = 0; j < n; j++){
        inv1[i] += inv[i][j];
        invMu[i] += inv[i][j] * mu[j];
      }
    }
    const A = inv1.reduce((a, b) => a + b, 0);
    const B = invMu.reduce((a, b) => a + b, 0);
    const C = mu.reduce((acc, m, i) => acc + m * invMu[i], 0);
    const D = A * C - B * B;

    const wGmv = inv1.map(v => v / A);
    const gmv = evalPortfolio(wGmv, mu, covAnn, rf);

    // Portafolio tangente sin restricciones: w_T = Σ^-1 (μ - rf 1) / (1^T Σ^-1 (μ - rf 1)).
    // Sólo existe en la rama eficiente superior si B - A*rf > 0 (equivale a μ_GMV > rf cuando D > 0, o pendiente positiva).
    const zTan = invMu.map((v, i) => v - rf * inv1[i]);
    const denomTan = B - A * rf;
    let tangency = null;
    let tangencyValid = false;
    if(denomTan > 1e-6){
      const wTan = zTan.map(v => v / denomTan);
      const cand = evalPortfolio(wTan, mu, covAnn, rf);
      if(cand.ret > rf && Number.isFinite(cand.vol) && cand.vol > 1e-9){
        tangency = cand;
        tangencyValid = true;
      }
    }

    const assetVols = covAnn.map((row, i) => Math.sqrt(Math.max(0, row[i])));
    const maxAssetVol = Math.max(...assetVols, 0.15);
    const maxAssetRet = Math.max(...mu);
    const minAssetRet = Math.min(...mu);

    // Limitar la ventana de graficación para que el apalancamiento extremo en cortos no aplaste la escala visual.
    const volCap = Math.max(maxAssetVol * 1.9, tangencyValid ? Math.min(tangency.vol * 1.35, maxAssetVol * 3.0) : maxAssetVol * 1.9);
    let maxRetPlot = Math.max(maxAssetRet * 1.15, gmv.ret + 0.08);
    if(tangencyValid && tangency.vol <= volCap){
      maxRetPlot = Math.max(maxRetPlot, tangency.ret * 1.12);
    }
    if(D > 1e-14){
      // Máximo retorno teórico alcanzable con volatilidad <= volCap sobre la hipérbola:
      // (A r^2 - 2 B r + C) / D <= volCap^2  =>  r_max = (B + sqrt(D * (A * volCap^2 - 1))) / A
      const disc = D * Math.max(0, A * volCap * volCap - 1);
      const rAtVolCap = (B + Math.sqrt(disc)) / A;
      if(Number.isFinite(rAtVolCap) && rAtVolCap > gmv.ret){
        maxRetPlot = Math.min(maxRetPlot, rAtVolCap);
      }
    }

    const weightsForTarget = targetRet => {
      if(D <= 1e-14) return [...wGmv];
      const lam1 = (C - B * targetRet) / D;
      const lam2 = (A * targetRet - B) / D;
      return inv1.map((v1, i) => lam1 * v1 + lam2 * invMu[i]);
    };

    const upper = [];
    const lower = [];
    if(D > 1e-14 && maxRetPlot > gmv.ret + 1e-6){
      for(let k = 0; k < nPoints; k++){
        const frac = k / (nPoints - 1);
        const rTarget = gmv.ret + frac * (maxRetPlot - gmv.ret);
        upper.push(evalPortfolio(weightsForTarget(rTarget), mu, covAnn, rf));
      }
      const lowerSpan = Math.min(maxRetPlot - gmv.ret, Math.max(gmv.ret - minAssetRet, 0.06));
      const nLow = Math.max(10, Math.round(nPoints * 0.45));
      for(let k = 1; k <= nLow; k++){
        const frac = k / nLow;
        const rTarget = gmv.ret - frac * lowerSpan;
        lower.push(evalPortfolio(weightsForTarget(rTarget), mu, covAnn, rf));
      }
    } else {
      upper.push(gmv);
    }

    return {
      ok: true,
      constants: { A, B, C, D },
      gmv,
      tangency,
      tangencyValid,
      upper,
      lower,
    };
  }

  // Frontera eficiente con restricción de no ventas descubiertas (w_i >= 0, sum w_i = 1 — Tema 3.4).
  function solveLongOnlyFrontier(mu, covAnn, rf, nPoints = 48){
    const n = mu.length;
    const lip = largestEigenvalue(covAnn);
    const gmvW = solveLongOnlyScalarized(mu, covAnn, 0, null, lip);
    const gmv = evalPortfolio(gmvW, mu, covAnn, rf);

    // Activo con mayor retorno esperado (extremo derecho superior de la frontera sin cortos).
    let maxRetIdx = 0;
    for(let i = 1; i < n; i++) if(mu[i] > mu[maxRetIdx]) maxRetIdx = i;
    const maxRetW = Array(n).fill(0); maxRetW[maxRetIdx] = 1;
    const maxRetPort = evalPortfolio(maxRetW, mu, covAnn, rf);

    // Escala natural de tau para barrer suavemente desde GMV hasta maxRetPort.
    const retSpan = Math.max(1e-6, maxRetPort.ret - gmv.ret);
    const varSpan = Math.max(1e-6, maxRetPort.variance - gmv.variance);
    const tauRef = Math.max(1e-4, varSpan / retSpan);
    const tauMax = tauRef * 40;

    // Barrido logarítmico + lineal de tau con warm-start para trazar la curva exacta.
    const taus = [0];
    const gridCount = Math.max(24, nPoints - 1);
    for(let k = 1; k <= gridCount; k++){
      const u = k / gridCount;
      // Mezcla logarítmica para dar alta resolución cerca del codo (GMV y Tangente).
      const tau = tauRef * (Math.pow(1 + 60, u) - 1) / 3.5;
      taus.push(Math.min(tauMax, tau));
    }

    const rawCurve = [];
    let prevW = gmvW;
    for(const tau of taus){
      const w = solveLongOnlyScalarized(mu, covAnn, tau, prevW, lip);
      prevW = w;
      rawCurve.push({ tau, ...evalPortfolio(w, mu, covAnn, rf) });
    }
    // Garantizar que el extremo derecho exacto (100 % en el activo de mayor retorno) esté incluido.
    if(rawCurve[rawCurve.length - 1].ret < maxRetPort.ret - 1e-6){
      rawCurve.push({ tau: Infinity, ...maxRetPort });
    }

    // Refinamiento del Portafolio Tangente (Máximo Sharpe long-only) con búsqueda de sección áurea sobre tau.
    let bestIdx = 0;
    for(let i = 1; i < rawCurve.length; i++){
      if(rawCurve[i].sharpe > rawCurve[bestIdx].sharpe) bestIdx = i;
    }
    let tangency = evalPortfolio(rawCurve[bestIdx].weights, mu, covAnn, rf);
    if(bestIdx < rawCurve.length - 1 && Number.isFinite(rawCurve[bestIdx].tau)){
      let lo = bestIdx > 0 ? rawCurve[bestIdx - 1].tau : 0;
      let hi = Number.isFinite(rawCurve[bestIdx + 1]?.tau) ? rawCurve[bestIdx + 1].tau : tauMax * 2;
      const phi = (Math.sqrt(5) - 1) / 2;
      let c = hi - phi * (hi - lo);
      let d = lo + phi * (hi - lo);
      let fc = evalPortfolio(solveLongOnlyScalarized(mu, covAnn, c, tangency.weights, lip), mu, covAnn, rf);
      let fd = evalPortfolio(solveLongOnlyScalarized(mu, covAnn, d, tangency.weights, lip), mu, covAnn, rf);
      for(let iter = 0; iter < 24; iter++){
        if(fc.sharpe > fd.sharpe){
          hi = d; d = c; fd = fc;
          c = hi - phi * (hi - lo);
          fc = evalPortfolio(solveLongOnlyScalarized(mu, covAnn, c, fc.weights, lip), mu, covAnn, rf);
        } else {
          lo = c; c = d; fc = fd;
          d = lo + phi * (hi - lo);
          fd = evalPortfolio(solveLongOnlyScalarized(mu, covAnn, d, fd.weights, lip), mu, covAnn, rf);
        }
      }
      const bestGold = fc.sharpe >= fd.sharpe ? fc : fd;
      if(bestGold.sharpe > tangency.sharpe) tangency = bestGold;
    }
    // Comprobar también los vértices individuales por si todos los retornos <= rf.
    for(let i = 0; i < n; i++){
      const w = Array(n).fill(0); w[i] = 1;
      const p = evalPortfolio(w, mu, covAnn, rf);
      if(p.sharpe > tangency.sharpe) tangency = p;
    }

    // Ordenar y deduplicar puntos casi idénticos de la frontera eficiente long-only.
    const sorted = [...rawCurve, tangency].sort((a, b) => a.vol - b.vol || a.ret - b.ret);
    const frontier = [];
    for(const pt of sorted){
      const prev = frontier[frontier.length - 1];
      if(!prev || Math.hypot(pt.vol - prev.vol, pt.ret - prev.ret) > 1e-4){
        frontier.push({ weights: pt.weights, ret: pt.ret, variance: pt.variance, vol: pt.vol, sharpe: pt.sharpe });
      }
    }

    return {
      ok: true,
      gmv,
      tangency,
      tangencyValid: tangency.ret > rf,
      maxRet: maxRetPort,
      frontier,
    };
  }

  // Nube determinística de portafolios aleatorios long-only para ilustrar el conjunto factible interior.
  function sampleFeasibleCloud(mu, covAnn, rf, count = 1200, seed = 42){
    const n = mu.length;
    const rng = window.StockScannerCore?.seededRandom
      ? window.StockScannerCore.seededRandom(seed)
      : (() => { let s = seed || 42; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();
    const cloud = new Array(count);
    const w = new Array(n);
    for(let s = 0; s < count; s++){
      // Dirichlet(1) aproximado con -log(u) para cubrir también esquinas y caras del simplex.
      let sum = 0;
      const power = (s % 3 === 0) ? 2.2 : 1;
      for(let i = 0; i < n; i++){
        const val = Math.pow(-Math.log(Math.max(1e-12, rng())), power);
        w[i] = val;
        sum += val;
      }
      for(let i = 0; i < n; i++) w[i] /= sum;
      let ret = 0, variance = 0;
      for(let i = 0; i < n; i++){
        ret += w[i] * mu[i];
        const row = covAnn[i];
        for(let j = 0; j < n; j++) variance += w[i] * w[j] * row[j];
      }
      const vol = Math.sqrt(Math.max(0, variance));
      cloud[s] = { vol, ret, sharpe: vol > 1e-12 ? (ret - rf) / vol : 0 };
    }
    return cloud;
  }

  // Calcula la combinación óptima sobre la Recta de Asignación de Capitales (CAL) según el Teorema de Separación.
  // y = fracción en el portafolio tangente (y < 1 presta a Rf; y > 1 se apalanca pidiendo prestado a Rf).
  // A = coeficiente de aversión al riesgo para utilidad cuadrática U = E(R) - 0.5 * A * σ^2.
  function computeSeparationPortfolio(tangency, rf, options = {}){
    if(!tangency || !(tangency.vol > 1e-9)) return null;
    const excess = tangency.ret - rf;
    const riskAversion = Math.max(0.5, Math.min(20, Number(options.riskAversion) || 4));
    const optimalY = excess > 0 ? excess / (riskAversion * tangency.vol * tangency.vol) : 0;
    const y = options.riskyFraction != null
      ? Math.max(0, Math.min(1.5, Number(options.riskyFraction)))
      : Math.max(0, Math.min(1.5, optimalY));
    const rfWeight = 1 - y;
    const ret = rf + y * excess;
    const vol = Math.abs(y) * tangency.vol;
    const sharpe = vol > 1e-12 ? (ret - rf) / vol : 0;
    const utility = ret - 0.5 * riskAversion * vol * vol;
    const assetWeights = tangency.weights.map(w => y * w);
    return {
      y,
      optimalY,
      rfWeight,
      riskAversion,
      ret,
      vol,
      sharpe,
      utility,
      assetWeights,
      isLeveraged: y > 1 + 1e-6,
      isLending: y < 1 - 1e-6,
    };
  }

  // Punto de entrada principal del Tema III: calcula ambas fronteras, portafolios clave, activos y nube factible.
  function computeEfficientFrontier(dataset, currentWeights, options = {}){
    if(!dataset?.ok || !dataset.assets?.length || dataset.assets.length < 2) return null;
    const mu = dataset.assets.map(a => a.stats.annReturnArith);
    const covAnn = dataset.covAnn;
    const n = mu.length;
    const rf = (Number(options.riskFreePct) || 0) / 100;
    const nPoints = Math.max(20, Math.min(80, Number(options.nPoints) || 48));
    const seed = Math.round(Number(options.seed) || 42);

    const longOnly = solveLongOnlyFrontier(mu, covAnn, rf, nPoints);
    const unconstrained = solveUnconstrainedFrontier(mu, covAnn, rf, nPoints);

    const eqW = Array(n).fill(1 / n);
    const equalWeight = evalPortfolio(eqW, mu, covAnn, rf);

    const normCurr = window.StockScannerCore?.IntecAnalytics?.normalizeWeights
      ? window.StockScannerCore.IntecAnalytics.normalizeWeights(currentWeights, n)
      : eqW;
    const current = evalPortfolio(normCurr, mu, covAnn, rf);

    const individualAssets = dataset.assets.map((a, i) => ({
      ticker: a.ticker,
      name: a.name,
      ret: mu[i],
      vol: a.stats.volAnn,
      sharpe: a.stats.volAnn > 1e-12 ? (mu[i] - rf) / a.stats.volAnn : 0,
    }));

    const cloud = sampleFeasibleCloud(mu, covAnn, rf, Number(options.cloudSize) || 1000, seed);

    return {
      ok: true,
      rf,
      tickers: dataset.assets.map(a => a.ticker),
      individualAssets,
      current,
      equalWeight,
      longOnly,
      unconstrained,
      cloud,
    };
  }

  // Exporta reporte CSV del Tema III (portafolios clave, pesos y curva de frontera eficiente).
  function exportTema3Csv(frontierResult, separation, regime = 'longOnly'){
    if(!frontierResult?.ok) return '';
    const esc = v => {
      const s = String(v ?? '');
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const pct = v => (Number.isFinite(v) ? (v * 100).toFixed(4) + '%' : '');
    const num = (v, d = 4) => (Number.isFinite(v) ? v.toFixed(d) : '');
    const lines = [];
    const row = arr => lines.push(arr.map(esc).join(','));

    row(['INTEC LIF305 — Reporte Tema III (Frontera Eficiente, Ventas en Corto y Teorema de Separación)']);
    row(['Tasa libre de riesgo (Rf)', pct(frontierResult.rf), 'Régimen CAL', regime === 'unconstrained' ? 'Con ventas en corto' : 'Solo compras (long-only)']);
    row([]);
    row(['COMPARATIVA DE PORTAFOLIOS']);
    row(['Portafolio', 'Retorno Anual', 'Volatilidad Anual', 'Ratio de Sharpe', ...frontierResult.tickers, 'Activo libre de riesgo (Rf)']);
    const pushPort = (label, p, rfW = 0) => {
      if(!p) return;
      const ws = p.weights || p.assetWeights || [];
      row([label, pct(p.ret), pct(p.vol), num(p.sharpe, 4), ...ws.map(w => pct(w)), pct(rfW)]);
    };
    pushPort('Mi Cartera Actual', frontierResult.current, 0);
    pushPort('Pesos Iguales (1/N)', frontierResult.equalWeight, 0);
    pushPort('Mínima Varianza (Long-Only)', frontierResult.longOnly.gmv, 0);
    pushPort('Tangente / Máx. Sharpe (Long-Only)', frontierResult.longOnly.tangency, 0);
    if(frontierResult.unconstrained?.ok){
      pushPort('Mínima Varianza (Con cortos)', frontierResult.unconstrained.gmv, 0);
      if(frontierResult.unconstrained.tangencyValid){
        pushPort('Tangente / Máx. Sharpe (Con cortos)', frontierResult.unconstrained.tangency, 0);
      }
    }
    if(separation){
      pushPort(`Combinación CAL (y=${(separation.y * 100).toFixed(1)}%)`, { ret: separation.ret, vol: separation.vol, sharpe: separation.sharpe, weights: separation.assetWeights }, separation.rfWeight);
    }
    row([]);
    row(['FRONTERA EFICIENTE LONG-ONLY (SIN VENTAS EN CORTO)']);
    row(['Volatilidad Anual', 'Retorno Anual', 'Sharpe', ...frontierResult.tickers]);
    frontierResult.longOnly.frontier.forEach(pt => row([pct(pt.vol), pct(pt.ret), num(pt.sharpe, 4), ...pt.weights.map(w => pct(w))]));
    if(frontierResult.unconstrained?.ok){
      row([]);
      row(['FRONTERA EFICIENTE SIN RESTRICCIONES (CON VENTAS EN CORTO)']);
      row(['Volatilidad Anual', 'Retorno Anual', 'Sharpe', ...frontierResult.tickers]);
      frontierResult.unconstrained.upper.forEach(pt => row([pct(pt.vol), pct(pt.ret), num(pt.sharpe, 4), ...pt.weights.map(w => pct(w))]));
    }
    return '\uFEFF' + lines.join('\r\n');
  }

  window.StockScannerCore = Object.assign(window.StockScannerCore || {}, {
    IntecFrontier: {
      evalPortfolio,
      invertMatrix,
      projectSimplex,
      solveLongOnlyScalarized,
      solveUnconstrainedFrontier,
      solveLongOnlyFrontier,
      sampleFeasibleCloud,
      computeSeparationPortfolio,
      computeEfficientFrontier,
      exportTema3Csv,
    },
  });
})();
