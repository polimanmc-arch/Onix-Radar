// intecMode.js — Modo académico INTEC para la asignatura LIF305 (Portafolios e Instrumentos de Inversión).
// Organizado según las 5 unidades del programa:
//   • Temas I y II: Retorno, Riesgo, Matrices de Correlación/Covarianza, Contribución al Riesgo y VaR/CVaR.
//   • Tema III: Frontera eficiente exacta (con/sin cortos), CAL, Teorema de Separación y aversión al riesgo.
//   • Tema IV: CAPM, CML, SML, Regresión Beta (SCL), riesgo sistemático vs. idiosincrático y Costo de Capital (Ke/WACC).
//   • Tema V: TWRR vs. MWRR (TIR), Jensen, Treynor, Sharpe, Modigliani M², Tracking Error, IR, Monitoreo y Casos JSON.
window.StockScannerUI = window.StockScannerUI || {};

(function(){
  const { useState, useMemo, useCallback, useRef, memo } = React;
  const analytics = () => window.StockScannerCore?.IntecAnalytics;
  const frontierCore = () => window.StockScannerCore?.IntecFrontier;
  const capmCore = () => window.StockScannerCore?.IntecCapm;
  const evalCore = () => window.StockScannerCore?.IntecEvaluation;
  const SAVED_CASES_KEY = 'onix_intec_saved_cases_v1';

  const COLORS = [
    '#3da5ff', '#22c98a', '#f5a524', '#a97cf8', '#ef4c5a',
    '#4cd6ff', '#ff7bb0', '#9bd34d', '#ffd15c', '#6b83f7',
    '#2ec4a6', '#e8577c', '#ff8c42', '#7fd1b9', '#c084fc',
  ];

  const UNITS = [
    { id: 'u12', badge: 'Temas I–II', title: 'Retorno, Riesgo y VaR', weeks: 'Sem. 1–4', ready: true },
    { id: 'u3',  badge: 'Tema III',   title: 'Frontera y Tasa Cierta', weeks: 'Sem. 5–6', ready: true },
    { id: 'u4',  badge: 'Tema IV',    title: 'CAPM, CML y SML', weeks: 'Sem. 7–8', ready: true },
    { id: 'u5',  badge: 'Tema V',     title: 'Evaluación y Monitoreo', weeks: 'Sem. 9–10', ready: true },
  ];

  function loadSavedCases(){
    try{
      const arr = JSON.parse(localStorage.getItem(SAVED_CASES_KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    }catch{ return []; }
  }
  function saveSavedCases(list){
    try{ localStorage.setItem(SAVED_CASES_KEY, JSON.stringify((list || []).slice(0, 20))); }catch{}
  }

  const fmtPct = (v, d = 2, sign = false) => {
    if(!Number.isFinite(v)) return '—';
    const prefix = sign && v > 0 ? '+' : '';
    return prefix + (v * 100).toFixed(d).replace('.', ',') + ' %';
  };
  const fmtNum = (v, d = 2) => (Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');
  const fmtMoney = v => (Number.isFinite(v) ? '$' + Math.round(v).toLocaleString('es-ES') : '—');
  const fmtDate = ts => (ts ? new Date(ts * 1000).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
  const fmtShortDate = ts => (ts ? new Date(ts * 1000).toLocaleDateString('es-ES', { month: 'short', year: '2-digit' }) : '');

  function parseTickersInput(text){
    const raw = String(text || '').toUpperCase().split(/[\s,;|\n\r]+/).map(s => s.trim()).filter(Boolean);
    const clean = [];
    for(const t of raw){
      if(/^[A-Z0-9.^=\-]{1,14}$/.test(t) && !clean.includes(t)) clean.push(t);
    }
    return clean.slice(0, 15);
  }

  // Color de fondo para celdas de la matriz de correlaciones (-1 diversificación verde/azul → +1 concentración rojo/ámbar).
  function corrCellBg(rho, isDiag){
    if(isDiag) return 'var(--bg-2)';
    if(!Number.isFinite(rho)) return 'transparent';
    const mag = Math.min(1, Math.abs(rho));
    if(rho >= 0) return `rgba(239, 76, 90, ${(0.08 + mag * 0.34).toFixed(2)})`;
    return `rgba(34, 201, 138, ${(0.08 + mag * 0.34).toFixed(2)})`;
  }

  // Gráfico SVG de evolución comparada en Base 100 (activos individuales + portafolio ponderado).
  const Base100Chart = memo(function Base100Chart({ dataset, portfolioBase100, focusTicker }){
    const W = 700, H = 260, padL = 52, padR = 16, padT = 14, padB = 28;
    const times = dataset.times || [];
    const nPts = times.length;
    if(nPts < 2) return null;

    const allVals = [100, ...portfolioBase100];
    dataset.assets.forEach(a => a.base100.forEach(v => allVals.push(v)));
    const minV = Math.min(...allVals);
    const maxV = Math.max(...allVals);
    const span = (maxV - minV) || 10;
    const lo = Math.max(0, minV - span * 0.06);
    const hi = maxV + span * 0.06;
    const rg = (hi - lo) || 1;

    const x = i => padL + (i / (nPts - 1)) * (W - padL - padR);
    const y = v => padT + (1 - (v - lo) / rg) * (H - padT - padB);
    const toPath = arr => arr.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ',' + y(v).toFixed(1)).join(' ');

    const ticks = [lo, 100, (lo + hi) / 2, hi]
      .filter((v, idx, arr) => arr.findIndex(o => Math.abs(o - v) < rg * 0.14) === idx)
      .sort((a, b) => a - b);

    return (
      <figure className="intec-chart">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Evolución en Base 100 de los activos y el portafolio">
          {ticks.map(v => (
            <g key={v.toFixed(2)}>
              <line x1={padL} x2={W - padR} y1={y(v)} y2={y(v)}
                stroke={Math.abs(v - 100) < 0.5 ? 'var(--text-3)' : 'var(--border)'}
                strokeDasharray={Math.abs(v - 100) < 0.5 ? '4 4' : '0'} strokeWidth="1" />
              <text x={padL - 8} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--text-2)">
                {Math.round(v)}
              </text>
            </g>
          ))}
          {dataset.assets.map((a, idx) => {
            const focused = !focusTicker || focusTicker === a.ticker;
            return (
              <path key={a.ticker} d={toPath(a.base100)} fill="none"
                stroke={COLORS[idx % COLORS.length]}
                strokeWidth={focusTicker === a.ticker ? 2.6 : 1.5}
                opacity={focused ? 0.85 : 0.18}
                strokeLinejoin="round" />
            );
          })}
          <path d={toPath(portfolioBase100)} fill="none" stroke="var(--text-0)" strokeWidth="3.2" strokeLinejoin="round" />
          <text x={padL} y={H - 6} fontSize="11" fill="var(--text-2)">{fmtShortDate(times[0])}</text>
          <text x={(padL + W - padR) / 2} y={H - 6} fontSize="11" fill="var(--text-2)" textAnchor="middle">
            {fmtShortDate(times[Math.floor(nPts / 2)])}
          </text>
          <text x={W - padR} y={H - 6} fontSize="11" fill="var(--text-2)" textAnchor="end">{fmtShortDate(times[nPts - 1])}</text>
        </svg>
      </figure>
    );
  });

  // Histograma SVG de distribución de retornos del portafolio con curva Normal teórica y líneas de VaR / CVaR.
  const VarHistogramChart = memo(function VarHistogramChart({ varAnalysis, horizonLabel }){
    const hist = varAnalysis?.histogram;
    if(!hist?.bins?.length) return null;
    const W = 700, H = 250, padL = 48, padR = 16, padT = 22, padB = 32;
    const { bins, min, max, maxDensity } = hist;
    const span = (max - min) || 0.01;

    const x = v => padL + ((v - min) / span) * (W - padL - padR);
    const y = d => padT + (1 - d / (maxDensity * 1.12)) * (H - padT - padB);
    const baseY = H - padB;

    const normalPath = bins.map((b, i) => (i ? 'L' : 'M') + x(b.mid).toFixed(1) + ',' + y(b.normalDensity).toFixed(1)).join(' ');
    const histCut = varAnalysis.historical.cutoff;
    const paramCut = varAnalysis.parametric.cutoff;
    const histCvarCut = -varAnalysis.historical.cvarPct;

    const clampX = v => Math.max(padL, Math.min(W - padR, x(v)));
    const tickVals = [min, histCut, 0, max].filter((v, idx, arr) => arr.findIndex(o => Math.abs(o - v) < span * 0.12) === idx);

    return (
      <figure className="intec-chart">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Distribución de retornos del portafolio (${horizonLabel}) con umbrales de VaR y CVaR`}>
          {/* Zona de cola izquierda (pérdidas más allá del VaR histórico) */}
          <rect x={padL} y={padT} width={Math.max(0, clampX(histCut) - padL)} height={baseY - padT}
            fill="rgba(239, 76, 90, 0.10)" />
          {/* Línea cero */}
          {min < 0 && max > 0 && (
            <line x1={x(0)} x2={x(0)} y1={padT} y2={baseY} stroke="var(--border)" strokeDasharray="3 3" strokeWidth="1" />
          )}
          {/* Barras empíricas */}
          {bins.map((b, i) => {
            const x0 = x(b.from);
            const x1 = x(b.to);
            const bw = Math.max(2, x1 - x0 - 2);
            const bh = Math.max(0, baseY - y(b.density));
            return (
              <rect key={i} x={x0 + 1} y={y(b.density)} width={bw} height={bh} rx="2"
                fill={b.isTail ? 'var(--red)' : 'var(--accent)'}
                opacity={b.isTail ? 0.78 : 0.45} />
            );
          })}
          {/* Curva Normal teórica */}
          <path d={normalPath} fill="none" stroke="var(--text-0)" strokeWidth="2.2" strokeLinejoin="round" />
          {/* Marcador VaR Histórico */}
          <line x1={clampX(histCut)} x2={clampX(histCut)} y1={padT} y2={baseY} stroke="var(--red)" strokeWidth="2" strokeDasharray="5 3" />
          <text x={clampX(histCut) + 4} y={padT + 11} fontSize="10.5" fontWeight="700" fill="var(--red)">VaR Hist.</text>
          {/* Marcador VaR Paramétrico */}
          <line x1={clampX(paramCut)} x2={clampX(paramCut)} y1={padT + 14} y2={baseY} stroke="var(--amber)" strokeWidth="2" strokeDasharray="4 4" />
          <text x={clampX(paramCut) + 4} y={padT + 25} fontSize="10.5" fontWeight="700" fill="var(--amber)">VaR Norm.</text>
          {/* Marcador CVaR Histórico */}
          {histCvarCut >= min && (
            <>
              <line x1={clampX(histCvarCut)} x2={clampX(histCvarCut)} y1={padT + 28} y2={baseY} stroke="#ff6b9d" strokeWidth="1.8" strokeDasharray="2 3" />
              <text x={clampX(histCvarCut) + 4} y={padT + 39} fontSize="10" fontWeight="700" fill="#ff6b9d">CVaR</text>
            </>
          )}
          {/* Eje X */}
          <line x1={padL} x2={W - padR} y1={baseY} y2={baseY} stroke="var(--border)" strokeWidth="1" />
          {tickVals.map((v, idx) => (
            <text key={idx} x={clampX(v)} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--text-2)">
              {fmtPct(v, 1, true)}
            </text>
          ))}
        </svg>
        <figcaption className="intec-legend">
          <span><i style={{ background: 'var(--accent)' }} />Retornos empíricos</span>
          <span><i style={{ background: 'var(--red)' }} />Cola de pérdidas (≤ VaR)</span>
          <span><i style={{ background: 'var(--text-0)' }} />Distribución Normal teórica</span>
          <span><i style={{ background: 'var(--amber)' }} />VaR Paramétrico</span>
        </figcaption>
      </figure>
    );
  });

  // Gráfico SVG interactivo del Tema III: Frontera Eficiente (con y sin cortos), CAL, activos y curva de indiferencia.
  const FrontierChart = memo(function FrontierChart({
    frontier, separation, showLongOnly, showUnconstrained, showCal, showCloud, showIndifference,
    calRegime, activeHighlight,
  }){
    if(!frontier?.ok) return null;
    const W = 740, H = 370, padL = 62, padR = 24, padT = 22, padB = 42;

    const tangency = (calRegime === 'unconstrained' && frontier.unconstrained?.tangencyValid)
      ? frontier.unconstrained.tangency
      : frontier.longOnly.tangency;

    // Determinar dominio X (volatilidad) e Y (retorno) con márgenes cómodos.
    const xVals = [0, frontier.current.vol, frontier.equalWeight.vol];
    const yVals = [frontier.rf, frontier.current.ret, frontier.equalWeight.ret];
    frontier.individualAssets.forEach(a => { xVals.push(a.vol); yVals.push(a.ret); });
    if(showLongOnly) frontier.longOnly.frontier.forEach(p => { xVals.push(p.vol); yVals.push(p.ret); });
    if(showUnconstrained && frontier.unconstrained?.ok){
      frontier.unconstrained.upper.forEach(p => { xVals.push(p.vol); yVals.push(p.ret); });
      frontier.unconstrained.lower.forEach(p => { xVals.push(p.vol); yVals.push(p.ret); });
    }
    if(showCal && tangency && tangency.ret > frontier.rf){
      xVals.push(tangency.vol * 1.25);
      yVals.push(frontier.rf + 1.25 * (tangency.ret - frontier.rf));
    }
    if(separation){ xVals.push(separation.vol); yVals.push(separation.ret); }

    const maxX = Math.max(0.08, Math.max(...xVals) * 1.12);
    const minYRaw = Math.min(...yVals);
    const maxYRaw = Math.max(...yVals);
    const ySpan = (maxYRaw - minYRaw) || 0.1;
    const minY = minYRaw - ySpan * 0.12;
    const maxY = maxYRaw + ySpan * 0.12;
    const yRange = (maxY - minY) || 0.1;

    const sx = v => padL + (Math.max(0, Math.min(maxX, v)) / maxX) * (W - padL - padR);
    const sy = r => padT + (1 - (r - minY) / yRange) * (H - padT - padB);
    const pathFrom = pts => pts.map((p, i) => (i ? 'L' : 'M') + sx(p.vol).toFixed(1) + ',' + sy(p.ret).toFixed(1)).join(' ');

    const xTicks = [0, 0.25, 0.5, 0.75, 1].map(f => f * maxX);
    const yTicks = [0, 0.25, 0.5, 0.75, 1].map(f => minY + f * yRange);

    // Puntos de la Recta de Asignación de Capitales (CAL) desde (0, Rf) hasta maxX.
    let calLine = null;
    if(showCal && tangency && tangency.vol > 1e-9 && tangency.ret > frontier.rf){
      const slope = (tangency.ret - frontier.rf) / tangency.vol;
      const xEnd = Math.min(maxX, tangency.vol * 1.55);
      const yEnd = frontier.rf + slope * xEnd;
      // Recortar si supera maxY para no salir del marco.
      const clampedX = yEnd > maxY ? (maxY - frontier.rf) / slope : xEnd;
      const clampedY = frontier.rf + slope * clampedX;
      calLine = { x1: sx(0), y1: sy(frontier.rf), x2: sx(clampedX), y2: sy(clampedY) };
    }

    // Curva de indiferencia cuadrática U = E(R) - 0.5 * A * σ^2 tangente a la CAL en el punto combinado C.
    let indiffPath = '';
    if(showIndifference && separation){
      const pts = [];
      for(let k = 0; k <= 36; k++){
        const vol = (k / 36) * maxX;
        const ret = separation.utility + 0.5 * separation.riskAversion * vol * vol;
        if(ret >= minY && ret <= maxY) pts.push({ vol, ret });
      }
      if(pts.length >= 2) indiffPath = pathFrom(pts);
    }

    const highlightRing = p => (
      <circle cx={sx(p.vol)} cy={sy(p.ret)} r="11" fill="none" stroke="var(--accent)" strokeWidth="2" strokeDasharray="3 2" />
    );

    return (
      <figure className="intec-chart intec-frontier-svg">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Frontera eficiente de Markowitz con y sin ventas en corto y Recta de Asignación de Capitales">
          {/* Cuadrícula */}
          {yTicks.map((v, i) => (
            <g key={'y' + i}>
              <line x1={padL} x2={W - padR} y1={sy(v)} y2={sy(v)} stroke="var(--border)" strokeWidth="1" />
              <text x={padL - 8} y={sy(v) + 4} textAnchor="end" fontSize="11" fill="var(--text-2)">{fmtPct(v, 1)}</text>
            </g>
          ))}
          {xTicks.map((v, i) => (
            <g key={'x' + i}>
              <line x1={sx(v)} x2={sx(v)} y1={padT} y2={H - padB} stroke="var(--border)" strokeWidth="1" strokeDasharray={i === 0 ? '0' : '3 3'} />
              <text x={sx(v)} y={H - padB + 16} textAnchor="middle" fontSize="11" fill="var(--text-2)">{fmtPct(v, 1)}</text>
            </g>
          ))}
          {/* Línea de retorno cero si está dentro del rango */}
          {minY < 0 && maxY > 0 && (
            <line x1={padL} x2={W - padR} y1={sy(0)} y2={sy(0)} stroke="var(--text-3)" strokeDasharray="4 4" strokeWidth="1" />
          )}

          {/* Nube factible long-only */}
          {showCloud && frontier.cloud.map((pt, i) => (
            <circle key={i} cx={sx(pt.vol)} cy={sy(pt.ret)} r="1.7" fill="var(--accent)" opacity="0.22" />
          ))}

          {/* Frontera SIN restricciones (ventas en corto permitidas) */}
          {showUnconstrained && frontier.unconstrained?.ok && (
            <>
              {frontier.unconstrained.lower.length > 1 && (
                <path d={pathFrom([frontier.unconstrained.gmv, ...frontier.unconstrained.lower])}
                  fill="none" stroke="#a97cf8" strokeWidth="1.4" strokeDasharray="3 4" opacity="0.55" />
              )}
              {frontier.unconstrained.upper.length > 1 && (
                <path d={pathFrom(frontier.unconstrained.upper)}
                  fill="none" stroke="#a97cf8" strokeWidth="2.4" strokeDasharray="7 4" strokeLinejoin="round" />
              )}
            </>
          )}

          {/* Frontera CON restricción long-only (sin ventas descubiertas — Tema 3.4) */}
          {showLongOnly && frontier.longOnly.frontier.length > 1 && (
            <path d={pathFrom(frontier.longOnly.frontier)}
              fill="none" stroke="var(--green)" strokeWidth="3.2" strokeLinejoin="round" />
          )}

          {/* Recta de Asignación de Capitales (CAL) */}
          {calLine && (
            <>
              <line x1={calLine.x1} y1={calLine.y1} x2={calLine.x2} y2={calLine.y2}
                stroke="var(--amber)" strokeWidth="2.4" strokeDasharray="6 3" />
              <circle cx={sx(0)} cy={sy(frontier.rf)} r="4.5" fill="var(--amber)" stroke="var(--bg-1)" strokeWidth="1.5" />
              <text x={sx(0) + 8} y={sy(frontier.rf) - 6} fontSize="11" fontWeight="700" fill="var(--amber)">
                Rf ({fmtPct(frontier.rf, 1)})
              </text>
            </>
          )}

          {/* Curva de indiferencia cuadrática */}
          {indiffPath && (
            <path d={indiffPath} fill="none" stroke="#ff7bb0" strokeWidth="1.9" strokeDasharray="4 3" />
          )}

          {/* Activos individuales */}
          {frontier.individualAssets.map((a, i) => (
            <g key={a.ticker}>
              <circle cx={sx(a.vol)} cy={sy(a.ret)} r="4.5" fill={COLORS[i % COLORS.length]} stroke="var(--bg-1)" strokeWidth="1.4" />
              <text x={sx(a.vol) + 7} y={sy(a.ret) + 4} fontSize="10.5" fontWeight="700" fill="var(--text-1)">{a.ticker}</text>
            </g>
          ))}

          {/* Puntos destacados: GMV, Tangente, Pesos iguales, Mi Cartera y Combinación CAL */}
          {showUnconstrained && frontier.unconstrained?.ok && (
            <>
              {activeHighlight === 'uncGmv' && highlightRing(frontier.unconstrained.gmv)}
              <rect x={sx(frontier.unconstrained.gmv.vol) - 4.5} y={sy(frontier.unconstrained.gmv.ret) - 4.5}
                width="9" height="9" fill="#a97cf8" stroke="var(--bg-1)" strokeWidth="1.5" />
              {frontier.unconstrained.tangencyValid && frontier.unconstrained.tangency.vol <= maxX && (
                <>
                  {activeHighlight === 'uncTan' && highlightRing(frontier.unconstrained.tangency)}
                  <circle cx={sx(frontier.unconstrained.tangency.vol)} cy={sy(frontier.unconstrained.tangency.ret)}
                    r="6" fill="#a97cf8" stroke="var(--bg-1)" strokeWidth="1.8" />
                </>
              )}
            </>
          )}

          {showLongOnly && (
            <>
              {activeHighlight === 'loGmv' && highlightRing(frontier.longOnly.gmv)}
              <rect x={sx(frontier.longOnly.gmv.vol) - 5} y={sy(frontier.longOnly.gmv.ret) - 5}
                width="10" height="10" fill="var(--green)" stroke="var(--bg-1)" strokeWidth="1.6" />
              {activeHighlight === 'loTan' && highlightRing(frontier.longOnly.tangency)}
              <circle cx={sx(frontier.longOnly.tangency.vol)} cy={sy(frontier.longOnly.tangency.ret)}
                r="6.5" fill="var(--amber)" stroke="var(--bg-1)" strokeWidth="2" />
            </>
          )}

          {activeHighlight === 'eq' && highlightRing(frontier.equalWeight)}
          <circle cx={sx(frontier.equalWeight.vol)} cy={sy(frontier.equalWeight.ret)}
            r="5" fill="var(--text-2)" stroke="var(--bg-1)" strokeWidth="1.5" />

          {activeHighlight === 'current' && highlightRing(frontier.current)}
          <circle cx={sx(frontier.current.vol)} cy={sy(frontier.current.ret)}
            r="6.5" fill="var(--text-0)" stroke="var(--accent)" strokeWidth="2.4" />

          {showCal && separation && (
            <>
              {activeHighlight === 'cal' && highlightRing(separation)}
              <circle cx={sx(separation.vol)} cy={sy(separation.ret)}
                r="7" fill="#ff7bb0" stroke="var(--bg-1)" strokeWidth="2" />
            </>
          )}

          {/* Etiquetas de ejes */}
          <text x={(padL + W - padR) / 2} y={H - 6} textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--text-1)">
            Volatilidad Anualizada (σ) — Riesgo Total
          </text>
          <text x="16" y={(padT + H - padB) / 2} textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--text-1)"
            transform={`rotate(-90 16 ${(padT + H - padB) / 2})`}>
            Retorno Esperado Anual E(R)
          </text>
        </svg>
        <figcaption className="intec-legend">
          {showLongOnly && <span><i style={{ background: 'var(--green)' }} />Frontera solo compras (w ≥ 0)</span>}
          {showUnconstrained && <span><i style={{ background: '#a97cf8' }} />Frontera con ventas en corto</span>}
          {showCal && <span><i style={{ background: 'var(--amber)' }} />Recta CAL y Tangente (T)</span>}
          <span><i style={{ background: 'var(--text-0)' }} />Mi Cartera actual</span>
          {showCal && separation && <span><i style={{ background: '#ff7bb0' }} />Combinación óptima (C)</span>}
        </figcaption>
      </figure>
    );
  });

  // Sección completa del Tema III: Frontera Eficiente (con/sin cortos), CAL y Teorema de Separación.
  function Tema3Section({
    dataset, loading, capital, riskFreePct, setRiskFreePct, rawWeights,
    onApplyWeights, onLoadDefault, onGoSetup, notify,
  }){
    const fc = frontierCore();
    const [showLongOnly, setShowLongOnly] = useState(true);
    const [showUnconstrained, setShowUnconstrained] = useState(true);
    const [showCal, setShowCal] = useState(true);
    const [showCloud, setShowCloud] = useState(true);
    const [showIndifference, setShowIndifference] = useState(true);
    const [calRegime, setCalRegime] = useState('longOnly'); // 'longOnly' | 'unconstrained'
    const [sepMode, setSepMode] = useState('fraction'); // 'fraction' (y) | 'aversion' (A)
    const [riskyFractionPct, setRiskyFractionPct] = useState(70); // 0..150 %
    const [riskAversion, setRiskAversion] = useState(4); // 1..12
    const [showFormulas3, setShowFormulas3] = useState(false);
    const [activeHighlight, setActiveHighlight] = useState('loTan');

    const frontier = useMemo(() => {
      if(!dataset?.ok || !fc) return null;
      return fc.computeEfficientFrontier(dataset, rawWeights.map(w => (Number(w) || 0) / 100), {
        riskFreePct,
        nPoints: 48,
        cloudSize: 1000,
        seed: 42,
      });
    }, [dataset, rawWeights, riskFreePct, fc]);

    const effectiveRegime = (calRegime === 'unconstrained' && frontier?.unconstrained?.tangencyValid) ? 'unconstrained' : 'longOnly';
    const activeTangency = effectiveRegime === 'unconstrained'
      ? frontier?.unconstrained?.tangency
      : frontier?.longOnly?.tangency;

    const separation = useMemo(() => {
      if(!activeTangency || !fc) return null;
      return fc.computeSeparationPortfolio(activeTangency, (Number(riskFreePct) || 0) / 100, sepMode === 'fraction'
        ? { riskyFraction: riskyFractionPct / 100, riskAversion }
        : { riskAversion });
    }, [activeTangency, riskFreePct, sepMode, riskyFractionPct, riskAversion, fc]);

    if(!dataset?.ok || !frontier){
      return (
        <section className="simple-panel intec-upcoming" aria-label="Tema III: Frontera Eficiente">
          <span className="intec-unit-tag">Tema III · Semanas 5–6</span>
          <h2>Construcción de la Frontera Eficiente y Teorema de Separación</h2>
          <p className="intec-sub">Primero carga una cartera de activos para calcular su frontera eficiente (con y sin restricciones de ventas en corto), la Recta de Asignación de Capitales (CAL) y el Teorema de Separación.</p>
          <div className="intec-launch-row" style={{ marginTop: 16 }}>
            <button type="button" className="simple-play" disabled={loading} onClick={onLoadDefault}>
              {loading ? 'Descargando datos…' : 'Cargar cartera seleccionada y construir frontera'}
            </button>
            <button type="button" className="intec-btn-ghost" onClick={onGoSetup}>Elegir activos en Temas I–II</button>
          </div>
        </section>
      );
    }

    const handleExportTema3 = () => {
      const csv = fc.exportTema3Csv(frontier, separation, effectiveRegime);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `INTEC_LIF305_Tema3_Frontera_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      if(notify) notify({ type: 'success', title: 'CSV Tema III descargado', message: 'Incluye portafolios óptimos, pesos y curvas de frontera eficiente.' });
    };

    const comparisonRows = [
      { id: 'current', label: 'Mi Cartera Actual', tag: 'Manual', port: frontier.current, canApply: false },
      { id: 'eq', label: 'Pesos Iguales (1/N)', tag: 'Referencia', port: frontier.equalWeight, canApply: true },
      { id: 'loGmv', label: 'Mínima Varianza Global (GMV)', tag: 'Solo compras', port: frontier.longOnly.gmv, canApply: true },
      { id: 'loTan', label: 'Portafolio Tangente (Máx. Sharpe)', tag: 'Solo compras', port: frontier.longOnly.tangency, canApply: true },
      ...(frontier.unconstrained?.ok ? [
        { id: 'uncGmv', label: 'Mínima Varianza (Con cortos)', tag: 'Sin restricción', port: frontier.unconstrained.gmv, canApply: false },
        ...(frontier.unconstrained.tangencyValid
          ? [{ id: 'uncTan', label: 'Tangente / Máx. Sharpe (Con cortos)', tag: 'Sin restricción', port: frontier.unconstrained.tangency, canApply: false }]
          : []),
      ] : []),
    ];

    return (
      <>
        {/* Panel 1: Gráfico interactivo de la Frontera Eficiente */}
        <section className="simple-panel" aria-label="Tema III: Frontera Eficiente y Recta CAL">
          <header className="intec-panel-head">
            <div>
              <span className="intec-unit-tag">Temas 3.1 – 3.5 · Frontera Eficiente y Restricción de Ventas en Corto</span>
              <h2>1. Frontera Eficiente de Markowitz y Recta CAL</h2>
              <p className="intec-sub">Compara el conjunto eficiente con restricción <em>long-only</em> (w ≥ 0) frente a ventas descubiertas permitidas, junto con la recta a tasa libre de riesgo.</p>
            </div>
            <div className="intec-weight-actions">
              <button type="button" className="intec-btn-ghost" aria-expanded={showFormulas3} onClick={() => setShowFormulas3(v => !v)}>
                {showFormulas3 ? 'Ocultar fórmulas' : 'ⓘ Ver fórmulas'}
              </button>
              <button type="button" className="intec-btn-ghost" onClick={handleExportTema3}>Exportar CSV Tema III</button>
            </div>
          </header>

          {showFormulas3 && (
            <div className="intec-formulas">
              <div><b>Frontera sin restricciones (Markowitz-Merton):</b> min ½ wᵀΣw sujeto a wᵀμ = μ*, wᵀ1 = 1 ⇒ σ²(μ*) = (Aμ*² − 2Bμ* + C) / (AC − B²).</div>
              <div><b>Restricción de no ventas descubiertas (Tema 3.4):</b> se añade w_i ≥ 0. El conjunto factible se contrae y la frontera nunca supera a la frontera sin cortos.</div>
              <div><b>Recta de Asignación de Capitales (CAL, Temas 3.5–3.8):</b> E(R_c) = R_f + [(E(R_T) − R_f) / σ_T] · σ_c. Su pendiente es el Ratio de Sharpe máximo.</div>
              <div><b>Teorema de Separación y Utilidad:</b> y* = (E(R_T) − R_f) / (A · σ_T²). Todos los inversores mantienen las mismas proporciones relativas dentro de la cartera riesgosa T y sólo varían su peso y frente a R_f.</div>
            </div>
          )}

          <div className="intec-frontier-toolbar">
            <label className="intec-field intec-rf-inline">
              <span>Tasa libre de riesgo Rf (% anual)</span>
              <input type="number" min="0" max="25" step="0.25" value={riskFreePct}
                aria-label="Tasa libre de riesgo Tema III"
                onChange={e => setRiskFreePct(Math.max(0, Math.min(25, Number(e.target.value) || 0)))} />
            </label>

            <div className="intec-field">
              <span>Capas del gráfico</span>
              <div className="intec-toggle-row" role="group" aria-label="Capas de la frontera eficiente">
                <button type="button" className="intec-toggle-chip" aria-pressed={showLongOnly} onClick={() => setShowLongOnly(v => !v)}>Solo compras (w ≥ 0)</button>
                <button type="button" className="intec-toggle-chip" aria-pressed={showUnconstrained} onClick={() => setShowUnconstrained(v => !v)}>Con cortos</button>
                <button type="button" className="intec-toggle-chip" aria-pressed={showCal} onClick={() => setShowCal(v => !v)}>Recta CAL</button>
                <button type="button" className="intec-toggle-chip" aria-pressed={showCloud} onClick={() => setShowCloud(v => !v)}>Nube aleatoria</button>
                <button type="button" className="intec-toggle-chip" aria-pressed={showIndifference} onClick={() => setShowIndifference(v => !v)}>Curva indiferencia</button>
              </div>
            </div>

            <div className="intec-field">
              <span>Tangente para la CAL</span>
              <div className="simple-switch intec-pill-group" role="group" aria-label="Régimen de tangencia">
                <button type="button" aria-pressed={effectiveRegime === 'longOnly'} onClick={() => setCalRegime('longOnly')}>Solo compras</button>
                <button type="button" aria-pressed={effectiveRegime === 'unconstrained'}
                  disabled={!frontier.unconstrained?.tangencyValid}
                  title={frontier.unconstrained?.tangencyValid ? 'Usar portafolio tangente con ventas en corto' : 'No existe tangente eficiente con cortos cuando Rf ≥ E(R_GMV)'}
                  onClick={() => setCalRegime('unconstrained')}>Con cortos</button>
              </div>
            </div>
          </div>

          {!frontier.unconstrained?.tangencyValid && (
            <p className="intec-note" style={{ marginTop: 0, marginBottom: 12 }}>
              <b>Nota teórica:</b> Con Rf = {fmtPct(frontier.rf, 2)} ≥ retorno del GMV sin cortos ({fmtPct(frontier.unconstrained?.gmv?.ret, 2)}), el punto tangente analítico cae en la rama ineficiente; por eso la CAL utiliza el portafolio tangente <em>long-only</em>.
            </p>
          )}

          {/* KPIs clave de la frontera */}
          <div className="intec-kpis">
            <div>
              <small>GMV (Solo compras)</small>
              <strong>{fmtPct(frontier.longOnly.gmv.vol, 2)}</strong>
              <em>Retorno: {fmtPct(frontier.longOnly.gmv.ret, 2, true)} · Sharpe {fmtNum(frontier.longOnly.gmv.sharpe, 2)}</em>
            </div>
            <div>
              <small>Tangente / Máx. Sharpe</small>
              <strong className="up">{fmtNum(activeTangency?.sharpe, 2)}</strong>
              <em>E(R) {fmtPct(activeTangency?.ret, 2, true)} · σ {fmtPct(activeTangency?.vol, 2)}</em>
            </div>
            <div>
              <small>Ganancia por permitir cortos</small>
              <strong>
                {frontier.unconstrained?.tangencyValid
                  ? `+${fmtNum(Math.max(0, frontier.unconstrained.tangency.sharpe - frontier.longOnly.tangency.sharpe), 2)}`
                  : 'N/A'}
              </strong>
              <em>
                {frontier.unconstrained?.ok
                  ? `GMV con cortos σ: ${fmtPct(frontier.unconstrained.gmv.vol, 2)}`
                  : 'Sin datos'}
              </em>
            </div>
            <div>
              <small>Brecha de Mi Cartera</small>
              <strong className={frontier.current.sharpe >= frontier.longOnly.tangency.sharpe - 0.05 ? 'up' : ''}>
                {fmtNum(frontier.current.sharpe - frontier.longOnly.tangency.sharpe, 2)}
              </strong>
              <em>Sharpe actual {fmtNum(frontier.current.sharpe, 2)} vs. óptimo {fmtNum(frontier.longOnly.tangency.sharpe, 2)}</em>
            </div>
          </div>

          <FrontierChart
            frontier={frontier}
            separation={separation}
            showLongOnly={showLongOnly}
            showUnconstrained={showUnconstrained}
            showCal={showCal}
            showCloud={showCloud}
            showIndifference={showIndifference}
            calRegime={effectiveRegime}
            activeHighlight={activeHighlight}
          />
        </section>

        {/* Panel 2: Simulador del Teorema de Separación (Temas 3.5 - 3.8) */}
        {separation && activeTangency && (
          <section className="simple-panel" aria-label="Tema III: Simulador del Teorema de Separación">
            <header className="intec-panel-head">
              <div>
                <span className="intec-unit-tag">Temas 3.6 – 3.8 · Teorema de Separación de Tobin</span>
                <h2>2. Combinación con Activo Libre de Riesgo (Tasa Cierta Rf)</h2>
                <p className="intec-sub">Mueve el perfil de riesgo del inversor y comprueba que la mezcla interna de activos riesgosos permanece constante; sólo cambia cuánto se asigna a Rf frente al Portafolio Tangente.</p>
              </div>
              <div className="simple-switch intec-pill-group" role="group" aria-label="Modo del Teorema de Separación">
                <button type="button" aria-pressed={sepMode === 'fraction'} onClick={() => setSepMode('fraction')}>Elegir % en riesgoso (y)</button>
                <button type="button" aria-pressed={sepMode === 'aversion'} onClick={() => setSepMode('aversion')}>Por aversión al riesgo (A)</button>
              </div>
            </header>

            <div className="intec-sep-grid">
              <div className="intec-sep-controls">
                {sepMode === 'fraction' ? (
                  <label className="intec-field">
                    <span>Proporción invertida en el Portafolio Tangente (y): <b>{Math.round(riskyFractionPct)} %</b></span>
                    <input type="range" min="0" max="150" step="5" value={riskyFractionPct}
                      aria-label="Porcentaje en el portafolio riesgoso"
                      onChange={e => setRiskyFractionPct(Number(e.target.value))} />
                    <div className="intec-range-marks">
                      <span>0 % (100 % en Rf)</span>
                      <span>100 % (Tangente T)</span>
                      <span>150 % (Apalancado)</span>
                    </div>
                  </label>
                ) : (
                  <label className="intec-field">
                    <span>Coeficiente de aversión al riesgo (A): <b>{fmtNum(riskAversion, 1)}</b></span>
                    <input type="range" min="1" max="12" step="0.5" value={riskAversion}
                      aria-label="Coeficiente de aversión al riesgo"
                      onChange={e => setRiskAversion(Number(e.target.value))} />
                    <div className="intec-range-marks">
                      <span>1,0 (Agresivo)</span>
                      <span>4,0 (Moderado)</span>
                      <span>12,0 (Conservador)</span>
                    </div>
                    <small>
                      Asignación óptima teórica: y* = (E(R_T) − R_f) / (A·σ_T²) = <b>{fmtPct(separation.optimalY, 1)}</b>
                      {separation.optimalY > 1.5 ? ' (limitado a 150 % en el gráfico)' : ''}.
                    </small>
                  </label>
                )}

                <div className="intec-sep-kpis">
                  <div>
                    <small>{separation.isLeveraged ? 'Préstamo a tasa Rf' : 'Activo Libre de Riesgo (Rf)'}</small>
                    <strong className={separation.isLeveraged ? 'down' : ''}>{fmtPct(separation.rfWeight, 1)}</strong>
                    <em>{fmtMoney(separation.rfWeight * capital)}</em>
                  </div>
                  <div>
                    <small>Portafolio Tangente (T)</small>
                    <strong className="up">{fmtPct(separation.y, 1)}</strong>
                    <em>{fmtMoney(separation.y * capital)}</em>
                  </div>
                  <div>
                    <small>Retorno / Riesgo Combinado (C)</small>
                    <strong>{fmtPct(separation.ret, 2, true)}</strong>
                    <em>σ = {fmtPct(separation.vol, 2)} · Sharpe = {fmtNum(separation.sharpe, 2)}</em>
                  </div>
                </div>

                <div className="intec-interpretation" style={{ marginBottom: 0 }}>
                  <b>Teorema de Separación en acción:</b>{' '}
                  {separation.isLeveraged
                    ? `Al invertir ${fmtPct(separation.y, 0)} en el portafolio tangente, el inversor se apalanca tomando prestado ${fmtMoney(Math.abs(separation.rfWeight) * capital)} a tasa Rf (${fmtPct(frontier.rf, 2)}).`
                    : separation.isLending
                      ? `El inversor coloca ${fmtMoney(separation.rfWeight * capital)} en el activo libre de riesgo (${fmtPct(frontier.rf, 2)}) y ${fmtMoney(separation.y * capital)} en el portafolio tangente.`
                      : 'El inversor coloca el 100 % de su capital exactamente en el Portafolio Tangente.'}{' '}
                  Observa que el <b>Ratio de Sharpe ({fmtNum(separation.sharpe, 2)})</b> es idéntico en cualquier punto de la CAL.
                </div>
              </div>

              <div className="intec-sep-bars">
                <h3>Pesos efectivos (y · w_T) vs. proporción interna en T (invariante)</h3>
                <div className="intec-rc-list">
                  <div className="intec-rc-item">
                    <div className="intec-rc-head">
                      <span><i className="intec-dot" style={{ background: 'var(--amber)' }} /><b>Activo Libre de Riesgo (Rf)</b></span>
                      <small><b>{fmtPct(separation.rfWeight, 1)}</b> ({fmtMoney(separation.rfWeight * capital)})</small>
                    </div>
                    <div className="intec-rc-track">
                      <span style={{ width: `${Math.min(100, Math.abs(separation.rfWeight) * 100)}%`, background: separation.isLeveraged ? 'var(--red)' : 'var(--amber)' }} />
                    </div>
                  </div>
                  {frontier.tickers.map((tk, i) => {
                    const relW = activeTangency.weights[i];
                    const effW = separation.assetWeights[i];
                    return (
                      <div key={tk} className="intec-rc-item">
                        <div className="intec-rc-head">
                          <span><i className="intec-dot" style={{ background: COLORS[i % COLORS.length] }} /><b>{tk}</b></span>
                          <small>
                            Total <b>{fmtPct(effW, 1)}</b> · Dentro de T: {fmtPct(relW, 1)}
                          </small>
                        </div>
                        <div className="intec-rc-track">
                          <span style={{ width: `${Math.min(100, Math.abs(effW) * 100)}%`, background: effW < 0 ? 'var(--red)' : COLORS[i % COLORS.length] }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Panel 3: Tabla comparativa de carteras óptimas */}
        <section className="simple-panel" aria-label="Tema III: Comparativa de portafolios óptimos">
          <header className="intec-panel-head">
            <div>
              <span className="intec-unit-tag">Tema III · Comparativa</span>
              <h2>3. Pesos y métricas de los portafolios clave</h2>
              <p className="intec-sub">Haz clic en cualquier fila para resaltarla en el gráfico. Los valores negativos en rojo representan posiciones en corto (ventas descubiertas).</p>
            </div>
          </header>

          <div className="intec-table-wrap">
            <table className="simple-table intec-table">
              <thead>
                <tr>
                  <th>Portafolio</th>
                  <th>Régimen</th>
                  <th>Retorno anual</th>
                  <th>Volatilidad</th>
                  <th>Sharpe</th>
                  {frontier.tickers.map(tk => <th key={tk}>{tk}</th>)}
                  <th>Acción</th>
                </tr>
              </thead>
              <tbody>
                {comparisonRows.map(r => (
                  <tr key={r.id} className={activeHighlight === r.id ? 'sel' : ''} onClick={() => setActiveHighlight(r.id)}>
                    <td><b>{r.label}</b></td>
                    <td><span className="intec-regime-tag">{r.tag}</span></td>
                    <td className={r.port.ret >= 0 ? 'up' : 'down'}>{fmtPct(r.port.ret, 2, true)}</td>
                    <td>{fmtPct(r.port.vol, 2)}</td>
                    <td><b>{fmtNum(r.port.sharpe, 2)}</b></td>
                    {r.port.weights.map((w, idx) => (
                      <td key={idx} className={w < -0.0005 ? 'down' : ''}>{fmtPct(w, 1)}</td>
                    ))}
                    <td>
                      {r.canApply ? (
                        <button type="button" className="intec-btn-mini"
                          onClick={e => { if(e && typeof e.stopPropagation === 'function') e.stopPropagation(); onApplyWeights(r.port.weights, r.label); }}>
                          Usar pesos
                        </button>
                      ) : <span style={{ color: 'var(--text-3)' }}>—</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </>
    );
  }

  // Gráfico SVG de la Recta del Mercado de Títulos (SML): Beta vs. Retorno Esperado/Observado con conectores de Alfa.
  const SmlChart = memo(function SmlChart({ capm, selectedTarget, onSelectTarget }){
    if(!capm?.ok) return null;
    const W = 740, H = 350, padL = 62, padR = 26, padT = 22, padB = 42;

    const allPoints = [
      ...capm.assets.map((a, i) => ({ id: a.ticker, label: a.ticker, beta: a.beta, ret: a.obsReturnAnn, capmRet: a.capmExpectedAnn, alpha: a.smlAlpha, color: COLORS[i % COLORS.length], isPortfolio: false })),
      { id: 'PORTAFOLIO', label: 'CARTERA', beta: capm.portfolio.beta, ret: capm.portfolio.obsReturnAnn, capmRet: capm.portfolio.capmExpectedAnn, alpha: capm.portfolio.smlAlpha, color: 'var(--text-0)', isPortfolio: true },
    ];

    const betas = [0, 1, ...allPoints.map(p => p.beta)];
    const minB = Math.min(-0.15, Math.min(...betas) - 0.18);
    const maxB = Math.max(1.5, Math.max(...betas) + 0.2);
    const bSpan = (maxB - minB) || 1;

    const smlY = b => capm.rf + b * capm.erp;
    const rets = [capm.rf, capm.benchmark.expectedReturnAnn, smlY(minB), smlY(maxB), ...allPoints.map(p => p.ret)];
    const minRRaw = Math.min(...rets);
    const maxRRaw = Math.max(...rets);
    const rSpan = (maxRRaw - minRRaw) || 0.1;
    const minR = minRRaw - rSpan * 0.14;
    const maxR = maxRRaw + rSpan * 0.14;
    const rRange = (maxR - minR) || 0.1;

    const sx = b => padL + ((b - minB) / bSpan) * (W - padL - padR);
    const sy = r => padT + (1 - (r - minR) / rRange) * (H - padT - padB);

    const xTicks = [0, 0.25, 0.5, 0.75, 1].map(f => minB + f * bSpan);
    const yTicks = [0, 0.25, 0.5, 0.75, 1].map(f => minR + f * rRange);

    return (
      <figure className="intec-chart intec-frontier-svg">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Recta del Mercado de Títulos (SML) mostrando Beta frente a retorno esperado y alfa">
          {yTicks.map((v, i) => (
            <g key={'y' + i}>
              <line x1={padL} x2={W - padR} y1={sy(v)} y2={sy(v)} stroke="var(--border)" strokeWidth="1" />
              <text x={padL - 8} y={sy(v) + 4} textAnchor="end" fontSize="11" fill="var(--text-2)">{fmtPct(v, 1)}</text>
            </g>
          ))}
          {xTicks.map((v, i) => (
            <g key={'x' + i}>
              <line x1={sx(v)} x2={sx(v)} y1={padT} y2={H - padB} stroke="var(--border)" strokeDasharray="3 3" strokeWidth="1" />
              <text x={sx(v)} y={H - padB + 16} textAnchor="middle" fontSize="11" fill="var(--text-2)">{fmtNum(v, 2)}</text>
            </g>
          ))}

          {/* Referencias β = 0 y β = 1 */}
          <line x1={sx(0)} x2={sx(0)} y1={padT} y2={H - padB} stroke="var(--text-3)" strokeWidth="1.2" />
          <line x1={sx(1)} x2={sx(1)} y1={padT} y2={H - padB} stroke="var(--amber)" strokeDasharray="4 4" strokeWidth="1.2" opacity="0.65" />

          {/* Recta SML */}
          <line x1={sx(minB)} y1={sy(smlY(minB))} x2={sx(maxB)} y2={sy(smlY(maxB))}
            stroke="var(--amber)" strokeWidth="2.8" />

          {/* Punto Rf (β = 0) y Mercado M (β = 1) */}
          <circle cx={sx(0)} cy={sy(capm.rf)} r="4.5" fill="var(--amber)" stroke="var(--bg-1)" strokeWidth="1.5" />
          <text x={sx(0) + 7} y={sy(capm.rf) - 7} fontSize="10.5" fontWeight="700" fill="var(--amber)">Rf</text>

          <rect x={sx(1) - 5} y={sy(capm.benchmark.expectedReturnAnn) - 5} width="10" height="10"
            fill="var(--amber)" stroke="var(--bg-1)" strokeWidth="1.6" />
          <text x={sx(1) + 8} y={sy(capm.benchmark.expectedReturnAnn) + 4} fontSize="10.5" fontWeight="700" fill="var(--amber)">
            M ({capm.benchmark.ticker})
          </text>

          {/* Conectores verticales de Alfa y puntos de cada activo + portafolio */}
          {allPoints.map(pt => {
            const isSel = selectedTarget === pt.id;
            const alphaColor = pt.alpha >= 0 ? 'var(--green)' : 'var(--red)';
            return (
              <g key={pt.id} style={{ cursor: 'pointer' }} onClick={() => onSelectTarget(pt.id)}>
                <line x1={sx(pt.beta)} y1={sy(pt.capmRet)} x2={sx(pt.beta)} y2={sy(pt.ret)}
                  stroke={alphaColor} strokeWidth={isSel ? 2.4 : 1.5} strokeDasharray="3 2" opacity="0.85" />
                {isSel && <circle cx={sx(pt.beta)} cy={sy(pt.ret)} r="11" fill="none" stroke="var(--accent)" strokeWidth="2" strokeDasharray="3 2" />}
                <circle cx={sx(pt.beta)} cy={sy(pt.ret)} r={pt.isPortfolio ? 7 : 5.5}
                  fill={pt.color} stroke={pt.isPortfolio ? 'var(--accent)' : 'var(--bg-1)'} strokeWidth={pt.isPortfolio ? 2.4 : 1.6} />
                <text x={sx(pt.beta) + 8} y={sy(pt.ret) - 4} fontSize="11" fontWeight="700" fill={pt.isPortfolio ? 'var(--text-0)' : 'var(--text-1)'}>
                  {pt.label}
                </text>
              </g>
            );
          })}

          <text x={(padL + W - padR) / 2} y={H - 6} textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--text-1)">
            Coeficiente Beta (β) — Riesgo Sistemático
          </text>
          <text x="16" y={(padT + H - padB) / 2} textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--text-1)"
            transform={`rotate(-90 16 ${(padT + H - padB) / 2})`}>
            Retorno Anual E(R)
          </text>
        </svg>
        <figcaption className="intec-legend">
          <span><i style={{ background: 'var(--amber)' }} />Recta SML de equilibrio CAPM</span>
          <span><i style={{ background: 'var(--green)' }} />Alfa &gt; 0 (Infravalorado: arriba de la SML)</span>
          <span><i style={{ background: 'var(--red)' }} />Alfa &lt; 0 (Sobrevalorado: debajo de la SML)</span>
          <span><i style={{ background: 'var(--text-0)' }} />Mi Cartera actual</span>
        </figcaption>
      </figure>
    );
  });

  // Gráfico SVG de la Línea Característica de Títulos (SCL): dispersión de retornos en exceso vs. mercado + recta OLS.
  const SclRegressionChart = memo(function SclRegressionChart({ target, benchmarkTicker, freqShort }){
    if(!target?.scatter?.length) return null;
    const W = 540, H = 280, padL = 54, padR = 18, padT = 16, padB = 38;
    const xs = target.scatter.map(p => p.x);
    const ys = target.scatter.map(p => p.y);
    const minX = Math.min(...xs, -0.02);
    const maxX = Math.max(...xs, 0.02);
    const xPad = ((maxX - minX) || 0.04) * 0.08;
    const x0 = minX - xPad, x1 = maxX + xPad;

    const regY = x => target.alphaPer + target.beta * x;
    const minY = Math.min(...ys, regY(x0), regY(x1), -0.02);
    const maxY = Math.max(...ys, regY(x0), regY(x1), 0.02);
    const yPad = ((maxY - minY) || 0.04) * 0.1;
    const y0 = minY - yPad, y1 = maxY + yPad;

    const sx = v => padL + ((v - x0) / ((x1 - x0) || 1)) * (W - padL - padR);
    const sy = v => padT + (1 - (v - y0) / ((y1 - y0) || 1)) * (H - padT - padB);

    return (
      <figure className="intec-chart">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Regresión SCL de ${target.ticker} frente a ${benchmarkTicker}`}>
          {/* Ejes en 0 */}
          <line x1={padL} x2={W - padR} y1={sy(0)} y2={sy(0)} stroke="var(--border)" strokeWidth="1.2" />
          <line x1={sx(0)} x2={sx(0)} y1={padT} y2={H - padB} stroke="var(--border)" strokeWidth="1.2" />

          {/* Nube de observaciones periódicas */}
          {target.scatter.map((pt, idx) => (
            <circle key={idx} cx={sx(pt.x)} cy={sy(pt.y)} r="2.6" fill="var(--accent)" opacity="0.52" />
          ))}

          {/* Recta de regresión OLS (pendiente = Beta) */}
          <line x1={sx(x0)} y1={sy(regY(x0))} x2={sx(x1)} y2={sy(regY(x1))}
            stroke="var(--green)" strokeWidth="2.6" />

          {/* Etiquetas extremas */}
          <text x={padL} y={H - padB + 15} fontSize="10.5" fill="var(--text-2)">{fmtPct(x0, 1)}</text>
          <text x={W - padR} y={H - padB + 15} textAnchor="end" fontSize="10.5" fill="var(--text-2)">{fmtPct(x1, 1)}</text>
          <text x={padL - 6} y={padT + 10} textAnchor="end" fontSize="10.5" fill="var(--text-2)">{fmtPct(y1, 1)}</text>
          <text x={padL - 6} y={H - padB} textAnchor="end" fontSize="10.5" fill="var(--text-2)">{fmtPct(y0, 1)}</text>

          <text x={(padL + W - padR) / 2} y={H - 5} textAnchor="middle" fontSize="11.5" fontWeight="600" fill="var(--text-1)">
            Exceso de retorno de {benchmarkTicker} ({freqShort})
          </text>
          <text x="14" y={(padT + H - padB) / 2} textAnchor="middle" fontSize="11.5" fontWeight="600" fill="var(--text-1)"
            transform={`rotate(-90 14 ${(padT + H - padB) / 2})`}>
            Exceso {target.ticker}
          </text>
        </svg>
      </figure>
    );
  });

  // Sección completa del Tema IV: CAPM, CML, SML, Regresión Beta y Costo de Capital (Ke / WACC).
  function Tema4Section({
    dataset, benchmarkTicker, benchmarkData, benchmarkLoading, onChangeBenchmark,
    loading, riskFreePct, setRiskFreePct, rawWeights, freqShort,
    onLoadDefault, onGoSetup, notify,
  }){
    const cc = capmCore();
    const [useCustomMkt, setUseCustomMkt] = useState(false);
    const [customMktRetPct, setCustomMktRetPct] = useState(10);
    const [selectedTarget, setSelectedTarget] = useState('PORTAFOLIO');
    const [showFormulas4, setShowFormulas4] = useState(false);

    // Calculadora de Costo de Capital (Tema 4.7)
    const [keBetaSource, setKeBetaSource] = useState('PORTAFOLIO');
    const [keUseBlume, setKeUseBlume] = useState(false);
    const [keCustomBeta, setKeCustomBeta] = useState(1.0);
    const [countryRiskPct, setCountryRiskPct] = useState(0);
    const [debtWeightPct, setDebtWeightPct] = useState(30);
    const [debtCostPct, setDebtCostPct] = useState(7.5);
    const [taxRatePct, setTaxRatePct] = useState(27); // Tasa ISR corporativa estándar en RD (27 %)

    const capm = useMemo(() => {
      if(!dataset?.ok || !benchmarkData?.ok || !cc) return null;
      return cc.computeCapmAnalysis(dataset, benchmarkData, rawWeights.map(w => (Number(w) || 0) / 100), {
        riskFreePct,
        useCustomMarketReturn: useCustomMkt,
        customMarketReturnPct: customMktRetPct,
      });
    }, [dataset, benchmarkData, rawWeights, riskFreePct, useCustomMkt, customMktRetPct, cc]);

    const activeRegTarget = useMemo(() => {
      if(!capm?.ok) return null;
      if(selectedTarget === 'PORTAFOLIO') return capm.portfolio;
      return capm.assets.find(a => a.ticker === selectedTarget) || capm.portfolio;
    }, [capm, selectedTarget]);

    const effectiveKeBeta = useMemo(() => {
      if(keBetaSource === 'CUSTOM' || !capm?.ok) return Number(keCustomBeta) || 0;
      const item = keBetaSource === 'PORTAFOLIO'
        ? capm.portfolio
        : capm.assets.find(a => a.ticker === keBetaSource);
      if(!item) return Number(keCustomBeta) || 1;
      return keUseBlume ? item.blumeBeta : item.beta;
    }, [keBetaSource, keUseBlume, keCustomBeta, capm]);

    const effectiveMktRetPct = capm?.ok ? capm.benchmark.expectedReturnAnn * 100 : customMktRetPct;

    const costOfCapital = useMemo(() => {
      if(!cc) return null;
      return cc.computeCostOfCapital({
        riskFreePct,
        beta: effectiveKeBeta,
        marketReturnPct: effectiveMktRetPct,
        countryRiskPct,
        debtWeightPct,
        debtCostPct,
        taxRatePct,
      });
    }, [cc, riskFreePct, effectiveKeBeta, effectiveMktRetPct, countryRiskPct, debtWeightPct, debtCostPct, taxRatePct]);

    if(!dataset?.ok){
      return (
        <section className="simple-panel intec-upcoming" aria-label="Tema IV: CAPM">
          <span className="intec-unit-tag">Tema IV · Semanas 7–8</span>
          <h2>Modelo de Equilibrio CAPM, CML, SML y Costo de Capital</h2>
          <p className="intec-sub">Primero carga una cartera de activos para estimar sus coeficientes Beta frente al índice de mercado, graficar la SML y calcular el Costo de Capital (Ke).</p>
          <div className="intec-launch-row" style={{ marginTop: 16 }}>
            <button type="button" className="simple-play" disabled={loading} onClick={onLoadDefault}>
              {loading ? 'Descargando datos…' : 'Cargar cartera seleccionada y calcular CAPM'}
            </button>
            <button type="button" className="intec-btn-ghost" onClick={onGoSetup}>Elegir activos en Temas I–II</button>
          </div>
        </section>
      );
    }

    const handleExportTema4 = () => {
      if(!capm?.ok) return;
      const csv = cc.exportTema4Csv(capm, costOfCapital);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `INTEC_LIF305_Tema4_CAPM_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      if(notify) notify({ type: 'success', title: 'CSV Tema IV descargado', message: 'Incluye tabla CAPM/SML, regresión Beta, descomposición de riesgo y Ke/WACC.' });
    };

    const statusBadge = st => (
      st === 'undervalued'
        ? <span className="intec-status-tag up">Infravalorado</span>
        : st === 'overvalued'
          ? <span className="intec-status-tag down">Sobrevalorado</span>
          : <span className="intec-status-tag">En equilibrio</span>
    );

    return (
      <>
        {/* Panel 1: SML y Equilibrio CAPM */}
        <section className="simple-panel" aria-label="Tema IV: Recta del Mercado de Títulos SML">
          <header className="intec-panel-head">
            <div>
              <span className="intec-unit-tag">Temas 4.1 – 4.5 · Modelo CAPM y Equilibrio</span>
              <h2>1. Recta del Mercado de Títulos (SML) y Coeficiente Beta</h2>
              <p className="intec-sub">Relaciona el riesgo sistemático (β) de cada activo con el retorno exigido en equilibrio: E(R_i) = R_f + β_i [E(R_m) − R_f].</p>
            </div>
            <div className="intec-weight-actions">
              <button type="button" className="intec-btn-ghost" aria-expanded={showFormulas4} onClick={() => setShowFormulas4(v => !v)}>
                {showFormulas4 ? 'Ocultar supuestos y fórmulas' : 'ⓘ Supuestos y fórmulas'}
              </button>
              {capm?.ok && <button type="button" className="intec-btn-ghost" onClick={handleExportTema4}>Exportar CSV Tema IV</button>}
            </div>
          </header>

          {showFormulas4 && (
            <div className="intec-formulas">
              <div><b>Supuestos del CAPM (Tema 4.1):</b> inversores racionales aversos al riesgo (media-varianza), expectativas homogéneas, mercados sin fricciones ni impuestos, activos divisibles y posibilidad de prestar/pedir prestado a tasa libre de riesgo R_f.</div>
              <div><b>Relación de equilibrio SML (Tema 4.4–4.5):</b> E(R_i) = R_f + β_i (E(R_m) − R_f), con β_i = Cov(r_i, r_m) / Var(r_m). La Beta de un portafolio es lineal: β_p = ∑ w_i β_i.</div>
              <div><b>Descomposición de varianza:</b> σ_i² = β_i² σ_m² (sistemático, no diversificable) + σ_ε² (idiosincrático, diversificable). El R² mide la fracción de riesgo sistemático.</div>
              <div><b>Variantes del CAPM (Tema 4.6):</b> Beta ajustada de Blume (β_adj = ⅔ β + ⅓, reversión hacia 1), CAPM Cero-Beta de Black (sin activo libre de riesgo) y modelos multifactoriales (Fama-French 3/5 factores, APT).</div>
            </div>
          )}

          {/* Barra de controles: índice de mercado, Rf y E(Rm) */}
          <div className="intec-frontier-toolbar">
            <div className="intec-field">
              <span>Índice de mercado (Benchmark Rm)</span>
              <div className="simple-switch intec-pill-group" role="group" aria-label="Índice de mercado CAPM">
                {cc.BENCHMARKS.map(b => (
                  <button key={b.id} type="button" disabled={benchmarkLoading}
                    aria-pressed={benchmarkTicker === b.id}
                    onClick={() => onChangeBenchmark(b.id)}>
                    {b.id}
                  </button>
                ))}
              </div>
            </div>

            <label className="intec-field intec-rf-inline">
              <span>Tasa libre de riesgo Rf (% anual)</span>
              <input type="number" min="0" max="25" step="0.25" value={riskFreePct}
                aria-label="Tasa libre de riesgo Tema IV"
                onChange={e => setRiskFreePct(Math.max(0, Math.min(25, Number(e.target.value) || 0)))} />
            </label>

            <div className="intec-field">
              <span>Retorno esperado del mercado E(Rm)</span>
              <div className="intec-mkt-ret-row">
                <div className="simple-switch intec-pill-group" role="group" aria-label="Origen de E(Rm)">
                  <button type="button" aria-pressed={!useCustomMkt} onClick={() => setUseCustomMkt(false)}>
                    Histórico ({capm?.ok ? fmtPct(capm.benchmark.histReturnAnn, 1) : '—'})
                  </button>
                  <button type="button" aria-pressed={useCustomMkt} onClick={() => setUseCustomMkt(true)}>
                    Supuesto manual
                  </button>
                </div>
                {useCustomMkt && (
                  <input type="number" min="-20" max="40" step="0.5" value={customMktRetPct}
                    aria-label="Retorno esperado manual del mercado"
                    className="intec-mini-num"
                    onChange={e => setCustomMktRetPct(Number(e.target.value) || 0)} />
                )}
              </div>
            </div>
          </div>

          {benchmarkLoading && <p className="intec-note">Cargando índice de mercado {benchmarkTicker}…</p>}
          {!benchmarkLoading && !capm?.ok && (
            <p className="intec-error" role="alert">
              {benchmarkData?.error || `No se pudo alinear el índice ${benchmarkTicker} con la cartera. Prueba otro benchmark.`}
            </p>
          )}

          {capm?.ok && (
            <>
              <div className="intec-kpis">
                <div>
                  <small>Beta del Portafolio (βp)</small>
                  <strong>{fmtNum(capm.portfolio.beta, 2)}</strong>
                  <em>∑ wᵢβᵢ = {fmtNum(capm.portfolio.weightedBetaSum, 2)} · Blume: {fmtNum(capm.portfolio.blumeBeta, 2)}</em>
                </div>
                <div>
                  <small>E(R) CAPM del Portafolio</small>
                  <strong className={capm.portfolio.capmExpectedAnn >= 0 ? 'up' : 'down'}>
                    {fmtPct(capm.portfolio.capmExpectedAnn, 2, true)}
                  </strong>
                  <em>Observado: {fmtPct(capm.portfolio.obsReturnAnn, 2, true)} · Alfa: {fmtPct(capm.portfolio.smlAlpha, 2, true)}</em>
                </div>
                <div>
                  <small>Prima de Mercado (ERP)</small>
                  <strong>{fmtPct(capm.erp, 2, true)}</strong>
                  <em>E(Rm) {fmtPct(capm.benchmark.expectedReturnAnn, 1)} − Rf {fmtPct(capm.rf, 1)} · CML Sharpe {fmtNum(capm.cmlSlope, 2)}</em>
                </div>
                <div>
                  <small>Riesgo Sistemático (R²)</small>
                  <strong>{fmtPct(capm.portfolio.systematicShare, 1)}</strong>
                  <em>Idiosincrático diversificable: {fmtPct(capm.portfolio.idiosyncraticShare, 1)}</em>
                </div>
              </div>

              <SmlChart capm={capm} selectedTarget={selectedTarget} onSelectTarget={setSelectedTarget} />

              {/* Cuadro comparativo CML vs SML (Tema 4.3 vs 4.4) */}
              <div className="intec-cml-sml">
                <div>
                  <span className="intec-unit-tag">Tema 4.3 · CML</span>
                  <strong>Recta del Mercado de Capitales (CML)</strong>
                  <p>Mide el <b>riesgo total (σ)</b>. Pendiente = Sharpe del mercado (<b>{fmtNum(capm.cmlSlope, 2)}</b> con σ_m = {fmtPct(capm.benchmark.volAnn, 1)}). Sólo los <b>portafolios eficientes</b> (combinaciones de R_f y M) se ubican sobre la CML.</p>
                </div>
                <div>
                  <span className="intec-unit-tag">Tema 4.4 · SML</span>
                  <strong>Recta del Mercado de Títulos (SML)</strong>
                  <p>Mide el <b>riesgo sistemático (β)</b>. Pendiente = prima de mercado ERP (<b>{fmtPct(capm.erp, 2)}</b>). Aplica a <b>cualquier activo individual o cartera</b>; estar encima de la SML implica alfa positivo (infravaloración).</p>
                </div>
              </div>
            </>
          )}
        </section>

        {/* Panel 2: Regresión SCL y Descomposición de Riesgo Sistemático vs No Sistemático */}
        {capm?.ok && activeRegTarget && (
          <section className="simple-panel" aria-label="Tema IV: Regresión Beta y Riesgo Sistemático">
            <header className="intec-panel-head">
              <div>
                <span className="intec-unit-tag">Temas 4.5 – 4.6 · Regresión Característica (SCL) y Variantes</span>
                <h2>2. Estimación de Beta (OLS) y Riesgo Sistemático vs. Idiosincrático</h2>
                <p className="intec-sub">Selecciona un activo o el portafolio para inspeccionar su regresión lineal frente a {capm.benchmark.ticker} y qué fracción de su varianza proviene del mercado.</p>
              </div>
            </header>

            <div className="intec-toggle-row" role="group" aria-label="Activo para regresión SCL" style={{ marginBottom: 14 }}>
              <button type="button" className="intec-toggle-chip"
                aria-pressed={selectedTarget === 'PORTAFOLIO'}
                onClick={() => setSelectedTarget('PORTAFOLIO')}>
                PORTAFOLIO (β={fmtNum(capm.portfolio.beta, 2)})
              </button>
              {capm.assets.map(a => (
                <button key={a.ticker} type="button" className="intec-toggle-chip"
                  aria-pressed={selectedTarget === a.ticker}
                  onClick={() => setSelectedTarget(a.ticker)}>
                  {a.ticker} (β={fmtNum(a.beta, 2)})
                </button>
              ))}
            </div>

            <div className="intec-two-col">
              <div className="intec-subblock" style={{ marginTop: 0 }}>
                <h3>Recta característica (SCL): {activeRegTarget.ticker} vs. {capm.benchmark.ticker}</h3>
                <SclRegressionChart target={activeRegTarget} benchmarkTicker={capm.benchmark.ticker} freqShort={freqShort} />
                <p className="intec-note">
                  Ecuación estimada ({activeRegTarget.obs} obs.): <b>r − Rf = {fmtPct(activeRegTarget.alphaPer, 3, true)} + {fmtNum(activeRegTarget.beta, 3)}·(r_m − Rf)</b> ·
                  R² = <b>{fmtPct(activeRegTarget.rSquared, 1)}</b> · t(β) = <b>{fmtNum(activeRegTarget.tBeta, 2)}</b> · Beta Blume = <b>{fmtNum(activeRegTarget.blumeBeta, 2)}</b>.
                </p>
              </div>

              <div className="intec-subblock" style={{ marginTop: 0 }}>
                <h3>Descomposición de la varianza: Sistemático (R²) vs. Diversificable</h3>
                <p className="intec-note" style={{ marginTop: 0, marginBottom: 10 }}>
                  Al combinar varios activos en un portafolio, el riesgo no sistemático (idiosincrático) se diversifica y la proporción de riesgo sistemático (R²) suele subir.
                </p>
                <div className="intec-rc-list">
                  {[...capm.assets, capm.portfolio].map((item, idx) => {
                    const sysPct = item.systematicShare * 100;
                    const idioPct = item.idiosyncraticShare * 100;
                    const isPort = item.ticker === 'PORTAFOLIO';
                    return (
                      <div key={item.ticker} className={'intec-rc-item' + (isPort ? ' port-highlight' : '')}>
                        <div className="intec-rc-head">
                          <span>
                            {!isPort && <i className="intec-dot" style={{ background: COLORS[idx % COLORS.length] }} />}
                            <b>{item.ticker}</b> (β = {fmtNum(item.beta, 2)})
                          </span>
                          <small>Sistemático <b>{fmtPct(item.systematicShare, 1)}</b> · Idiosincrático {fmtPct(item.idiosyncraticShare, 1)}</small>
                        </div>
                        <div className="intec-stacked-bar" title={`Sistemático ${fmtPct(item.systematicShare, 1)} / Idiosincrático ${fmtPct(item.idiosyncraticShare, 1)}`}>
                          <span style={{ width: `${sysPct}%`, background: 'var(--accent)' }} />
                          <span style={{ width: `${idioPct}%`, background: 'var(--amber)' }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Tabla CAPM completa */}
            <div className="intec-table-wrap">
              <table className="simple-table intec-table">
                <thead>
                  <tr>
                    <th>Activo</th>
                    <th>Peso</th>
                    <th>Beta (β)</th>
                    <th title="Beta ajustada de Blume: (2/3)β + (1/3)">Beta Blume</th>
                    <th title="Estadístico t de significancia de Beta">t(β)</th>
                    <th>R² (Sist.)</th>
                    <th>Ret. Obs.</th>
                    <th>E(R) CAPM</th>
                    <th>Alfa SML</th>
                    <th>Estado SML</th>
                    <th>Costo Capital</th>
                  </tr>
                </thead>
                <tbody>
                  {capm.assets.map((a, i) => (
                    <tr key={a.ticker} className={selectedTarget === a.ticker ? 'sel' : ''} onClick={() => setSelectedTarget(a.ticker)}>
                      <td className="tk"><i className="intec-dot" style={{ background: COLORS[i % COLORS.length] }} /><b>{a.ticker}</b></td>
                      <td>{fmtPct(a.weight, 1)}</td>
                      <td><b>{fmtNum(a.beta, 2)}</b></td>
                      <td>{fmtNum(a.blumeBeta, 2)}</td>
                      <td>{fmtNum(a.tBeta, 1)}</td>
                      <td>{fmtPct(a.rSquared, 1)}</td>
                      <td className={a.obsReturnAnn >= 0 ? 'up' : 'down'}>{fmtPct(a.obsReturnAnn, 2, true)}</td>
                      <td>{fmtPct(a.capmExpectedAnn, 2, true)}</td>
                      <td className={a.smlAlpha >= 0 ? 'up' : 'down'}><b>{fmtPct(a.smlAlpha, 2, true)}</b></td>
                      <td>{statusBadge(a.status)}</td>
                      <td>
                        <button type="button" className="intec-btn-mini"
                          onClick={e => { if(e && typeof e.stopPropagation === 'function') e.stopPropagation(); setKeBetaSource(a.ticker); }}>
                          Usar en Ke
                        </button>
                      </td>
                    </tr>
                  ))}
                  <tr className={'intec-summary-row' + (selectedTarget === 'PORTAFOLIO' ? ' sel' : '')} onClick={() => setSelectedTarget('PORTAFOLIO')}>
                    <td className="tk"><b>PORTAFOLIO</b></td>
                    <td>100,0 %</td>
                    <td><b>{fmtNum(capm.portfolio.beta, 2)}</b></td>
                    <td>{fmtNum(capm.portfolio.blumeBeta, 2)}</td>
                    <td>{fmtNum(capm.portfolio.tBeta, 1)}</td>
                    <td>{fmtPct(capm.portfolio.rSquared, 1)}</td>
                    <td className={capm.portfolio.obsReturnAnn >= 0 ? 'up' : 'down'}>{fmtPct(capm.portfolio.obsReturnAnn, 2, true)}</td>
                    <td>{fmtPct(capm.portfolio.capmExpectedAnn, 2, true)}</td>
                    <td className={capm.portfolio.smlAlpha >= 0 ? 'up' : 'down'}><b>{fmtPct(capm.portfolio.smlAlpha, 2, true)}</b></td>
                    <td>{statusBadge(capm.portfolio.status)}</td>
                    <td>
                      <button type="button" className="intec-btn-mini"
                        onClick={e => { if(e && typeof e.stopPropagation === 'function') e.stopPropagation(); setKeBetaSource('PORTAFOLIO'); }}>
                        Usar en Ke
                      </button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Panel 3: Calculadora de Costo del Capital (Ke) y WACC (Tema 4.7) */}
        {capm?.ok && costOfCapital && (
          <section className="simple-panel" aria-label="Tema IV: Costo del Capital y CAPM">
            <header className="intec-panel-head">
              <div>
                <span className="intec-unit-tag">Tema 4.7 · El Costo del Capital y CAPM</span>
                <h2>3. Calculadora de Costo de Capital Propio (Ke) y WACC</h2>
                <p className="intec-sub">Aplica la Beta estimada para determinar la tasa mínima de rendimiento exigida por los accionistas (Ke) y el costo promedio ponderado de capital (WACC).</p>
              </div>
            </header>

            <div className="intec-controls-grid">
              <div className="intec-field">
                <span>Origen de la Beta (β)</span>
                <select aria-label="Origen de Beta para Ke" className="intec-select" value={keBetaSource}
                  onChange={e => setKeBetaSource(e.target.value)}>
                  <option value="PORTAFOLIO">PORTAFOLIO (β = {fmtNum(capm.portfolio.beta, 2)})</option>
                  {capm.assets.map(a => (
                    <option key={a.ticker} value={a.ticker}>{a.ticker} (β = {fmtNum(a.beta, 2)})</option>
                  ))}
                  <option value="CUSTOM">Ingresar Beta manual…</option>
                </select>
              </div>

              {keBetaSource === 'CUSTOM' ? (
                <label className="intec-field">
                  <span>Beta manual (β)</span>
                  <input type="number" min="-2" max="5" step="0.05" value={keCustomBeta}
                    aria-label="Beta manual para Ke"
                    onChange={e => setKeCustomBeta(Number(e.target.value) || 0)} />
                </label>
              ) : (
                <div className="intec-field">
                  <span>Tipo de Beta</span>
                  <div className="simple-switch intec-pill-group" role="group" aria-label="Tipo de Beta para Ke">
                    <button type="button" aria-pressed={!keUseBlume} onClick={() => setKeUseBlume(false)}>Histórica</button>
                    <button type="button" aria-pressed={keUseBlume} onClick={() => setKeUseBlume(true)}>Blume</button>
                  </div>
                </div>
              )}

              <label className="intec-field">
                <span>Prima riesgo país CRP (%)</span>
                <input type="number" min="0" max="20" step="0.25" value={countryRiskPct}
                  aria-label="Prima de riesgo país"
                  onChange={e => setCountryRiskPct(Math.max(0, Number(e.target.value) || 0))} />
                <small>Opcional (0 % para EE. UU.; ej. 2–3 % mercados emergentes)</small>
              </label>

              <label className="intec-field">
                <span>Peso de Deuda D/(D+E) (%)</span>
                <input type="number" min="0" max="95" step="5" value={debtWeightPct}
                  aria-label="Peso de deuda en WACC"
                  onChange={e => setDebtWeightPct(Math.max(0, Math.min(95, Number(e.target.value) || 0)))} />
              </label>

              <label className="intec-field">
                <span>Costo de la Deuda Kd (% anual)</span>
                <input type="number" min="0" max="30" step="0.25" value={debtCostPct}
                  aria-label="Costo de deuda Kd"
                  onChange={e => setDebtCostPct(Math.max(0, Number(e.target.value) || 0))} />
              </label>

              <label className="intec-field">
                <span>Tasa impositiva corporativa T (%)</span>
                <input type="number" min="0" max="50" step="1" value={taxRatePct}
                  aria-label="Tasa impositiva T"
                  onChange={e => setTaxRatePct(Math.max(0, Math.min(50, Number(e.target.value) || 0)))} />
                <small>Referencia ISR República Dominicana: 27 %</small>
              </label>
            </div>

            <div className="intec-sep-kpis" style={{ marginBottom: 14 }}>
              <div>
                <small>Costo del Patrimonio (Ke)</small>
                <strong className="up">{fmtPct(costOfCapital.ke, 2)}</strong>
                <em>Rf ({fmtPct(costOfCapital.rf, 1)}) + {fmtNum(costOfCapital.beta, 2)} × {fmtPct(costOfCapital.erp, 1)}{costOfCapital.countryRisk > 0 ? ` + ${fmtPct(costOfCapital.countryRisk, 1)}` : ''}</em>
              </div>
              <div>
                <small>Costo Deuda neto de impuestos</small>
                <strong>{fmtPct(costOfCapital.afterTaxKd, 2)}</strong>
                <em>Kd {fmtPct(costOfCapital.kd, 1)} × (1 − {fmtPct(costOfCapital.taxRate, 0)})</em>
              </div>
              <div>
                <small>Costo de Capital (WACC)</small>
                <strong style={{ color: 'var(--accent)' }}>{fmtPct(costOfCapital.wacc, 2)}</strong>
                <em>{fmtPct(costOfCapital.equityWeight, 0)} Patrimonio + {fmtPct(costOfCapital.debtWeight, 0)} Deuda</em>
              </div>
            </div>

            <div className="intec-interpretation" style={{ marginBottom: 0 }}>
              <b>Aplicación empresarial (Tema 4.7):</b> Un proyecto o empresa con <b>β = {fmtNum(costOfCapital.beta, 2)}</b> debe generar al menos <b>{fmtPct(costOfCapital.ke, 2)}</b> anual para sus accionistas (Ke) y superar un <b>WACC de {fmtPct(costOfCapital.wacc, 2)}</b> para crear valor económico (VAN &gt; 0).
            </div>
          </section>
        )}
      </>
    );
  }

  // Gráfico SVG de evolución de cuenta del inversor con marcadores de aportes y retiros (Tema 5.1).
  const TwrrFlowChart = memo(function TwrrFlowChart({ twrr }){
    if(!twrr?.ok || !twrr.accountPath?.length || twrr.accountPath.length < 2) return null;
    const pts = twrr.accountPath;
    const W = 700, H = 220, padL = 62, padR = 16, padT = 16, padB = 28;
    const vals = pts.map(p => p.value);
    const minV = Math.min(...vals, twrr.initialCapital) * 0.96;
    const maxV = Math.max(...vals, twrr.initialCapital) * 1.04;
    const span = (maxV - minV) || 1;
    const sx = i => padL + (i / (pts.length - 1)) * (W - padL - padR);
    const sy = v => padT + (1 - (v - minV) / span) * (H - padT - padB);
    const path = pts.map((p, i) => (i ? 'L' : 'M') + sx(i).toFixed(1) + ',' + sy(p.value).toFixed(1)).join(' ');
    const area = path + ` L${sx(pts.length - 1).toFixed(1)},${(H - padB).toFixed(1)} L${sx(0).toFixed(1)},${(H - padB).toFixed(1)} Z`;
    const ticks = [minV, (minV + maxV) / 2, maxV];

    return (
      <figure className="intec-chart">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Evolución del saldo de la cuenta con aportes y retiros externos">
          {ticks.map((v, idx) => (
            <g key={idx}>
              <line x1={padL} x2={W - padR} y1={sy(v)} y2={sy(v)} stroke="var(--border)" strokeWidth="1" />
              <text x={padL - 8} y={sy(v) + 4} textAnchor="end" fontSize="10.5" fill="var(--text-2)">{fmtMoney(v)}</text>
            </g>
          ))}
          <path d={area} fill="var(--accent)" opacity="0.10" />
          <path d={path} fill="none" stroke="var(--accent)" strokeWidth="2.6" strokeLinejoin="round" />
          {pts.map((p, i) => {
            if(!p.flow) return null;
            const isInflow = p.flow > 0;
            return (
              <g key={i}>
                <line x1={sx(i)} x2={sx(i)} y1={padT} y2={H - padB} stroke={isInflow ? 'var(--green)' : 'var(--amber)'} strokeDasharray="3 3" strokeWidth="1.2" />
                <circle cx={sx(i)} cy={sy(p.value)} r="5.5" fill={isInflow ? 'var(--green)' : 'var(--amber)'} stroke="var(--bg-1)" strokeWidth="1.6" />
                <text x={sx(i) + 6} y={Math.max(padT + 12, sy(p.value) - 8)} fontSize="10" fontWeight="700" fill={isInflow ? 'var(--green)' : 'var(--amber)'}>
                  {isInflow ? '+' : '−'}{fmtMoney(Math.abs(p.flow))}
                </text>
              </g>
            );
          })}
          <text x={padL} y={H - 6} fontSize="10.5" fill="var(--text-2)">{fmtShortDate(pts[0].time)}</text>
          <text x={W - padR} y={H - 6} textAnchor="end" fontSize="10.5" fill="var(--text-2)">{fmtShortDate(pts[pts.length - 1].time)}</text>
        </svg>
      </figure>
    );
  });

  // Gráfico SVG doble de Monitoreo: Evolución en $ (Rebalanceo vs. Buy & Hold vs. Benchmark) + Drawdown %.
  const MonitoringChart = memo(function MonitoringChart({ monitoring }){
    if(!monitoring?.ok || !monitoring.times?.length || monitoring.times.length < 2) return null;
    const times = monitoring.times;
    const nPts = times.length;
    const W = 740, H1 = 230, H2 = 120, padL = 62, padR = 18, padT = 14, padB = 24;

    const allEq = [
      monitoring.capital,
      ...monitoring.rebalanced.values,
      ...monitoring.buyHold.values,
      ...(monitoring.benchmark ? monitoring.benchmark.values : []),
    ];
    const minEq = Math.min(...allEq) * 0.97;
    const maxEq = Math.max(...allEq) * 1.03;
    const eqSpan = (maxEq - minEq) || 1;
    const sx = i => padL + (i / (nPts - 1)) * (W - padL - padR);
    const sy1 = v => padT + (1 - (v - minEq) / eqSpan) * (H1 - padT - padB);
    const toPath1 = arr => arr.map((v, i) => (i ? 'L' : 'M') + sx(i).toFixed(1) + ',' + sy1(v).toFixed(1)).join(' ');
    const eqTicks = [minEq, monitoring.capital, maxEq].filter((v, idx, a) => a.findIndex(o => Math.abs(o - v) < eqSpan * 0.14) === idx);

    // Drawdown (%)
    const allDd = [
      0,
      ...monitoring.rebalanced.drawdown,
      ...monitoring.buyHold.drawdown,
      ...(monitoring.benchmark ? monitoring.benchmark.drawdown : []),
    ];
    const minDd = Math.min(-0.05, Math.min(...allDd) * 1.1);
    const sy2 = d => 10 + (1 - (d - minDd) / (0 - minDd || 0.05)) * (H2 - 34);
    const toPath2 = arr => arr.map((d, i) => (i ? 'L' : 'M') + sx(i).toFixed(1) + ',' + sy2(d).toFixed(1)).join(' ');
    const ddArea = toPath2(monitoring.rebalanced.drawdown) + ` L${sx(nPts - 1).toFixed(1)},${sy2(0).toFixed(1)} L${sx(0).toFixed(1)},${sy2(0).toFixed(1)} Z`;

    return (
      <figure className="intec-chart">
        <svg viewBox={`0 0 ${W} ${H1}`} role="img" aria-label="Evolución del capital: Rebalanceo periódico, Buy and Hold y Benchmark">
          {eqTicks.map((v, idx) => (
            <g key={idx}>
              <line x1={padL} x2={W - padR} y1={sy1(v)} y2={sy1(v)}
                stroke={Math.abs(v - monitoring.capital) < eqSpan * 0.02 ? 'var(--text-3)' : 'var(--border)'}
                strokeDasharray={Math.abs(v - monitoring.capital) < eqSpan * 0.02 ? '4 4' : '0'} strokeWidth="1" />
              <text x={padL - 8} y={sy1(v) + 4} textAnchor="end" fontSize="10.5" fill="var(--text-2)">{fmtMoney(v)}</text>
            </g>
          ))}
          {monitoring.benchmark && (
            <path d={toPath1(monitoring.benchmark.values)} fill="none" stroke="var(--text-2)" strokeWidth="2" strokeDasharray="6 4" />
          )}
          <path d={toPath1(monitoring.buyHold.values)} fill="none" stroke="var(--green)" strokeWidth="2.4" strokeLinejoin="round" />
          <path d={toPath1(monitoring.rebalanced.values)} fill="none" stroke="var(--accent)" strokeWidth="2.8" strokeLinejoin="round" />
          <text x={padL} y={H1 - 6} fontSize="10.5" fill="var(--text-2)">{fmtShortDate(times[0])}</text>
          <text x={(padL + W - padR) / 2} y={H1 - 6} textAnchor="middle" fontSize="10.5" fill="var(--text-2)">{fmtShortDate(times[Math.floor(nPts / 2)])}</text>
          <text x={W - padR} y={H1 - 6} textAnchor="end" fontSize="10.5" fill="var(--text-2)">{fmtShortDate(times[nPts - 1])}</text>
        </svg>

        <svg viewBox={`0 0 ${W} ${H2}`} role="img" aria-label="Curva de drawdown de la cartera frente al benchmark" style={{ marginTop: 4 }}>
          <line x1={padL} x2={W - padR} y1={sy2(0)} y2={sy2(0)} stroke="var(--border)" strokeWidth="1" />
          <line x1={padL} x2={W - padR} y1={sy2(minDd)} y2={sy2(minDd)} stroke="var(--border)" strokeDasharray="3 3" strokeWidth="1" />
          <text x={padL - 8} y={sy2(0) + 4} textAnchor="end" fontSize="10" fill="var(--text-2)">0 %</text>
          <text x={padL - 8} y={sy2(minDd) + 4} textAnchor="end" fontSize="10" fill="var(--text-2)">{fmtPct(minDd, 0)}</text>
          <path d={ddArea} fill="var(--red)" opacity="0.14" />
          {monitoring.benchmark && (
            <path d={toPath2(monitoring.benchmark.drawdown)} fill="none" stroke="var(--text-2)" strokeWidth="1.4" strokeDasharray="5 4" />
          )}
          <path d={toPath2(monitoring.rebalanced.drawdown)} fill="none" stroke="var(--red)" strokeWidth="1.9" />
          <text x={padL + 6} y={H2 - 6} fontSize="10.5" fill="var(--text-3)">Drawdown (caída desde máximos)</text>
        </svg>

        <figcaption className="intec-legend">
          <span><i style={{ background: 'var(--accent)' }} />Rebalanceo periódico ({fmtMoney(monitoring.rebalanced.finalValue)})</span>
          <span><i style={{ background: 'var(--green)' }} />Buy &amp; Hold sin rebalanceo ({fmtMoney(monitoring.buyHold.finalValue)})</span>
          {monitoring.benchmark && <span><i style={{ background: 'var(--text-2)' }} />Benchmark {monitoring.benchmark.ticker} ({fmtMoney(monitoring.benchmark.finalValue)})</span>}
          <span><i style={{ background: 'var(--red)' }} />Drawdown cartera</span>
        </figcaption>
      </figure>
    );
  });

  // Sección completa del Tema V: Evaluación de Carteras (5.1 TWRR vs MWRR, 5.2 las 5 medidas) + Monitoreo y Casos JSON.
  function Tema5Section({
    dataset, benchmarkTicker, benchmarkData, benchmarkLoading, onChangeBenchmark,
    loading, capital, riskFreePct, setRiskFreePct, rawWeights, freq, range,
    savedCases, onSaveCase, onDeleteCase, onLoadCase, onExportCaseJson, onImportCaseFile,
    onLoadDefault, onGoSetup, notify,
  }){
    const ec = evalCore();
    const cc = capmCore();
    const [showFormulas5, setShowFormulas5] = useState(false);
    const [cashFlows, setCashFlows] = useState([]);
    const [newFlowType, setNewFlowType] = useState('inflow'); // 'inflow' | 'outflow'
    const [newFlowPctTime, setNewFlowPctTime] = useState(50); // % del periodo (10..90)
    const [newFlowAmount, setNewFlowAmount] = useState(50000);
    const [caseName, setCaseName] = useState('');
    const fileInputRef = useRef(null);

    const evalSuite = useMemo(() => {
      if(!dataset?.ok || !benchmarkData?.ok || !ec) return null;
      return ec.computeEvaluationSuite(dataset, benchmarkData, rawWeights.map(w => (Number(w) || 0) / 100), {
        riskFreePct,
        capital,
      });
    }, [dataset, benchmarkData, rawWeights, riskFreePct, capital, ec]);

    const twrrResult = useMemo(() => {
      if(!evalSuite?.ok || !ec) return null;
      return ec.computeTwrrVsMwrr(
        evalSuite.currentReturns,
        evalSuite.returnTimes,
        evalSuite.startTime,
        capital,
        cashFlows,
        evalSuite.ppy
      );
    }, [evalSuite, capital, cashFlows, ec]);

    if(!dataset?.ok){
      return (
        <section className="simple-panel intec-upcoming" aria-label="Tema V: Evaluación de Carteras">
          <span className="intec-unit-tag">Tema V · Semanas 9–10</span>
          <h2>Evaluación de la Gestión de Carteras y Monitoreo</h2>
          <p className="intec-sub">Primero carga una cartera para comparar TWRR vs. MWRR, calcular las 5 medidas ajustadas por riesgo (Jensen, Treynor, Sharpe, Modigliani M², Tracking Error e IR) y monitorear su evolución.</p>
          <div className="intec-launch-row" style={{ marginTop: 16 }}>
            <button type="button" className="simple-play" disabled={loading} onClick={onLoadDefault}>
              {loading ? 'Descargando datos…' : 'Cargar cartera seleccionada y evaluar'}
            </button>
            <button type="button" className="intec-btn-ghost" onClick={onGoSetup}>Elegir activos en Temas I–II</button>
          </div>
        </section>
      );
    }

    // Escenarios pedagógicos instantáneos para demostrar TWRR vs. MWRR en clase (Tema 5.1).
    const applyFlowScenario = kind => {
      const T = evalSuite?.currentReturns?.length || 0;
      if(T < 6) return;
      if(kind === 'none'){ setCashFlows([]); return; }
      if(kind === 'dca'){
        const amt = Math.round(capital * 0.25);
        setCashFlows([
          { id: 'dca1', step: Math.round(T * 0.25), amount: amt, label: 'Aporte trimestral 1' },
          { id: 'dca2', step: Math.round(T * 0.50), amount: amt, label: 'Aporte trimestral 2' },
          { id: 'dca3', step: Math.round(T * 0.75), amount: amt, label: 'Aporte trimestral 3' },
        ]);
        return;
      }
      // Buscar el punto que maximiza / minimiza el retorno compuesto restante para ilustrar buen vs. mal timing.
      const rets = evalSuite.currentReturns;
      const win = Math.max(3, Math.floor(T * 0.2));
      let bestStep = Math.floor(T * 0.4), worstStep = Math.floor(T * 0.4);
      let bestFwd = -Infinity, worstFwd = Infinity;
      for(let s = Math.max(2, Math.floor(T * 0.15)); s <= Math.min(T - win, Math.floor(T * 0.8)); s++){
        let prod = 1;
        for(let k = s; k < s + win; k++) prod *= (1 + rets[k]);
        if(prod > bestFwd){ bestFwd = prod; bestStep = s; }
        if(prod < worstFwd){ worstFwd = prod; worstStep = s; }
      }
      const amt = Math.round(capital * 0.8);
      if(kind === 'badTiming'){
        setCashFlows([{ id: 'bad', step: worstStep, amount: amt, label: 'Aporte fuerte antes de caída' }]);
      } else {
        setCashFlows([{ id: 'good', step: bestStep, amount: amt, label: 'Aporte fuerte antes de rally' }]);
      }
    };

    const addCustomFlow = () => {
      const T = evalSuite?.currentReturns?.length || 0;
      if(T < 3) return;
      const amt = Math.max(100, Number(newFlowAmount) || 0);
      const step = Math.max(1, Math.min(T - 1, Math.round((newFlowPctTime / 100) * T)));
      const signed = newFlowType === 'outflow' ? -amt : amt;
      setCashFlows(prev => [
        ...prev,
        { id: 'cf_' + Date.now(), step, amount: signed, label: newFlowType === 'outflow' ? 'Retiro manual' : 'Aporte manual' },
      ]);
    };

    const handleExportTema5 = () => {
      if(!evalSuite?.ok) return;
      const csv = ec.exportTema5Csv(evalSuite, twrrResult);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `INTEC_LIF305_Tema5_Evaluacion_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      if(notify) notify({ type: 'success', title: 'CSV Tema V descargado', message: 'Incluye TWRR vs MWRR, las 5 medidas de evaluación y el monitoreo.' });
    };

    const m = evalSuite?.currentMetrics;

    return (
      <>
        {/* Panel 1: Tema 5.2 — Las 5 Medidas de Evaluación Ajustada por Riesgo */}
        <section className="simple-panel" aria-label="Tema V: Medidas de Evaluación Ajustada por Riesgo">
          <header className="intec-panel-head">
            <div>
              <span className="intec-unit-tag">Tema 5.2 · Evaluación del Desempeño</span>
              <h2>1. Las 5 Medidas de Evaluación Ajustada por Riesgo</h2>
              <p className="intec-sub">Evalúa si el rendimiento obtenido compensó el riesgo asumido frente al mercado ({benchmarkTicker}) y compara tu cartera contra portafolios eficientes.</p>
            </div>
            <div className="intec-weight-actions">
              <button type="button" className="intec-btn-ghost" aria-expanded={showFormulas5} onClick={() => setShowFormulas5(v => !v)}>
                {showFormulas5 ? 'Ocultar fórmulas' : 'ⓘ Ver fórmulas'}
              </button>
              {evalSuite?.ok && <button type="button" className="intec-btn-ghost" onClick={handleExportTema5}>Exportar CSV Tema V</button>}
            </div>
          </header>

          {showFormulas5 && (
            <div className="intec-formulas">
              <div><b>5.2.1 Índice de Jensen (α):</b> α = R_p − [R_f + β_p (R_m − R_f)]. Exceso de rendimiento sobre lo predicho por CAPM.</div>
              <div><b>5.2.2 Índice de Treynor:</b> T_p = (R_p − R_f) / β_p. Prima de riesgo obtenida por unidad de riesgo sistemático (útil en carteras bien diversificadas).</div>
              <div><b>5.2.3 Índice de Sharpe:</b> S_p = (R_p − R_f) / σ_p. Prima de riesgo por unidad de riesgo total.</div>
              <div><b>5.2.4 Medida de Modigliani (M²):</b> M² = R_f + S_p · σ_m. Expresa el Sharpe en porcentaje anual ajustando el riesgo del portafolio al del mercado; si M² &gt; R_m, superó al mercado.</div>
              <div><b>5.2.5 Tracking Error y Ratio de Información:</b> TE = σ(r_p − r_m)·√ppy; IR = (R_p − R_m) / TE. Mide la consistencia del retorno activo frente al benchmark.</div>
            </div>
          )}

          <div className="intec-frontier-toolbar">
            <div className="intec-field">
              <span>Benchmark de evaluación</span>
              <div className="simple-switch intec-pill-group" role="group" aria-label="Benchmark Tema V">
                {(cc?.BENCHMARKS || []).map(b => (
                  <button key={b.id} type="button" disabled={benchmarkLoading}
                    aria-pressed={benchmarkTicker === b.id}
                    onClick={() => onChangeBenchmark(b.id)}>
                    {b.id}
                  </button>
                ))}
              </div>
            </div>
            <label className="intec-field intec-rf-inline">
              <span>Tasa libre de riesgo Rf (% anual)</span>
              <input type="number" min="0" max="25" step="0.25" value={riskFreePct}
                aria-label="Tasa libre de riesgo Tema V"
                onChange={e => setRiskFreePct(Math.max(0, Math.min(25, Number(e.target.value) || 0)))} />
            </label>
          </div>

          {!evalSuite?.ok && (
            <p className="intec-error" role="alert">
              {benchmarkData?.error || `No se pudo alinear el benchmark ${benchmarkTicker} para la evaluación.`}
            </p>
          )}

          {evalSuite?.ok && m && (
            <>
              {/* 5 tarjetas dedicadas: una por cada subtema 5.2.1 a 5.2.5 */}
              <div className="intec-eval-cards">
                <article className="intec-var-card">
                  <span className="intec-var-tag accent">5.2.1 · Índice de Jensen (α)</span>
                  <strong className={m.jensenAlpha >= 0 ? 'up' : 'down'}>{fmtPct(m.jensenAlpha, 2, true)}</strong>
                  <small>{m.jensenAlpha >= 0 ? 'Generó valor por encima de lo exigido por CAPM' : 'Rindió por debajo de lo exigido por su Beta'} (β = {fmtNum(m.beta, 2)})</small>
                </article>
                <article className="intec-var-card">
                  <span className="intec-var-tag accent">5.2.2 · Índice de Treynor</span>
                  <strong>{m.treynor == null ? 'N/A' : fmtPct(m.treynor, 2, true)}</strong>
                  <small>Mercado ({benchmarkTicker}): {fmtPct(m.marketTreynor, 2, true)} · Prima por unidad de β</small>
                </article>
                <article className="intec-var-card">
                  <span className="intec-var-tag accent">5.2.3 · Índice de Sharpe</span>
                  <strong className={m.sharpe >= m.marketSharpe ? 'up' : ''}>{fmtNum(m.sharpe, 2)}</strong>
                  <small>Mercado ({benchmarkTicker}): {fmtNum(m.marketSharpe, 2)} · Prima por riesgo total σ</small>
                </article>
                <article className="intec-var-card">
                  <span className="intec-var-tag amber">5.2.4 · Medida de Modigliani (M²)</span>
                  <strong className={m.modiglianiAlpha >= 0 ? 'up' : 'down'}>{fmtPct(m.modiglianiM2, 2, true)}</strong>
                  <small>M² alfa vs. {benchmarkTicker}: <b>{fmtPct(m.modiglianiAlpha, 2, true)}</b> (escala σ_m/σ_p = {fmtNum(m.modiglianiLeverage, 2)}x)</small>
                </article>
                <article className="intec-var-card">
                  <span className="intec-var-tag red">5.2.5 · Tracking Error e IR</span>
                  <strong className={m.informationRatio >= 0 ? 'up' : 'down'}>IR {fmtNum(m.informationRatio, 2)}</strong>
                  <small>Tracking Error: <b>{fmtPct(m.trackingError, 2)}</b> · Ret. activo: {fmtPct(m.activeReturnAnn, 2, true)}</small>
                </article>
              </div>

              {/* Tabla comparativa de carteras (Práctica de análisis de casos) */}
              <div className="intec-subblock">
                <h3>Comparativa de desempeño entre carteras</h3>
                <div className="intec-table-wrap">
                  <table className="simple-table intec-table">
                    <thead>
                      <tr>
                        <th>Cartera</th>
                        <th>Ret. Anual</th>
                        <th>Volatilidad</th>
                        <th>Beta</th>
                        <th>Jensen (α)</th>
                        <th>Treynor</th>
                        <th>Sharpe</th>
                        <th>Modigliani (M²)</th>
                        <th>M² Alfa</th>
                        <th>Tracking Err.</th>
                        <th>Ratio Info.</th>
                        <th>DD Máx.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {evalSuite.portfolios.map(p => (
                        <tr key={p.id} className={p.id === 'current' ? 'sel' : p.isBenchmark ? 'intec-summary-row' : ''}>
                          <td><b>{p.label}</b></td>
                          <td className={p.annReturnArith >= 0 ? 'up' : 'down'}>{fmtPct(p.annReturnArith, 2, true)}</td>
                          <td>{fmtPct(p.volAnn, 2)}</td>
                          <td>{fmtNum(p.beta, 2)}</td>
                          <td className={p.jensenAlpha >= 0 ? 'up' : 'down'}><b>{fmtPct(p.jensenAlpha, 2, true)}</b></td>
                          <td>{p.treynor == null ? 'N/A' : fmtPct(p.treynor, 2, true)}</td>
                          <td><b>{fmtNum(p.sharpe, 2)}</b></td>
                          <td>{fmtPct(p.modiglianiM2, 2, true)}</td>
                          <td className={p.modiglianiAlpha >= 0 ? 'up' : 'down'}>{fmtPct(p.modiglianiAlpha, 2, true)}</td>
                          <td>{fmtPct(p.trackingError, 2)}</td>
                          <td className={p.informationRatio >= 0 ? 'up' : 'down'}>{fmtNum(p.informationRatio, 2)}</td>
                          <td className="down">−{fmtPct(p.maxDrawdown, 1)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </section>

        {/* Panel 2: Tema 5.1 — Rentabilidad del Inversor (MWRR) vs. Gestor de Fondos (TWRR) */}
        {evalSuite?.ok && twrrResult?.ok && (
          <section className="simple-panel" aria-label="Tema V: TWRR frente a MWRR">
            <header className="intec-panel-head">
              <div>
                <span className="intec-unit-tag">Tema 5.1 · Rentabilidad del Inversor vs. Gestor</span>
                <h2>2. TWRR (Gestor de Fondos) vs. MWRR / TIR (Inversor)</h2>
                <p className="intec-sub">Simula aportes o retiros de efectivo en distintos momentos y observa por qué la rentabilidad del gestor (TWRR) nunca cambia mientras la del inversor (MWRR) depende del momento en que entró el dinero.</p>
              </div>
            </header>

            <div className="intec-toggle-row" role="group" aria-label="Escenarios rápidos de flujos" style={{ marginBottom: 14 }}>
              <button type="button" className="intec-toggle-chip" aria-pressed={cashFlows.length === 0} onClick={() => applyFlowScenario('none')}>
                Sin flujos (TWRR = MWRR)
              </button>
              <button type="button" className="intec-toggle-chip" onClick={() => applyFlowScenario('badTiming')}>
                Aporte antes de caída (MWRR &lt; TWRR)
              </button>
              <button type="button" className="intec-toggle-chip" onClick={() => applyFlowScenario('goodTiming')}>
                Aporte antes de rally (MWRR &gt; TWRR)
              </button>
              <button type="button" className="intec-toggle-chip" onClick={() => applyFlowScenario('dca')}>
                Aportes periódicos (DCA)
              </button>
            </div>

            <div className="intec-kpis">
              <div>
                <small>TWRR Anual (Gestor)</small>
                <strong className={twrrResult.twrrAnnual >= 0 ? 'up' : 'down'}>{fmtPct(twrrResult.twrrAnnual, 2, true)}</strong>
                <em>Acumulado: {fmtPct(twrrResult.twrrTotal, 1, true)} · Inmune a flujos</em>
              </div>
              <div>
                <small>MWRR / TIR Anual (Inversor)</small>
                <strong className={twrrResult.mwrrAnnual >= 0 ? 'up' : 'down'}>{fmtPct(twrrResult.mwrrAnnual, 2, true)}</strong>
                <em>Acumulado: {fmtPct(twrrResult.mwrrTotal, 1, true)} · Sensible al timing</em>
              </div>
              <div>
                <small>Brecha de Timing (MWRR − TWRR)</small>
                <strong className={twrrResult.timingGapAnnual >= 0 ? 'up' : 'down'}>{fmtPct(twrrResult.timingGapAnnual, 2, true)}</strong>
                <em>{Math.abs(twrrResult.timingGapAnnual) < 0.0005 ? 'Sin flujos externos: ambas coinciden' : twrrResult.timingGapAnnual > 0 ? 'El timing de flujos favoreció al inversor' : 'El timing de flujos perjudicó al inversor'}</em>
              </div>
              <div>
                <small>Valor Final de la Cuenta</small>
                <strong>{fmtMoney(twrrResult.finalValue)}</strong>
                <em>Aporte neto {fmtMoney(twrrResult.netContributed)} · Ganancia {fmtMoney(twrrResult.dollarGain)}</em>
              </div>
            </div>

            <TwrrFlowChart twrr={twrrResult} />

            {/* Editor de flujos personalizados */}
            <div className="intec-flow-builder">
              <div className="simple-switch intec-pill-group" role="group" aria-label="Tipo de flujo">
                <button type="button" aria-pressed={newFlowType === 'inflow'} onClick={() => setNewFlowType('inflow')}>+ Aporte</button>
                <button type="button" aria-pressed={newFlowType === 'outflow'} onClick={() => setNewFlowType('outflow')}>− Retiro</button>
              </div>
              <label className="intec-flow-input">
                <span>Monto ($)</span>
                <input type="number" min="100" step="5000" value={newFlowAmount}
                  aria-label="Monto del flujo de efectivo"
                  onChange={e => setNewFlowAmount(Math.max(100, Number(e.target.value) || 0))} />
              </label>
              <label className="intec-flow-input">
                <span>Momento del periodo ({newFlowPctTime} %)</span>
                <input type="range" min="10" max="90" step="5" value={newFlowPctTime}
                  aria-label="Momento del flujo en el periodo"
                  onChange={e => setNewFlowPctTime(Number(e.target.value))} />
              </label>
              <button type="button" className="intec-btn-ghost accent" onClick={addCustomFlow}>Agregar flujo</button>
            </div>

            {twrrResult.events.length > 0 && (
              <div className="intec-flow-chips">
                {twrrResult.events.map(ev => (
                  <span key={ev.id} className={'intec-flow-chip ' + (ev.amount >= 0 ? 'up' : 'down')}>
                    <b>{ev.amount >= 0 ? '+' : '−'}{fmtMoney(Math.abs(ev.amount))}</b> ({ev.label} · {fmtShortDate(ev.time)})
                    <button type="button" aria-label={`Eliminar ${ev.label}`} onClick={() => setCashFlows(prev => prev.filter(x => x.id !== ev.id))}>×</button>
                  </span>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Panel 3: Monitoreo en el Tiempo (Exposición Final) + Casos de Estudio */}
        {evalSuite?.monitoring?.ok && (
          <section className="simple-panel" aria-label="Tema V: Monitoreo en el tiempo y Casos de Estudio">
            <header className="intec-panel-head">
              <div>
                <span className="intec-unit-tag">Exposición Final · Monitoreo y Casos de Estudio</span>
                <h2>3. Monitoreo en el Tiempo: Rebalanceo vs. Buy &amp; Hold</h2>
                <p className="intec-sub">Compara mantener pesos fijos mediante rebalanceo periódico frente a dejar derivar la cartera (Buy &amp; Hold) y guarda/comparte casos de estudio para clase.</p>
              </div>
            </header>

            <MonitoringChart monitoring={evalSuite.monitoring} />

            {/* Deriva de pesos */}
            <div className="intec-subblock">
              <h3>Deriva de pesos en Buy &amp; Hold (sin rebalanceo)</h3>
              <div className="intec-table-wrap">
                <table className="simple-table intec-table">
                  <thead>
                    <tr>
                      <th>Activo</th>
                      <th>Peso Objetivo Inicial</th>
                      <th>Peso Final sin Rebalancear</th>
                      <th>Deriva (Desviación)</th>
                      <th>Acción de Monitoreo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {evalSuite.monitoring.buyHold.finalDriftWeights.map((d, idx) => (
                      <tr key={d.ticker}>
                        <td className="tk"><i className="intec-dot" style={{ background: COLORS[idx % COLORS.length] }} /><b>{d.ticker}</b></td>
                        <td>{fmtPct(d.targetWeight, 1)}</td>
                        <td><b>{fmtPct(d.finalWeight, 1)}</b></td>
                        <td className={d.drift >= 0 ? 'up' : 'down'}>{fmtPct(d.drift, 1, true)}</td>
                        <td>
                          {Math.abs(d.drift) < 0.02
                            ? <span className="intec-status-tag">En rango</span>
                            : d.drift > 0
                              ? <span className="intec-status-tag down">Sobreponderado · Recortar</span>
                              : <span className="intec-status-tag up">Infraponderado · Comprar</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Guardar cartera y Compartir Caso de Estudio JSON */}
            <div className="intec-cases-box">
              <div className="intec-cases-head">
                <div>
                  <h3>Carteras guardadas y Casos de Estudio (.json)</h3>
                  <p className="intec-note" style={{ marginTop: 2 }}>
                    Guarda tu portafolio para monitorearlo semana a semana, o exporta un archivo <code>.json</code> para que el docente comparta el mismo caso con toda la clase.
                  </p>
                </div>
                <div className="intec-weight-actions">
                  <button type="button" className="intec-btn-ghost" onClick={() => onExportCaseJson(caseName, cashFlows)}>
                    Exportar caso (.json)
                  </button>
                  <button type="button" className="intec-btn-ghost" onClick={() => fileInputRef.current?.click?.()}>
                    Importar caso (.json)
                  </button>
                  <input ref={fileInputRef} type="file" accept=".json,application/json" style={{ display: 'none' }}
                    onChange={e => { const f = e.target.files?.[0]; if(f) onImportCaseFile(f); e.target.value = ''; }} />
                </div>
              </div>

              <div className="intec-save-row">
                <input type="text" placeholder="Nombre del portafolio o caso (ej.: Grupo 2 · Cartera Conservadora)"
                  aria-label="Nombre del caso a guardar"
                  value={caseName} onChange={e => setCaseName(e.target.value)} />
                <button type="button" className="intec-btn-ghost accent"
                  onClick={() => { onSaveCase(caseName || `Cartera ${dataset.assets.map(a => a.ticker).slice(0, 3).join('-')}`, cashFlows); setCaseName(''); }}>
                  Guardar cartera
                </button>
              </div>

              {savedCases.length > 0 && (
                <div className="intec-saved-list">
                  {savedCases.map(sc => (
                    <div key={sc.id} className="intec-saved-item">
                      <div>
                        <strong>{sc.name}</strong>
                        <small>{sc.tickers.join(', ')} · {sc.freq} / {sc.range} · Bench {sc.benchmarkTicker} · Rf {sc.riskFreePct} %</small>
                      </div>
                      <div className="intec-weight-actions">
                        <button type="button" className="intec-btn-mini" onClick={() => onLoadCase(sc)}>Cargar y actualizar</button>
                        <button type="button" className="intec-btn-ghost" onClick={() => onDeleteCase(sc.id)}>Eliminar</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}
      </>
    );
  }

  function IntecMode({ notify }){
    const core = analytics();
    const defaultPreset = core.PRESETS[0];

    const [activeUnit, setActiveUnit] = useState('u12');
    const [presetId, setPresetId] = useState(defaultPreset.id);
    const [tickersText, setTickersText] = useState(defaultPreset.tickers.join(', '));
    const [freq, setFreq] = useState('1wk');
    const [range, setRange] = useState('3y');
    const [capital, setCapital] = useState(100000);
    const [riskFreePct, setRiskFreePct] = useState(4.5);

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [dataset, setDataset] = useState(null);
    const [isOfflineDemo, setIsOfflineDemo] = useState(false);
    const [benchmarkTicker, setBenchmarkTicker] = useState(defaultPreset.benchmark || 'SPY');
    const [benchmarkData, setBenchmarkData] = useState(null);
    const [benchmarkLoading, setBenchmarkLoading] = useState(false);
    const [rawWeights, setRawWeights] = useState([]); // en porcentaje (0..100)
    const [focusTicker, setFocusTicker] = useState(null);

    // Controles del Tema II (matrices y VaR)
    const [matrixView, setMatrixView] = useState('corr'); // 'corr' | 'covAnn' | 'covPeriod'
    const [confidence, setConfidence] = useState(0.95);
    const [horizonPeriods, setHorizonPeriods] = useState(1);
    const [mcSeed, setMcSeed] = useState(42);
    const [showFormulas1, setShowFormulas1] = useState(false);
    const [showFormulas2, setShowFormulas2] = useState(false);
    const [savedCases, setSavedCases] = useState(() => loadSavedCases());

    const freqDef = useMemo(() => core.FREQUENCIES.find(f => f.id === freq) || core.FREQUENCIES[1], [core, freq]);
    const parsedTickers = useMemo(() => parseTickersInput(tickersText), [tickersText]);

    const selectPreset = p => {
      setPresetId(p.id);
      setTickersText(p.tickers.join(', '));
      if(p.benchmark) setBenchmarkTicker(p.benchmark);
    };

    const handleFreqChange = nextFreq => {
      setFreq(nextFreq);
      setHorizonPeriods(1);
    };

    // Descarga en un solo lote (/api/charts) los activos + el benchmark y alinea las series por fechas comunes.
    // Admite overrides opcionales para cargar directamente un caso de estudio guardado o importado (.json).
    const loadPortfolioData = useCallback(async (override = null) => {
      const targetText = override?.tickers ? override.tickers.join(', ') : tickersText;
      const targetFreq = override?.freq || freq;
      const targetRange = override?.range || range;
      const targetBench = override?.benchmarkTicker || benchmarkTicker || 'SPY';
      const symbols = parseTickersInput(targetText);
      if(symbols.length < 2){
        setError('Ingresa al menos 2 símbolos bursátiles válidos (ej. SPY, QQQ, TLT, GLD).');
        return;
      }
      setLoading(true);
      setError('');
      try{
        const fDef = core.FREQUENCIES.find(f => f.id === targetFreq) || core.FREQUENCIES[1];
        const benchSym = String(targetBench).trim().toUpperCase();
        const requestSymbols = symbols.includes(benchSym) ? symbols : [...symbols, benchSym];
        const resp = await fetch('/api/charts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ symbols: requestSymbols, interval: fDef.yahooInterval, range: targetRange, compact: true }),
        });
        if(!resp.ok) throw new Error(`Error del servidor (HTTP ${resp.status})`);
        const json = await resp.json();
        const rawResults = json?.results || {};

        // Enriquecimiento opcional con nombres completos desde /api/quotes sin bloquear si falla.
        let quotesMap = {};
        try{
          if(typeof window.StockScannerApi?.fetchQuotes === 'function'){
            quotesMap = await window.StockScannerApi.fetchQuotes(symbols);
          }
        }catch{}

        const failed = [];
        const parsed = symbols.map(sym => {
          const item = core.parseYahooChartPayload(sym, rawResults[sym]);
          if(!item.ok){ failed.push(`${sym} (${item.error})`); return item; }
          const q = quotesMap?.[sym];
          if(q?.shortName || q?.longName) item.name = q.shortName || q.longName;
          return item;
        });

        const aligned = core.alignAssetSeries(parsed, targetFreq);
        if(!aligned.ok){
          setError(aligned.error);
          setDataset(null);
          setBenchmarkData(null);
          return;
        }
        setDataset(aligned);
        setIsOfflineDemo(false);
        if(Array.isArray(override?.weights) && override.weights.length === aligned.assets.length){
          setRawWeights(override.weights.map(w => Number(Number(w).toFixed(2))));
        } else {
          const eq = 100 / aligned.assets.length;
          setRawWeights(aligned.assets.map(() => Number(eq.toFixed(2))));
        }
        setFocusTicker(null);

        // Alinear el benchmark descargado en el mismo lote para Tema IV (CAPM) y Tema V (Evaluación).
        const cc = capmCore();
        if(cc){
          const benchParsed = core.parseYahooChartPayload(benchSym, rawResults[benchSym]);
          setBenchmarkData(benchParsed.ok ? cc.alignBenchmarkToDataset(benchParsed, aligned) : { ok: false, error: benchParsed.error });
        }

        if(failed.length && notify){
          notify({ type: 'warning', title: 'Algunos símbolos no se pudieron cargar', message: failed.join(' · ') });
        }
      }catch(err){
        setError(err?.message || 'No se pudieron descargar los datos históricos.');
      }finally{
        setLoading(false);
      }
    }, [tickersText, freq, range, benchmarkTicker, core, notify]);

    const handleSaveCase = useCallback((name, cashFlows = []) => {
      if(!dataset?.ok) return;
      const ec = evalCore();
      const payload = ec.serializeCaseStudy({
        name,
        tickers: dataset.assets.map(a => a.ticker),
        weights: rawWeights,
        freq, range, capital, riskFreePct, benchmarkTicker, cashFlows,
      });
      const entry = { id: 'case_' + Date.now(), ...payload };
      setSavedCases(prev => {
        const next = [entry, ...prev].slice(0, 20);
        saveSavedCases(next);
        return next;
      });
      if(notify) notify({ type: 'success', title: 'Cartera guardada', message: `"${entry.name}" quedó guardada para monitoreo.` });
    }, [dataset, rawWeights, freq, range, capital, riskFreePct, benchmarkTicker, notify]);

    const handleDeleteCase = useCallback(id => {
      setSavedCases(prev => {
        const next = prev.filter(x => x.id !== id);
        saveSavedCases(next);
        return next;
      });
    }, []);

    const handleLoadCase = useCallback(async sc => {
      if(!sc?.tickers?.length) return;
      setPresetId('');
      setTickersText(sc.tickers.join(', '));
      setFreq(sc.freq || '1wk');
      setRange(sc.range || '3y');
      setCapital(sc.capital || 100000);
      setRiskFreePct(sc.riskFreePct ?? 4.5);
      setBenchmarkTicker(sc.benchmarkTicker || 'SPY');
      await loadPortfolioData(sc);
      if(notify) notify({ type: 'success', title: 'Caso cargado', message: `Se actualizó "${sc.name}" con precios vigentes.` });
    }, [loadPortfolioData, notify]);

    const handleExportCaseJson = useCallback((name, cashFlows = []) => {
      if(!dataset?.ok) return;
      const ec = evalCore();
      const payload = ec.serializeCaseStudy({
        name: name || `Caso LIF305 ${dataset.assets.map(a => a.ticker).slice(0, 3).join('-')}`,
        tickers: dataset.assets.map(a => a.ticker),
        weights: rawWeights,
        freq, range, capital, riskFreePct, benchmarkTicker, cashFlows,
      });
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `INTEC_LIF305_Caso_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      if(notify) notify({ type: 'success', title: 'Caso de estudio exportado', message: 'Comparte este archivo .json con la clase para replicar exactamente la práctica.' });
    }, [dataset, rawWeights, freq, range, capital, riskFreePct, benchmarkTicker, notify]);

    const handleImportCaseFile = useCallback(async file => {
      if(!file) return;
      const ec = evalCore();
      try{
        const text = await file.text();
        const parsed = ec.parseCaseStudyJson(text);
        if(!parsed.ok){
          if(notify) notify({ type: 'error', title: 'Caso inválido', message: parsed.error });
          return;
        }
        await handleLoadCase(parsed.caseStudy);
      }catch(err){
        if(notify) notify({ type: 'error', title: 'Error al importar', message: err?.message || 'No se pudo leer el archivo.' });
      }
    }, [handleLoadCase, notify]);

    // Respaldo de aula sin internet: carga una cartera multi-activo realista (3 años semanales, determinística).
    const loadOfflineDemo = useCallback(() => {
      const demo = core.buildOfflineDemoBundle(2026);
      if(!demo?.ok) return;
      setError('');
      setPresetId('classic');
      setTickersText(demo.tickers.join(', '));
      setFreq('1wk');
      setRange('3y');
      setBenchmarkTicker(demo.benchmarkTicker);
      setDataset(demo.dataset);
      setIsOfflineDemo(true);
      const eq = Number((100 / demo.dataset.assets.length).toFixed(2));
      setRawWeights(demo.dataset.assets.map(() => eq));
      setFocusTicker(null);
      const cc = capmCore();
      if(cc){
        setBenchmarkData(cc.alignBenchmarkToDataset(demo.benchmarkParsed, demo.dataset));
      }
      if(notify){
        notify({ type: 'info', title: 'Modo práctica offline activo', message: 'Se cargaron 3 años semanales de ejemplo (SPY, QQQ, EFA, TLT, GLD) sin depender de Yahoo Finance.' });
      }
    }, [core, notify]);

    const handlePrintReport = useCallback(() => {
      if(typeof window !== 'undefined' && typeof window.print === 'function') window.print();
    }, []);

    // Cambia el índice de mercado (benchmark) desde Tema IV/V descargando sólo ese símbolo.
    const handleChangeBenchmark = useCallback(async nextBench => {
      const sym = String(nextBench || 'SPY').trim().toUpperCase();
      setBenchmarkTicker(sym);
      if(!dataset?.ok) return;
      const cc = capmCore();
      if(!cc) return;
      setBenchmarkLoading(true);
      try{
        const fDef = core.FREQUENCIES.find(f => f.id === dataset.tf) || core.FREQUENCIES[1];
        const resp = await fetch('/api/charts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ symbols: [sym], interval: fDef.yahooInterval, range, compact: true }),
        });
        if(!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const json = await resp.json();
        const benchParsed = core.parseYahooChartPayload(sym, json?.results?.[sym]);
        setBenchmarkData(benchParsed.ok ? cc.alignBenchmarkToDataset(benchParsed, dataset) : { ok: false, error: benchParsed.error });
      }catch(err){
        setBenchmarkData({ ok: false, error: err?.message || `Error cargando ${sym}` });
      }finally{
        setBenchmarkLoading(false);
      }
    }, [dataset, range, core]);

    const weightSum = useMemo(() => rawWeights.reduce((a, b) => a + (Number(b) || 0), 0), [rawWeights]);

    const riskResult = useMemo(() => {
      if(!dataset?.ok) return null;
      return core.computePortfolioRisk(dataset, rawWeights.map(w => (Number(w) || 0) / 100), {
        capital,
        riskFreePct,
        confidence,
        horizonPeriods,
        mcSims: 10000,
        mcSeed,
      });
    }, [dataset, rawWeights, capital, riskFreePct, confidence, horizonPeriods, mcSeed, core]);

    const setEqualWeights = () => {
      if(!dataset?.assets?.length) return;
      const eq = Number((100 / dataset.assets.length).toFixed(2));
      setRawWeights(dataset.assets.map(() => eq));
    };

    const normalizeRawWeights = () => {
      if(!rawWeights.length) return;
      const sum = rawWeights.reduce((a, b) => a + Math.max(0, Number(b) || 0), 0);
      if(sum <= 0){ setEqualWeights(); return; }
      setRawWeights(rawWeights.map(w => Number(((Math.max(0, Number(w) || 0) / sum) * 100).toFixed(2))));
    };

    const updateWeight = (idx, value) => {
      const v = Math.max(0, Math.min(100, Number(value) || 0));
      setRawWeights(prev => prev.map((x, i) => (i === idx ? v : x)));
    };

    const handleExportCsv = () => {
      if(!dataset?.ok || !riskResult) return;
      const csv = core.exportTemas12Csv(dataset, riskResult);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `INTEC_LIF305_Temas1_2_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      if(notify) notify({ type: 'success', title: 'Reporte CSV descargado', message: 'Incluye estadísticas, contribución al riesgo, VaR/CVaR y matrices.' });
    };

    // Pares de mayor y menor correlación para comentario didáctico automático.
    const corrExtremes = useMemo(() => {
      if(!dataset?.ok || dataset.assets.length < 2) return null;
      let hi = null, lo = null;
      const n = dataset.assets.length;
      for(let i = 0; i < n; i++){
        for(let j = i + 1; j < n; j++){
          const rho = dataset.corr[i][j];
          const pair = { a: dataset.assets[i].ticker, b: dataset.assets[j].ticker, rho };
          if(!hi || rho > hi.rho) hi = pair;
          if(!lo || rho < lo.rho) lo = pair;
        }
      }
      return { hi, lo };
    }, [dataset]);

    const activeHorizonLabel = useMemo(() => {
      const found = freqDef.horizons.find(h => h.id === horizonPeriods);
      return found ? found.label : `${horizonPeriods} ${freqDef.shortLabel}`;
    }, [freqDef, horizonPeriods]);

    const currentUnit = UNITS.find(u => u.id === activeUnit) || UNITS[0];

    return (
      <div className="simple-mode intec-mode">
        {/* Cabecera del modo académico INTEC */}
        <section className="simple-hero intec-hero">
          <div className="intec-hero-top">
            <div className="intec-course-pill">
              <span>INTEC</span>
              <b>LIF305</b>
              <span>Portafolios e Instrumentos de Inversión</span>
              {isOfflineDemo && <em className="intec-offline-pill">Offline Demo</em>}
            </div>
            {dataset?.ok && (
              <button type="button" className="intec-btn-ghost intec-no-print" onClick={handlePrintReport}>
                Imprimir / Guardar PDF
              </button>
            )}
          </div>
          <h1>Laboratorio de Portafolios</h1>
          <p>Práctica interactiva alineada al programa de la asignatura: mide retorno, varianza, correlación, frontera eficiente, CAPM, evaluación ajustada por riesgo y monitoreo en el tiempo.</p>
        </section>

        {/* Navegación por unidades del sílabo */}
        <nav className="intec-unit-nav" aria-label="Unidades del programa LIF305">
          {UNITS.map(u => (
            <button key={u.id} type="button"
              className={'intec-unit-tab' + (activeUnit === u.id ? ' active' : '') + (u.ready ? '' : ' soon')}
              aria-pressed={activeUnit === u.id}
              onClick={() => setActiveUnit(u.id)}>
              <span className="intec-unit-badge">{u.badge} {!u.ready && <small>Próximo</small>}</span>
              <strong>{u.title}</strong>
              <em>{u.weeks}</em>
            </button>
          ))}
        </nav>

        {activeUnit === 'u3' ? (
          <Tema3Section
            dataset={dataset}
            loading={loading}
            capital={capital}
            riskFreePct={riskFreePct}
            setRiskFreePct={setRiskFreePct}
            rawWeights={rawWeights}
            onApplyWeights={(weights, label) => {
              setRawWeights(weights.map(w => Number((Math.max(0, w) * 100).toFixed(2))));
              if(notify) notify({ type: 'success', title: 'Pesos aplicados a Mi Cartera', message: `Se copiaron los pesos de "${label}". Puedes revisar su VaR y contribución al riesgo en Temas I–II.` });
            }}
            onLoadDefault={() => loadPortfolioData()}
            onGoSetup={() => setActiveUnit('u12')}
            notify={notify}
          />
        ) : activeUnit === 'u4' ? (
          <Tema4Section
            dataset={dataset}
            benchmarkTicker={benchmarkTicker}
            benchmarkData={benchmarkData}
            benchmarkLoading={benchmarkLoading}
            onChangeBenchmark={handleChangeBenchmark}
            loading={loading}
            riskFreePct={riskFreePct}
            setRiskFreePct={setRiskFreePct}
            rawWeights={rawWeights}
            freqShort={freqDef.shortLabel}
            onLoadDefault={() => loadPortfolioData()}
            onGoSetup={() => setActiveUnit('u12')}
            notify={notify}
          />
        ) : activeUnit === 'u5' ? (
          <Tema5Section
            dataset={dataset}
            benchmarkTicker={benchmarkTicker}
            benchmarkData={benchmarkData}
            benchmarkLoading={benchmarkLoading}
            onChangeBenchmark={handleChangeBenchmark}
            loading={loading}
            capital={capital}
            riskFreePct={riskFreePct}
            setRiskFreePct={setRiskFreePct}
            rawWeights={rawWeights}
            freq={freq}
            range={range}
            savedCases={savedCases}
            onSaveCase={handleSaveCase}
            onDeleteCase={handleDeleteCase}
            onLoadCase={handleLoadCase}
            onExportCaseJson={handleExportCaseJson}
            onImportCaseFile={handleImportCaseFile}
            onLoadDefault={() => loadPortfolioData()}
            onGoSetup={() => setActiveUnit('u12')}
            notify={notify}
          />
        ) : (
          <>
            {/* 1. Configuración de la cartera de estudio */}
            <section className="simple-panel intec-setup" aria-label="Selección de activos y parámetros">
              <header className="intec-panel-head">
                <div>
                  <span className="intec-unit-tag">Tema I · Proceso de Inversión</span>
                  <h2>1. Elige los instrumentos y el periodo de estudio</h2>
                </div>
                {dataset?.ok && (
                  <button type="button" className="intec-btn-ghost" onClick={handleExportCsv}>
                    Exportar CSV (Excel)
                  </button>
                )}
              </header>

              <div className="intec-presets" role="group" aria-label="Canastas pedagógicas">
                {core.PRESETS.map(p => (
                  <button key={p.id} type="button"
                    className="simple-card intec-preset-card"
                    aria-pressed={presetId === p.id}
                    onClick={() => selectPreset(p)}>
                    <strong>{p.name}</strong>
                    <small>{p.blurb}</small>
                    <code>{p.tickers.join(' · ')}</code>
                  </button>
                ))}
              </div>

              <div className="intec-controls-grid">
                <label className="intec-field intec-field-wide">
                  <span>Símbolos (2 a 15 activos separados por coma o espacio)</span>
                  <input type="text" value={tickersText}
                    aria-label="Símbolos del portafolio"
                    placeholder="Ej.: SPY, QQQ, EFA, TLT, GLD"
                    onChange={e => { setPresetId(''); setTickersText(e.target.value); }} />
                  <small>{parsedTickers.length} activo{parsedTickers.length === 1 ? '' : 's'} detectado{parsedTickers.length === 1 ? '' : 's'}: {parsedTickers.join(', ') || 'ninguno'}</small>
                </label>

                <div className="intec-field">
                  <span>Frecuencia de retornos</span>
                  <div className="simple-switch intec-pill-group" role="group" aria-label="Frecuencia de retornos">
                    {core.FREQUENCIES.map(f => (
                      <button key={f.id} type="button" aria-pressed={freq === f.id} onClick={() => handleFreqChange(f.id)}>
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="intec-field">
                  <span>Horizonte histórico</span>
                  <div className="simple-switch intec-pill-group" role="group" aria-label="Horizonte histórico">
                    {core.RANGES.map(r => (
                      <button key={r.id} type="button" aria-pressed={range === r.id} onClick={() => setRange(r.id)}>
                        {r.label}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="intec-field">
                  <span>Capital de estudio ($)</span>
                  <input type="number" min="100" step="1000" value={capital}
                    aria-label="Capital de estudio"
                    onChange={e => setCapital(Math.max(100, Number(e.target.value) || 0))} />
                </label>

                <label className="intec-field">
                  <span>Tasa libre de riesgo Rf (% anual)</span>
                  <input type="number" min="0" max="30" step="0.25" value={riskFreePct}
                    aria-label="Tasa libre de riesgo anual"
                    onChange={e => setRiskFreePct(Math.max(0, Math.min(30, Number(e.target.value) || 0)))} />
                </label>
              </div>

              <div className="intec-launch-row">
                <button type="button" className="simple-play" disabled={loading || parsedTickers.length < 2} onClick={() => loadPortfolioData()}>
                  {loading ? 'Descargando series históricas…' : dataset?.ok ? 'Actualizar datos y recalcular' : 'Cargar datos y analizar cartera'}
                </button>
                <button type="button" className="intec-btn-ghost" disabled={loading} onClick={loadOfflineDemo}
                  title="Carga una cartera multi-activo de ejemplo de 3 años sin conexión a Yahoo Finance (respaldo para clase)">
                  Datos de práctica offline
                </button>
                {dataset?.ok && (
                  <span className="intec-dataset-meta">
                    Periodo alineado: <b>{fmtDate(dataset.startTime)}</b> a <b>{fmtDate(dataset.endTime)}</b> · <b>{dataset.obsCount}</b> retornos ({dataset.freqLabel.toLowerCase()})
                    {isOfflineDemo ? ' · Datos de práctica offline' : ''}
                  </span>
                )}
              </div>
              {error && (
                <div className="intec-error" role="alert">
                  <span>{error}</span>
                  <button type="button" className="intec-btn-mini" style={{ marginLeft: 10 }} onClick={loadOfflineDemo}>
                    Usar datos offline de respaldo
                  </button>
                </div>
              )}
            </section>

            {/* Resultados una vez cargadas las series */}
            {dataset?.ok && riskResult && (
              <>
                {/* 2. Editor interactivo de pesos */}
                <section className="simple-panel" aria-label="Asignación de pesos del portafolio">
                  <header className="intec-panel-head">
                    <div>
                      <span className="intec-unit-tag">Tema I · Composición</span>
                      <h2>2. Asigna los pesos de la cartera</h2>
                      <p className="intec-sub">Ajusta cualquier peso para observar al instante su impacto en la volatilidad, la diversificación y el VaR.</p>
                    </div>
                    <div className="intec-weight-actions">
                      <span className={'intec-sum-pill' + (Math.abs(weightSum - 100) > 0.2 ? ' warn' : '')}>
                        Suma ingresada: {fmtNum(weightSum, 1)} %
                      </span>
                      <button type="button" className="intec-btn-ghost" onClick={setEqualWeights}>Pesos iguales (1/N)</button>
                      {Math.abs(weightSum - 100) > 0.2 && (
                        <button type="button" className="intec-btn-ghost accent" onClick={normalizeRawWeights}>Normalizar a 100 %</button>
                      )}
                    </div>
                  </header>

                  <div className="intec-weights-grid">
                    {dataset.assets.map((a, i) => {
                      const normW = riskResult.weights[i];
                      return (
                        <div key={a.ticker} className="intec-weight-row">
                          <div className="intec-weight-label">
                            <i className="intec-dot" style={{ background: COLORS[i % COLORS.length] }} />
                            <div>
                              <strong>{a.ticker}</strong>
                              <small title={a.name}>{a.name !== a.ticker ? a.name : fmtMoney(a.lastPrice)}</small>
                            </div>
                          </div>
                          <input type="range" min="0" max="100" step="1"
                            aria-label={`Peso de ${a.ticker}`}
                            value={Math.round(rawWeights[i] || 0)}
                            onChange={e => updateWeight(i, e.target.value)} />
                          <div className="intec-weight-num">
                            <input type="number" min="0" max="100" step="0.5"
                              aria-label={`Peso porcentual de ${a.ticker}`}
                              value={rawWeights[i] ?? 0}
                              onChange={e => updateWeight(i, e.target.value)} />
                            <span>%</span>
                          </div>
                          <span className="intec-weight-amt" title="Monto efectivo normalizado al 100 %">
                            {fmtMoney(normW * capital)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* 3. Tema I: Retorno y Riesgo */}
                <section className="simple-panel" aria-label="Tema I: Retorno y riesgo">
                  <header className="intec-panel-head">
                    <div>
                      <span className="intec-unit-tag">Tema I · Retorno y Riesgo</span>
                      <h2>3. Retorno, volatilidad y efecto diversificación</h2>
                    </div>
                    <button type="button" className="intec-btn-ghost" aria-expanded={showFormulas1}
                      onClick={() => setShowFormulas1(v => !v)}>
                      {showFormulas1 ? 'Ocultar fórmulas' : 'ⓘ Ver fórmulas'}
                    </button>
                  </header>

                  {showFormulas1 && (
                    <div className="intec-formulas">
                      <div><b>Retorno aritmético anualizado:</b> μ_anual = r̄ · ppy (con ppy = {dataset.ppy} periodos/año).</div>
                      <div><b>CAGR (geométrico):</b> (∏(1 + r_t))^(ppy/T) − 1. Mide el crecimiento compuesto real.</div>
                      <div><b>Varianza y volatilidad de cartera:</b> σ_p² = wᵀ Σ w; σ_p = √(wᵀ Σ_anual w).</div>
                      <div><b>Ratio de diversificación:</b> DR = (∑ |w_i| σ_i) / σ_p. Cuando las correlaciones son menores que 1, DR &gt; 1 y el riesgo del portafolio es menor que el promedio ponderado de sus activos.</div>
                    </div>
                  )}

                  <div className="intec-kpis">
                    <div>
                      <small>Retorno Anual (Arit.)</small>
                      <strong className={riskResult.stats.annReturnArith >= 0 ? 'up' : 'down'}>
                        {fmtPct(riskResult.stats.annReturnArith, 2, true)}
                      </strong>
                      <em>CAGR compuesto: {fmtPct(riskResult.stats.annReturnGeom, 2, true)}</em>
                    </div>
                    <div>
                      <small>Volatilidad Anual (σp)</small>
                      <strong>{fmtPct(riskResult.stats.volAnn, 2)}</strong>
                      <em>Varianza anual: {fmtNum(riskResult.stats.varAnn, 4)}</em>
                    </div>
                    <div>
                      <small>Ahorro por Diversificación</small>
                      <strong className="up">−{fmtPct(riskResult.stats.riskReductionPct, 1)}</strong>
                      <em>DR: {fmtNum(riskResult.stats.diversificationRatio, 2)}x (vs. {fmtPct(riskResult.stats.weightedAvgVol, 1)} sin div.)</em>
                    </div>
                    <div>
                      <small>Ratio de Sharpe</small>
                      <strong>{fmtNum(riskResult.stats.sharpe, 2)}</strong>
                      <em>Drawdown máx.: −{fmtPct(riskResult.stats.maxDrawdown, 1)}</em>
                    </div>
                  </div>

                  {/* Gráfico Base 100 */}
                  <div className="intec-subblock">
                    <div className="intec-subblock-head">
                      <h3>Evolución comparada (Base 100 = {fmtDate(dataset.startTime)})</h3>
                      <div className="intec-chip-legend">
                        <button type="button" className={!focusTicker ? 'active' : ''} onClick={() => setFocusTicker(null)}>
                          <i style={{ background: 'var(--text-0)' }} />Portafolio ({fmtNum(riskResult.base100[riskResult.base100.length - 1], 1)})
                        </button>
                        {dataset.assets.map((a, idx) => (
                          <button key={a.ticker} type="button"
                            className={focusTicker === a.ticker ? 'active' : ''}
                            onClick={() => setFocusTicker(cur => (cur === a.ticker ? null : a.ticker))}>
                            <i style={{ background: COLORS[idx % COLORS.length] }} />
                            {a.ticker} ({fmtNum(a.base100[a.base100.length - 1], 1)})
                          </button>
                        ))}
                      </div>
                    </div>
                    <Base100Chart dataset={dataset} portfolioBase100={riskResult.base100} focusTicker={focusTicker} />
                  </div>

                  {/* Tabla estadística completa por activo */}
                  <div className="intec-table-wrap">
                    <table className="simple-table intec-table">
                      <thead>
                        <tr>
                          <th>Activo</th>
                          <th>Peso</th>
                          <th>Precio</th>
                          <th title="Media aritmética por periodo">Ret. {freqDef.shortLabel}</th>
                          <th title="Media aritmética anualizada">Ret. anual</th>
                          <th title="Tasa de crecimiento anual compuesta">CAGR</th>
                          <th title="Desviación estándar anualizada">Volatilidad</th>
                          <th title="Varianza anualizada">Varianza</th>
                          <th title="Asimetría de los retornos (negativa = cola izquierda más larga)">Asimetría</th>
                          <th title="Exceso de curtosis (>0 indica colas más pesadas que la Normal)">Curtosis</th>
                          <th title="Correlación media con el resto de activos">Corr. media</th>
                          <th title="Porcentaje de la volatilidad total del portafolio explicado por este activo">Aporte riesgo</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dataset.assets.map((a, i) => {
                          const rc = riskResult.riskContributions[i];
                          return (
                            <tr key={a.ticker} className={focusTicker === a.ticker ? 'sel' : ''}
                              onClick={() => setFocusTicker(cur => (cur === a.ticker ? null : a.ticker))}>
                              <td className="tk">
                                <i className="intec-dot" style={{ background: COLORS[i % COLORS.length] }} />
                                <b>{a.ticker}</b>
                              </td>
                              <td>{fmtPct(rc.weight, 1)}</td>
                              <td>{fmtNum(a.lastPrice, 2)}</td>
                              <td className={a.stats.meanPeriod >= 0 ? 'up' : 'down'}>{fmtPct(a.stats.meanPeriod, 2, true)}</td>
                              <td className={a.stats.annReturnArith >= 0 ? 'up' : 'down'}>{fmtPct(a.stats.annReturnArith, 2, true)}</td>
                              <td className={a.stats.annReturnGeom >= 0 ? 'up' : 'down'}>{fmtPct(a.stats.annReturnGeom, 2, true)}</td>
                              <td>{fmtPct(a.stats.volAnn, 2)}</td>
                              <td>{fmtNum(a.stats.varAnn, 4)}</td>
                              <td>{fmtNum(a.stats.skewness, 2)}</td>
                              <td>{fmtNum(a.stats.excessKurtosis, 2)}</td>
                              <td>{fmtNum(a.avgCorr, 2)}</td>
                              <td><b>{fmtPct(rc.pcr, 1)}</b></td>
                            </tr>
                          );
                        })}
                        <tr className="intec-summary-row">
                          <td className="tk"><b>PORTAFOLIO</b></td>
                          <td>100,0 %</td>
                          <td>—</td>
                          <td className={riskResult.stats.meanPeriod >= 0 ? 'up' : 'down'}>{fmtPct(riskResult.stats.meanPeriod, 2, true)}</td>
                          <td className={riskResult.stats.annReturnArith >= 0 ? 'up' : 'down'}>{fmtPct(riskResult.stats.annReturnArith, 2, true)}</td>
                          <td className={riskResult.stats.annReturnGeom >= 0 ? 'up' : 'down'}>{fmtPct(riskResult.stats.annReturnGeom, 2, true)}</td>
                          <td><b>{fmtPct(riskResult.stats.volAnn, 2)}</b></td>
                          <td>{fmtNum(riskResult.stats.varAnn, 4)}</td>
                          <td>{fmtNum(riskResult.stats.skewness, 2)}</td>
                          <td>{fmtNum(riskResult.stats.excessKurtosis, 2)}</td>
                          <td>{fmtNum(dataset.avgCorr, 2)}</td>
                          <td><b>100,0 %</b></td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </section>

                {/* 4. Tema II: Matrices de Correlación / Covarianza y Contribución al Riesgo */}
                <section className="simple-panel" aria-label="Tema II: Matrices y contribución al riesgo">
                  <header className="intec-panel-head">
                    <div>
                      <span className="intec-unit-tag">Tema II · Correlación y Descomposición del Riesgo</span>
                      <h2>4. Matrices de correlación / covarianza y aporte al riesgo</h2>
                    </div>
                    <div className="simple-switch intec-pill-group" role="group" aria-label="Tipo de matriz">
                      <button type="button" aria-pressed={matrixView === 'corr'} onClick={() => setMatrixView('corr')}>Correlaciones</button>
                      <button type="button" aria-pressed={matrixView === 'covAnn'} onClick={() => setMatrixView('covAnn')}>Covarianza anual</button>
                      <button type="button" aria-pressed={matrixView === 'covPeriod'} onClick={() => setMatrixView('covPeriod')}>Covarianza ({freqDef.shortLabel})</button>
                    </div>
                  </header>

                  <div className="intec-two-col">
                    {/* Columna izquierda: Matriz */}
                    <div className="intec-subblock">
                      <div className="intec-table-wrap">
                        <table className="intec-matrix" aria-label="Matriz de correlaciones y covarianzas">
                          <thead>
                            <tr>
                              <th />
                              {dataset.assets.map(a => <th key={a.ticker}>{a.ticker}</th>)}
                            </tr>
                          </thead>
                          <tbody>
                            {dataset.assets.map((rowAsset, i) => (
                              <tr key={rowAsset.ticker}>
                                <th>{rowAsset.ticker}</th>
                                {dataset.assets.map((colAsset, j) => {
                                  const val = matrixView === 'corr'
                                    ? dataset.corr[i][j]
                                    : matrixView === 'covAnn'
                                      ? dataset.covAnn[i][j]
                                      : dataset.covPeriod[i][j];
                                  const isDiag = i === j;
                                  const bg = matrixView === 'corr' ? corrCellBg(val, isDiag) : (isDiag ? 'var(--bg-2)' : 'transparent');
                                  const label = matrixView === 'corr'
                                    ? fmtNum(val, 2)
                                    : matrixView === 'covAnn'
                                      ? fmtNum(val, 4)
                                      : fmtNum(val, 5);
                                  return (
                                    <td key={colAsset.ticker} style={{ background: bg }} className={isDiag ? 'diag' : ''}>
                                      {label}
                                    </td>
                                  );
                                })}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      {corrExtremes && (
                        <p className="intec-note">
                          Correlación promedio entre pares: <b>{fmtNum(dataset.avgCorr, 2)}</b>.
                          Par más correlacionado: <b>{corrExtremes.hi.a}/{corrExtremes.hi.b}</b> ({fmtNum(corrExtremes.hi.rho, 2)}).
                          Mejor diversificador: <b>{corrExtremes.lo.a}/{corrExtremes.lo.b}</b> ({fmtNum(corrExtremes.lo.rho, 2)}).
                        </p>
                      )}
                    </div>

                    {/* Columna derecha: Peso en capital vs. Contribución al Riesgo (PCR) */}
                    <div className="intec-subblock">
                      <h3>Peso en capital vs. Contribución al riesgo (PCR)</h3>
                      <p className="intec-note">Un activo con peso moderado pero alta volatilidad y correlación positiva puede explicar la mayor parte del riesgo total.</p>
                      <div className="intec-rc-list">
                        {riskResult.riskContributions.map((rc, i) => {
                          const wPct = Math.max(0, Math.min(100, rc.weight * 100));
                          const rPct = Math.max(0, Math.min(100, rc.pcr * 100));
                          return (
                            <div key={rc.ticker} className="intec-rc-item">
                              <div className="intec-rc-head">
                                <span><i className="intec-dot" style={{ background: COLORS[i % COLORS.length] }} /><b>{rc.ticker}</b></span>
                                <small>Peso {fmtPct(rc.weight, 1)} · Riesgo <b>{fmtPct(rc.pcr, 1)}</b> (MCR {fmtPct(rc.mcr, 1)})</small>
                              </div>
                              <div className="intec-rc-bars">
                                <div className="intec-rc-track" title={`Peso en capital: ${fmtPct(rc.weight, 1)}`}>
                                  <span style={{ width: `${wPct}%`, background: 'var(--text-3)' }} />
                                </div>
                                <div className="intec-rc-track" title={`Contribución al riesgo: ${fmtPct(rc.pcr, 1)}`}>
                                  <span style={{ width: `${rPct}%`, background: rc.pcr > rc.weight * 1.25 ? 'var(--red)' : COLORS[i % COLORS.length] }} />
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </section>

                {/* 5. Tema II.9: Valor en Riesgo (VaR) y CVaR (Expected Shortfall) */}
                <section className="simple-panel" aria-label="Tema II: Valor en Riesgo VaR y CVaR">
                  <header className="intec-panel-head">
                    <div>
                      <span className="intec-unit-tag">Tema II.9 · Riesgo de Mercado</span>
                      <h2>5. Valor en Riesgo (VaR) y Expected Shortfall (CVaR)</h2>
                    </div>
                    <button type="button" className="intec-btn-ghost" aria-expanded={showFormulas2}
                      onClick={() => setShowFormulas2(v => !v)}>
                      {showFormulas2 ? 'Ocultar fórmulas' : 'ⓘ Ver fórmulas'}
                    </button>
                  </header>

                  {showFormulas2 && (
                    <div className="intec-formulas">
                      <div><b>VaR Paramétrico (Normal):</b> VaR_α = −(μ·h − z_α · σ·√h). Asume retornos normales; z_95% = 1,645 y z_99% = 2,326.</div>
                      <div><b>VaR Histórico (No paramétrico):</b> cuantil empírico (1 − α) de los retornos observados del portafolio, sin asumir normalidad.</div>
                      <div><b>VaR Monte Carlo:</b> simula 10.000 escenarios multivariados correlacionados mediante descomposición de Cholesky (L·Lᵀ = Σ).</div>
                      <div><b>CVaR (Expected Shortfall):</b> pérdida promedio condicional cuando la pérdida excede el VaR. Captura el riesgo de colas pesadas.</div>
                    </div>
                  )}

                  <div className="intec-var-controls">
                    <div className="intec-field">
                      <span>Nivel de confianza (α)</span>
                      <div className="simple-switch intec-pill-group" role="group" aria-label="Nivel de confianza VaR">
                        {core.CONFIDENCE_LEVELS.map(c => (
                          <button key={c} type="button" aria-pressed={confidence === c} onClick={() => setConfidence(c)}>
                            {Math.round(c * 100)} %
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="intec-field">
                      <span>Horizonte de riesgo (h)</span>
                      <div className="simple-switch intec-pill-group" role="group" aria-label="Horizonte VaR">
                        {freqDef.horizons.map(h => (
                          <button key={h.id} type="button" aria-pressed={horizonPeriods === h.id} onClick={() => setHorizonPeriods(h.id)}>
                            {h.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="intec-field intec-seed-field">
                      <span>Semilla Monte Carlo</span>
                      <input type="number" min="1" max="999999" value={mcSeed}
                        aria-label="Semilla Monte Carlo"
                        onChange={e => setMcSeed(Math.max(1, Math.round(Number(e.target.value) || 42)))} />
                    </label>
                  </div>

                  {/* Tarjetas de los 3 métodos de VaR */}
                  <div className="intec-var-cards">
                    <article className="intec-var-card">
                      <span className="intec-var-tag amber">Método 1 · Paramétrico (Normal)</span>
                      <strong>−{fmtMoney(riskResult.varAnalysis.parametric.varAmt)}</strong>
                      <p className="intec-var-pct">VaR {Math.round(confidence * 100)} % ({activeHorizonLabel}): <b>−{fmtPct(riskResult.varAnalysis.parametric.varPct, 2)}</b></p>
                      <div className="intec-var-es">
                        <span>CVaR / Expected Shortfall</span>
                        <b>−{fmtMoney(riskResult.varAnalysis.parametric.cvarAmt)} (−{fmtPct(riskResult.varAnalysis.parametric.cvarPct, 2)})</b>
                      </div>
                      <small>z = {fmtNum(riskResult.varAnalysis.parametric.zScore, 3)} · σ_h = {fmtPct(riskResult.varAnalysis.parametric.horizonVol, 2)}</small>
                    </article>

                    <article className="intec-var-card">
                      <span className="intec-var-tag red">Método 2 · Histórico (Empírico)</span>
                      <strong>−{fmtMoney(riskResult.varAnalysis.historical.varAmt)}</strong>
                      <p className="intec-var-pct">VaR {Math.round(confidence * 100)} % ({activeHorizonLabel}): <b>−{fmtPct(riskResult.varAnalysis.historical.varPct, 2)}</b></p>
                      <div className="intec-var-es">
                        <span>CVaR / Expected Shortfall</span>
                        <b>−{fmtMoney(riskResult.varAnalysis.historical.cvarAmt)} (−{fmtPct(riskResult.varAnalysis.historical.cvarPct, 2)})</b>
                      </div>
                      <small>
                        {riskResult.varAnalysis.historical.sampleCount} observaciones · {riskResult.varAnalysis.historical.tailCount} en la cola
                        {riskResult.varAnalysis.historical.scaledBySqrtH ? ' (escalado por √h)' : ''}
                      </small>
                    </article>

                    <article className="intec-var-card">
                      <span className="intec-var-tag accent">Método 3 · Monte Carlo (Cholesky)</span>
                      <strong>−{fmtMoney(riskResult.varAnalysis.monteCarlo.varAmt)}</strong>
                      <p className="intec-var-pct">VaR {Math.round(confidence * 100)} % ({activeHorizonLabel}): <b>−{fmtPct(riskResult.varAnalysis.monteCarlo.varPct, 2)}</b></p>
                      <div className="intec-var-es">
                        <span>CVaR / Expected Shortfall</span>
                        <b>−{fmtMoney(riskResult.varAnalysis.monteCarlo.cvarAmt)} (−{fmtPct(riskResult.varAnalysis.monteCarlo.cvarPct, 2)})</b>
                      </div>
                      <small>{riskResult.varAnalysis.monteCarlo.sims.toLocaleString('es-ES')} escenarios · semilla {riskResult.varAnalysis.monteCarlo.seed}</small>
                    </article>
                  </div>

                  {/* Interpretación didáctica */}
                  <div className="intec-interpretation">
                    <b>Lectura en clase:</b> Con un <b>{Math.round(confidence * 100)} %</b> de confianza sobre un capital de <b>{fmtMoney(capital)}</b>, la pérdida histórica máxima esperada en <b>{activeHorizonLabel}</b> no superaría <b>{fmtMoney(riskResult.varAnalysis.historical.varAmt)}</b> ({fmtPct(riskResult.varAnalysis.historical.varPct, 2)}). En el peor <b>{Math.round((1 - confidence) * 100)} %</b> de los casos, la pérdida promedio observada (CVaR) fue de <b>{fmtMoney(riskResult.varAnalysis.historical.cvarAmt)}</b> ({fmtPct(riskResult.varAnalysis.historical.cvarPct, 2)}).
                  </div>

                  <VarHistogramChart varAnalysis={riskResult.varAnalysis} horizonLabel={activeHorizonLabel} />
                </section>
              </>
            )}
          </>
        )}
      </div>
    );
  }

  window.StockScannerUI.IntecMode = IntecMode;
})();
