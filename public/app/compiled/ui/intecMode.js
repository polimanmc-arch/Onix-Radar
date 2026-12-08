"use strict";
// intecMode.js — Modo académico INTEC para la asignatura LIF305 (Portafolios e Instrumentos de Inversión).
// Organizado según las 5 unidades del programa:
//   • Temas I y II: Retorno, Riesgo, Matrices de Correlación/Covarianza, Contribución al Riesgo y VaR/CVaR.
//   • Tema III: Frontera eficiente exacta (con/sin cortos), CAL, Teorema de Separación y aversión al riesgo.
//   • Tema IV: CAPM, CML, SML, Regresión Beta (SCL), riesgo sistemático vs. idiosincrático y Costo de Capital (Ke/WACC).
//   • Tema V: TWRR vs. MWRR (TIR), Jensen, Treynor, Sharpe, Modigliani M², Tracking Error, IR, Monitoreo y Casos JSON.
window.StockScannerUI = window.StockScannerUI || {};
(function () {
    const { useState, useMemo, useCallback, useRef, memo } = React;
    const analytics = () => { var _a; return (_a = window.StockScannerCore) === null || _a === void 0 ? void 0 : _a.IntecAnalytics; };
    const frontierCore = () => { var _a; return (_a = window.StockScannerCore) === null || _a === void 0 ? void 0 : _a.IntecFrontier; };
    const capmCore = () => { var _a; return (_a = window.StockScannerCore) === null || _a === void 0 ? void 0 : _a.IntecCapm; };
    const evalCore = () => { var _a; return (_a = window.StockScannerCore) === null || _a === void 0 ? void 0 : _a.IntecEvaluation; };
    const SAVED_CASES_KEY = 'onix_intec_saved_cases_v1';
    const COLORS = [
        '#3da5ff', '#22c98a', '#f5a524', '#a97cf8', '#ef4c5a',
        '#4cd6ff', '#ff7bb0', '#9bd34d', '#ffd15c', '#6b83f7',
        '#2ec4a6', '#e8577c', '#ff8c42', '#7fd1b9', '#c084fc',
    ];
    const UNITS = [
        { id: 'u12', badge: 'Temas I–II', title: 'Retorno, Riesgo y VaR', weeks: 'Sem. 1–4', ready: true },
        { id: 'u3', badge: 'Tema III', title: 'Frontera y Tasa Cierta', weeks: 'Sem. 5–6', ready: true },
        { id: 'u4', badge: 'Tema IV', title: 'CAPM, CML y SML', weeks: 'Sem. 7–8', ready: true },
        { id: 'u5', badge: 'Tema V', title: 'Evaluación y Monitoreo', weeks: 'Sem. 9–10', ready: true },
    ];
    function loadSavedCases() {
        try {
            const arr = JSON.parse(localStorage.getItem(SAVED_CASES_KEY) || '[]');
            return Array.isArray(arr) ? arr : [];
        }
        catch {
            return [];
        }
    }
    function saveSavedCases(list) {
        try {
            localStorage.setItem(SAVED_CASES_KEY, JSON.stringify((list || []).slice(0, 20)));
        }
        catch { }
    }
    const fmtPct = (v, d = 2, sign = false) => {
        if (!Number.isFinite(v))
            return '—';
        const prefix = sign && v > 0 ? '+' : '';
        return prefix + (v * 100).toFixed(d).replace('.', ',') + ' %';
    };
    const fmtNum = (v, d = 2) => (Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');
    const fmtMoney = v => (Number.isFinite(v) ? '$' + Math.round(v).toLocaleString('es-ES') : '—');
    const fmtDate = ts => (ts ? new Date(ts * 1000).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
    const fmtShortDate = ts => (ts ? new Date(ts * 1000).toLocaleDateString('es-ES', { month: 'short', year: '2-digit' }) : '');
    function parseTickersInput(text) {
        const raw = String(text || '').toUpperCase().split(/[\s,;|\n\r]+/).map(s => s.trim()).filter(Boolean);
        const clean = [];
        for (const t of raw) {
            if (/^[A-Z0-9.^=\-]{1,14}$/.test(t) && !clean.includes(t))
                clean.push(t);
        }
        return clean.slice(0, 15);
    }
    // Color de fondo para celdas de la matriz de correlaciones (-1 diversificación verde/azul → +1 concentración rojo/ámbar).
    function corrCellBg(rho, isDiag) {
        if (isDiag)
            return 'var(--bg-2)';
        if (!Number.isFinite(rho))
            return 'transparent';
        const mag = Math.min(1, Math.abs(rho));
        if (rho >= 0)
            return `rgba(239, 76, 90, ${(0.08 + mag * 0.34).toFixed(2)})`;
        return `rgba(34, 201, 138, ${(0.08 + mag * 0.34).toFixed(2)})`;
    }
    // Gráfico SVG de evolución comparada en Base 100 (activos individuales + portafolio ponderado).
    const Base100Chart = memo(function Base100Chart({ dataset, portfolioBase100, focusTicker }) {
        const W = 700, H = 260, padL = 52, padR = 16, padT = 14, padB = 28;
        const times = dataset.times || [];
        const nPts = times.length;
        if (nPts < 2)
            return null;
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
        return (React.createElement("figure", { className: "intec-chart" },
            React.createElement("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Evoluci\u00F3n en Base 100 de los activos y el portafolio" },
                ticks.map(v => (React.createElement("g", { key: v.toFixed(2) },
                    React.createElement("line", { x1: padL, x2: W - padR, y1: y(v), y2: y(v), stroke: Math.abs(v - 100) < 0.5 ? 'var(--text-3)' : 'var(--border)', strokeDasharray: Math.abs(v - 100) < 0.5 ? '4 4' : '0', strokeWidth: "1" }),
                    React.createElement("text", { x: padL - 8, y: y(v) + 4, textAnchor: "end", fontSize: "11", fill: "var(--text-2)" }, Math.round(v))))),
                dataset.assets.map((a, idx) => {
                    const focused = !focusTicker || focusTicker === a.ticker;
                    return (React.createElement("path", { key: a.ticker, d: toPath(a.base100), fill: "none", stroke: COLORS[idx % COLORS.length], strokeWidth: focusTicker === a.ticker ? 2.6 : 1.5, opacity: focused ? 0.85 : 0.18, strokeLinejoin: "round" }));
                }),
                React.createElement("path", { d: toPath(portfolioBase100), fill: "none", stroke: "var(--text-0)", strokeWidth: "3.2", strokeLinejoin: "round" }),
                React.createElement("text", { x: padL, y: H - 6, fontSize: "11", fill: "var(--text-2)" }, fmtShortDate(times[0])),
                React.createElement("text", { x: (padL + W - padR) / 2, y: H - 6, fontSize: "11", fill: "var(--text-2)", textAnchor: "middle" }, fmtShortDate(times[Math.floor(nPts / 2)])),
                React.createElement("text", { x: W - padR, y: H - 6, fontSize: "11", fill: "var(--text-2)", textAnchor: "end" }, fmtShortDate(times[nPts - 1])))));
    });
    // Histograma SVG de distribución de retornos del portafolio con curva Normal teórica y líneas de VaR / CVaR.
    const VarHistogramChart = memo(function VarHistogramChart({ varAnalysis, horizonLabel }) {
        var _a;
        const hist = varAnalysis === null || varAnalysis === void 0 ? void 0 : varAnalysis.histogram;
        if (!((_a = hist === null || hist === void 0 ? void 0 : hist.bins) === null || _a === void 0 ? void 0 : _a.length))
            return null;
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
        return (React.createElement("figure", { className: "intec-chart" },
            React.createElement("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `Distribución de retornos del portafolio (${horizonLabel}) con umbrales de VaR y CVaR` },
                React.createElement("rect", { x: padL, y: padT, width: Math.max(0, clampX(histCut) - padL), height: baseY - padT, fill: "rgba(239, 76, 90, 0.10)" }),
                min < 0 && max > 0 && (React.createElement("line", { x1: x(0), x2: x(0), y1: padT, y2: baseY, stroke: "var(--border)", strokeDasharray: "3 3", strokeWidth: "1" })),
                bins.map((b, i) => {
                    const x0 = x(b.from);
                    const x1 = x(b.to);
                    const bw = Math.max(2, x1 - x0 - 2);
                    const bh = Math.max(0, baseY - y(b.density));
                    return (React.createElement("rect", { key: i, x: x0 + 1, y: y(b.density), width: bw, height: bh, rx: "2", fill: b.isTail ? 'var(--red)' : 'var(--accent)', opacity: b.isTail ? 0.78 : 0.45 }));
                }),
                React.createElement("path", { d: normalPath, fill: "none", stroke: "var(--text-0)", strokeWidth: "2.2", strokeLinejoin: "round" }),
                React.createElement("line", { x1: clampX(histCut), x2: clampX(histCut), y1: padT, y2: baseY, stroke: "var(--red)", strokeWidth: "2", strokeDasharray: "5 3" }),
                React.createElement("text", { x: clampX(histCut) + 4, y: padT + 11, fontSize: "10.5", fontWeight: "700", fill: "var(--red)" }, "VaR Hist."),
                React.createElement("line", { x1: clampX(paramCut), x2: clampX(paramCut), y1: padT + 14, y2: baseY, stroke: "var(--amber)", strokeWidth: "2", strokeDasharray: "4 4" }),
                React.createElement("text", { x: clampX(paramCut) + 4, y: padT + 25, fontSize: "10.5", fontWeight: "700", fill: "var(--amber)" }, "VaR Norm."),
                histCvarCut >= min && (React.createElement(React.Fragment, null,
                    React.createElement("line", { x1: clampX(histCvarCut), x2: clampX(histCvarCut), y1: padT + 28, y2: baseY, stroke: "#ff6b9d", strokeWidth: "1.8", strokeDasharray: "2 3" }),
                    React.createElement("text", { x: clampX(histCvarCut) + 4, y: padT + 39, fontSize: "10", fontWeight: "700", fill: "#ff6b9d" }, "CVaR"))),
                React.createElement("line", { x1: padL, x2: W - padR, y1: baseY, y2: baseY, stroke: "var(--border)", strokeWidth: "1" }),
                tickVals.map((v, idx) => (React.createElement("text", { key: idx, x: clampX(v), y: H - 8, textAnchor: "middle", fontSize: "11", fill: "var(--text-2)" }, fmtPct(v, 1, true))))),
            React.createElement("figcaption", { className: "intec-legend" },
                React.createElement("span", null,
                    React.createElement("i", { style: { background: 'var(--accent)' } }),
                    "Retornos emp\u00EDricos"),
                React.createElement("span", null,
                    React.createElement("i", { style: { background: 'var(--red)' } }),
                    "Cola de p\u00E9rdidas (\u2264 VaR)"),
                React.createElement("span", null,
                    React.createElement("i", { style: { background: 'var(--text-0)' } }),
                    "Distribuci\u00F3n Normal te\u00F3rica"),
                React.createElement("span", null,
                    React.createElement("i", { style: { background: 'var(--amber)' } }),
                    "VaR Param\u00E9trico"))));
    });
    // Gráfico SVG interactivo del Tema III: Frontera Eficiente (con y sin cortos), CAL, activos y curva de indiferencia.
    const FrontierChart = memo(function FrontierChart({ frontier, separation, showLongOnly, showUnconstrained, showCal, showCloud, showIndifference, calRegime, activeHighlight, }) {
        var _a, _b, _c, _d;
        if (!(frontier === null || frontier === void 0 ? void 0 : frontier.ok))
            return null;
        const W = 740, H = 370, padL = 62, padR = 24, padT = 22, padB = 42;
        const tangency = (calRegime === 'unconstrained' && ((_a = frontier.unconstrained) === null || _a === void 0 ? void 0 : _a.tangencyValid))
            ? frontier.unconstrained.tangency
            : frontier.longOnly.tangency;
        // Determinar dominio X (volatilidad) e Y (retorno) con márgenes cómodos.
        const xVals = [0, frontier.current.vol, frontier.equalWeight.vol];
        const yVals = [frontier.rf, frontier.current.ret, frontier.equalWeight.ret];
        frontier.individualAssets.forEach(a => { xVals.push(a.vol); yVals.push(a.ret); });
        if (showLongOnly)
            frontier.longOnly.frontier.forEach(p => { xVals.push(p.vol); yVals.push(p.ret); });
        if (showUnconstrained && ((_b = frontier.unconstrained) === null || _b === void 0 ? void 0 : _b.ok)) {
            frontier.unconstrained.upper.forEach(p => { xVals.push(p.vol); yVals.push(p.ret); });
            frontier.unconstrained.lower.forEach(p => { xVals.push(p.vol); yVals.push(p.ret); });
        }
        if (showCal && tangency && tangency.ret > frontier.rf) {
            xVals.push(tangency.vol * 1.25);
            yVals.push(frontier.rf + 1.25 * (tangency.ret - frontier.rf));
        }
        if (separation) {
            xVals.push(separation.vol);
            yVals.push(separation.ret);
        }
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
        if (showCal && tangency && tangency.vol > 1e-9 && tangency.ret > frontier.rf) {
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
        if (showIndifference && separation) {
            const pts = [];
            for (let k = 0; k <= 36; k++) {
                const vol = (k / 36) * maxX;
                const ret = separation.utility + 0.5 * separation.riskAversion * vol * vol;
                if (ret >= minY && ret <= maxY)
                    pts.push({ vol, ret });
            }
            if (pts.length >= 2)
                indiffPath = pathFrom(pts);
        }
        const highlightRing = p => (React.createElement("circle", { cx: sx(p.vol), cy: sy(p.ret), r: "11", fill: "none", stroke: "var(--accent)", strokeWidth: "2", strokeDasharray: "3 2" }));
        return (React.createElement("figure", { className: "intec-chart intec-frontier-svg" },
            React.createElement("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Frontera eficiente de Markowitz con y sin ventas en corto y Recta de Asignaci\u00F3n de Capitales" },
                yTicks.map((v, i) => (React.createElement("g", { key: 'y' + i },
                    React.createElement("line", { x1: padL, x2: W - padR, y1: sy(v), y2: sy(v), stroke: "var(--border)", strokeWidth: "1" }),
                    React.createElement("text", { x: padL - 8, y: sy(v) + 4, textAnchor: "end", fontSize: "11", fill: "var(--text-2)" }, fmtPct(v, 1))))),
                xTicks.map((v, i) => (React.createElement("g", { key: 'x' + i },
                    React.createElement("line", { x1: sx(v), x2: sx(v), y1: padT, y2: H - padB, stroke: "var(--border)", strokeWidth: "1", strokeDasharray: i === 0 ? '0' : '3 3' }),
                    React.createElement("text", { x: sx(v), y: H - padB + 16, textAnchor: "middle", fontSize: "11", fill: "var(--text-2)" }, fmtPct(v, 1))))),
                minY < 0 && maxY > 0 && (React.createElement("line", { x1: padL, x2: W - padR, y1: sy(0), y2: sy(0), stroke: "var(--text-3)", strokeDasharray: "4 4", strokeWidth: "1" })),
                showCloud && frontier.cloud.map((pt, i) => (React.createElement("circle", { key: i, cx: sx(pt.vol), cy: sy(pt.ret), r: "1.7", fill: "var(--accent)", opacity: "0.22" }))),
                showUnconstrained && ((_c = frontier.unconstrained) === null || _c === void 0 ? void 0 : _c.ok) && (React.createElement(React.Fragment, null,
                    frontier.unconstrained.lower.length > 1 && (React.createElement("path", { d: pathFrom([frontier.unconstrained.gmv, ...frontier.unconstrained.lower]), fill: "none", stroke: "#a97cf8", strokeWidth: "1.4", strokeDasharray: "3 4", opacity: "0.55" })),
                    frontier.unconstrained.upper.length > 1 && (React.createElement("path", { d: pathFrom(frontier.unconstrained.upper), fill: "none", stroke: "#a97cf8", strokeWidth: "2.4", strokeDasharray: "7 4", strokeLinejoin: "round" })))),
                showLongOnly && frontier.longOnly.frontier.length > 1 && (React.createElement("path", { d: pathFrom(frontier.longOnly.frontier), fill: "none", stroke: "var(--green)", strokeWidth: "3.2", strokeLinejoin: "round" })),
                calLine && (React.createElement(React.Fragment, null,
                    React.createElement("line", { x1: calLine.x1, y1: calLine.y1, x2: calLine.x2, y2: calLine.y2, stroke: "var(--amber)", strokeWidth: "2.4", strokeDasharray: "6 3" }),
                    React.createElement("circle", { cx: sx(0), cy: sy(frontier.rf), r: "4.5", fill: "var(--amber)", stroke: "var(--bg-1)", strokeWidth: "1.5" }),
                    React.createElement("text", { x: sx(0) + 8, y: sy(frontier.rf) - 6, fontSize: "11", fontWeight: "700", fill: "var(--amber)" },
                        "Rf (",
                        fmtPct(frontier.rf, 1),
                        ")"))),
                indiffPath && (React.createElement("path", { d: indiffPath, fill: "none", stroke: "#ff7bb0", strokeWidth: "1.9", strokeDasharray: "4 3" })),
                frontier.individualAssets.map((a, i) => (React.createElement("g", { key: a.ticker },
                    React.createElement("circle", { cx: sx(a.vol), cy: sy(a.ret), r: "4.5", fill: COLORS[i % COLORS.length], stroke: "var(--bg-1)", strokeWidth: "1.4" }),
                    React.createElement("text", { x: sx(a.vol) + 7, y: sy(a.ret) + 4, fontSize: "10.5", fontWeight: "700", fill: "var(--text-1)" }, a.ticker)))),
                showUnconstrained && ((_d = frontier.unconstrained) === null || _d === void 0 ? void 0 : _d.ok) && (React.createElement(React.Fragment, null,
                    activeHighlight === 'uncGmv' && highlightRing(frontier.unconstrained.gmv),
                    React.createElement("rect", { x: sx(frontier.unconstrained.gmv.vol) - 4.5, y: sy(frontier.unconstrained.gmv.ret) - 4.5, width: "9", height: "9", fill: "#a97cf8", stroke: "var(--bg-1)", strokeWidth: "1.5" }),
                    frontier.unconstrained.tangencyValid && frontier.unconstrained.tangency.vol <= maxX && (React.createElement(React.Fragment, null,
                        activeHighlight === 'uncTan' && highlightRing(frontier.unconstrained.tangency),
                        React.createElement("circle", { cx: sx(frontier.unconstrained.tangency.vol), cy: sy(frontier.unconstrained.tangency.ret), r: "6", fill: "#a97cf8", stroke: "var(--bg-1)", strokeWidth: "1.8" }))))),
                showLongOnly && (React.createElement(React.Fragment, null,
                    activeHighlight === 'loGmv' && highlightRing(frontier.longOnly.gmv),
                    React.createElement("rect", { x: sx(frontier.longOnly.gmv.vol) - 5, y: sy(frontier.longOnly.gmv.ret) - 5, width: "10", height: "10", fill: "var(--green)", stroke: "var(--bg-1)", strokeWidth: "1.6" }),
                    activeHighlight === 'loTan' && highlightRing(frontier.longOnly.tangency),
                    React.createElement("circle", { cx: sx(frontier.longOnly.tangency.vol), cy: sy(frontier.longOnly.tangency.ret), r: "6.5", fill: "var(--amber)", stroke: "var(--bg-1)", strokeWidth: "2" }))),
                activeHighlight === 'eq' && highlightRing(frontier.equalWeight),
                React.createElement("circle", { cx: sx(frontier.equalWeight.vol), cy: sy(frontier.equalWeight.ret), r: "5", fill: "var(--text-2)", stroke: "var(--bg-1)", strokeWidth: "1.5" }),
                activeHighlight === 'current' && highlightRing(frontier.current),
                React.createElement("circle", { cx: sx(frontier.current.vol), cy: sy(frontier.current.ret), r: "6.5", fill: "var(--text-0)", stroke: "var(--accent)", strokeWidth: "2.4" }),
                showCal && separation && (React.createElement(React.Fragment, null,
                    activeHighlight === 'cal' && highlightRing(separation),
                    React.createElement("circle", { cx: sx(separation.vol), cy: sy(separation.ret), r: "7", fill: "#ff7bb0", stroke: "var(--bg-1)", strokeWidth: "2" }))),
                React.createElement("text", { x: (padL + W - padR) / 2, y: H - 6, textAnchor: "middle", fontSize: "12", fontWeight: "600", fill: "var(--text-1)" }, "Volatilidad Anualizada (\u03C3) \u2014 Riesgo Total"),
                React.createElement("text", { x: "16", y: (padT + H - padB) / 2, textAnchor: "middle", fontSize: "12", fontWeight: "600", fill: "var(--text-1)", transform: `rotate(-90 16 ${(padT + H - padB) / 2})` }, "Retorno Esperado Anual E(R)")),
            React.createElement("figcaption", { className: "intec-legend" },
                showLongOnly && React.createElement("span", null,
                    React.createElement("i", { style: { background: 'var(--green)' } }),
                    "Frontera solo compras (w \u2265 0)"),
                showUnconstrained && React.createElement("span", null,
                    React.createElement("i", { style: { background: '#a97cf8' } }),
                    "Frontera con ventas en corto"),
                showCal && React.createElement("span", null,
                    React.createElement("i", { style: { background: 'var(--amber)' } }),
                    "Recta CAL y Tangente (T)"),
                React.createElement("span", null,
                    React.createElement("i", { style: { background: 'var(--text-0)' } }),
                    "Mi Cartera actual"),
                showCal && separation && React.createElement("span", null,
                    React.createElement("i", { style: { background: '#ff7bb0' } }),
                    "Combinaci\u00F3n \u00F3ptima (C)"))));
    });
    // Sección completa del Tema III: Frontera Eficiente (con/sin cortos), CAL y Teorema de Separación.
    function Tema3Section({ dataset, loading, capital, riskFreePct, setRiskFreePct, rawWeights, onApplyWeights, onLoadDefault, onGoSetup, notify, }) {
        var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l;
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
            if (!(dataset === null || dataset === void 0 ? void 0 : dataset.ok) || !fc)
                return null;
            return fc.computeEfficientFrontier(dataset, rawWeights.map(w => (Number(w) || 0) / 100), {
                riskFreePct,
                nPoints: 48,
                cloudSize: 1000,
                seed: 42,
            });
        }, [dataset, rawWeights, riskFreePct, fc]);
        const effectiveRegime = (calRegime === 'unconstrained' && ((_a = frontier === null || frontier === void 0 ? void 0 : frontier.unconstrained) === null || _a === void 0 ? void 0 : _a.tangencyValid)) ? 'unconstrained' : 'longOnly';
        const activeTangency = effectiveRegime === 'unconstrained'
            ? (_b = frontier === null || frontier === void 0 ? void 0 : frontier.unconstrained) === null || _b === void 0 ? void 0 : _b.tangency
            : (_c = frontier === null || frontier === void 0 ? void 0 : frontier.longOnly) === null || _c === void 0 ? void 0 : _c.tangency;
        const separation = useMemo(() => {
            if (!activeTangency || !fc)
                return null;
            return fc.computeSeparationPortfolio(activeTangency, (Number(riskFreePct) || 0) / 100, sepMode === 'fraction'
                ? { riskyFraction: riskyFractionPct / 100, riskAversion }
                : { riskAversion });
        }, [activeTangency, riskFreePct, sepMode, riskyFractionPct, riskAversion, fc]);
        if (!(dataset === null || dataset === void 0 ? void 0 : dataset.ok) || !frontier) {
            return (React.createElement("section", { className: "simple-panel intec-upcoming", "aria-label": "Tema III: Frontera Eficiente" },
                React.createElement("span", { className: "intec-unit-tag" }, "Tema III \u00B7 Semanas 5\u20136"),
                React.createElement("h2", null, "Construcci\u00F3n de la Frontera Eficiente y Teorema de Separaci\u00F3n"),
                React.createElement("p", { className: "intec-sub" }, "Primero carga una cartera de activos para calcular su frontera eficiente (con y sin restricciones de ventas en corto), la Recta de Asignaci\u00F3n de Capitales (CAL) y el Teorema de Separaci\u00F3n."),
                React.createElement("div", { className: "intec-launch-row", style: { marginTop: 16 } },
                    React.createElement("button", { type: "button", className: "simple-play", disabled: loading, onClick: onLoadDefault }, loading ? 'Descargando datos…' : 'Cargar cartera seleccionada y construir frontera'),
                    React.createElement("button", { type: "button", className: "intec-btn-ghost", onClick: onGoSetup }, "Elegir activos en Temas I\u2013II"))));
        }
        const handleExportTema3 = () => {
            const csv = fc.exportTema3Csv(frontier, separation, effectiveRegime);
            const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = `INTEC_LIF305_Tema3_Frontera_${new Date().toISOString().slice(0, 10)}.csv`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 1000);
            if (notify)
                notify({ type: 'success', title: 'CSV Tema III descargado', message: 'Incluye portafolios óptimos, pesos y curvas de frontera eficiente.' });
        };
        const comparisonRows = [
            { id: 'current', label: 'Mi Cartera Actual', tag: 'Manual', port: frontier.current, canApply: false },
            { id: 'eq', label: 'Pesos Iguales (1/N)', tag: 'Referencia', port: frontier.equalWeight, canApply: true },
            { id: 'loGmv', label: 'Mínima Varianza Global (GMV)', tag: 'Solo compras', port: frontier.longOnly.gmv, canApply: true },
            { id: 'loTan', label: 'Portafolio Tangente (Máx. Sharpe)', tag: 'Solo compras', port: frontier.longOnly.tangency, canApply: true },
            ...(((_d = frontier.unconstrained) === null || _d === void 0 ? void 0 : _d.ok) ? [
                { id: 'uncGmv', label: 'Mínima Varianza (Con cortos)', tag: 'Sin restricción', port: frontier.unconstrained.gmv, canApply: false },
                ...(frontier.unconstrained.tangencyValid
                    ? [{ id: 'uncTan', label: 'Tangente / Máx. Sharpe (Con cortos)', tag: 'Sin restricción', port: frontier.unconstrained.tangency, canApply: false }]
                    : []),
            ] : []),
        ];
        return (React.createElement(React.Fragment, null,
            React.createElement("section", { className: "simple-panel", "aria-label": "Tema III: Frontera Eficiente y Recta CAL" },
                React.createElement("header", { className: "intec-panel-head" },
                    React.createElement("div", null,
                        React.createElement("span", { className: "intec-unit-tag" }, "Temas 3.1 \u2013 3.5 \u00B7 Frontera Eficiente y Restricci\u00F3n de Ventas en Corto"),
                        React.createElement("h2", null, "1. Frontera Eficiente de Markowitz y Recta CAL"),
                        React.createElement("p", { className: "intec-sub" },
                            "Compara el conjunto eficiente con restricci\u00F3n ",
                            React.createElement("em", null, "long-only"),
                            " (w \u2265 0) frente a ventas descubiertas permitidas, junto con la recta a tasa libre de riesgo.")),
                    React.createElement("div", { className: "intec-weight-actions" },
                        React.createElement("button", { type: "button", className: "intec-btn-ghost", "aria-expanded": showFormulas3, onClick: () => setShowFormulas3(v => !v) }, showFormulas3 ? 'Ocultar fórmulas' : 'ⓘ Ver fórmulas'),
                        React.createElement("button", { type: "button", className: "intec-btn-ghost", onClick: handleExportTema3 }, "Exportar CSV Tema III"))),
                showFormulas3 && (React.createElement("div", { className: "intec-formulas" },
                    React.createElement("div", null,
                        React.createElement("b", null, "Frontera sin restricciones (Markowitz-Merton):"),
                        " min \u00BD w\u1D40\u03A3w sujeto a w\u1D40\u03BC = \u03BC*, w\u1D401 = 1 \u21D2 \u03C3\u00B2(\u03BC*) = (A\u03BC*\u00B2 \u2212 2B\u03BC* + C) / (AC \u2212 B\u00B2)."),
                    React.createElement("div", null,
                        React.createElement("b", null, "Restricci\u00F3n de no ventas descubiertas (Tema 3.4):"),
                        " se a\u00F1ade w_i \u2265 0. El conjunto factible se contrae y la frontera nunca supera a la frontera sin cortos."),
                    React.createElement("div", null,
                        React.createElement("b", null, "Recta de Asignaci\u00F3n de Capitales (CAL, Temas 3.5\u20133.8):"),
                        " E(R_c) = R_f + [(E(R_T) \u2212 R_f) / \u03C3_T] \u00B7 \u03C3_c. Su pendiente es el Ratio de Sharpe m\u00E1ximo."),
                    React.createElement("div", null,
                        React.createElement("b", null, "Teorema de Separaci\u00F3n y Utilidad:"),
                        " y* = (E(R_T) \u2212 R_f) / (A \u00B7 \u03C3_T\u00B2). Todos los inversores mantienen las mismas proporciones relativas dentro de la cartera riesgosa T y s\u00F3lo var\u00EDan su peso y frente a R_f."))),
                React.createElement("div", { className: "intec-frontier-toolbar" },
                    React.createElement("label", { className: "intec-field intec-rf-inline" },
                        React.createElement("span", null, "Tasa libre de riesgo Rf (% anual)"),
                        React.createElement("input", { type: "number", min: "0", max: "25", step: "0.25", value: riskFreePct, "aria-label": "Tasa libre de riesgo Tema III", onChange: e => setRiskFreePct(Math.max(0, Math.min(25, Number(e.target.value) || 0))) })),
                    React.createElement("div", { className: "intec-field" },
                        React.createElement("span", null, "Capas del gr\u00E1fico"),
                        React.createElement("div", { className: "intec-toggle-row", role: "group", "aria-label": "Capas de la frontera eficiente" },
                            React.createElement("button", { type: "button", className: "intec-toggle-chip", "aria-pressed": showLongOnly, onClick: () => setShowLongOnly(v => !v) }, "Solo compras (w \u2265 0)"),
                            React.createElement("button", { type: "button", className: "intec-toggle-chip", "aria-pressed": showUnconstrained, onClick: () => setShowUnconstrained(v => !v) }, "Con cortos"),
                            React.createElement("button", { type: "button", className: "intec-toggle-chip", "aria-pressed": showCal, onClick: () => setShowCal(v => !v) }, "Recta CAL"),
                            React.createElement("button", { type: "button", className: "intec-toggle-chip", "aria-pressed": showCloud, onClick: () => setShowCloud(v => !v) }, "Nube aleatoria"),
                            React.createElement("button", { type: "button", className: "intec-toggle-chip", "aria-pressed": showIndifference, onClick: () => setShowIndifference(v => !v) }, "Curva indiferencia"))),
                    React.createElement("div", { className: "intec-field" },
                        React.createElement("span", null, "Tangente para la CAL"),
                        React.createElement("div", { className: "simple-switch intec-pill-group", role: "group", "aria-label": "R\u00E9gimen de tangencia" },
                            React.createElement("button", { type: "button", "aria-pressed": effectiveRegime === 'longOnly', onClick: () => setCalRegime('longOnly') }, "Solo compras"),
                            React.createElement("button", { type: "button", "aria-pressed": effectiveRegime === 'unconstrained', disabled: !((_e = frontier.unconstrained) === null || _e === void 0 ? void 0 : _e.tangencyValid), title: ((_f = frontier.unconstrained) === null || _f === void 0 ? void 0 : _f.tangencyValid) ? 'Usar portafolio tangente con ventas en corto' : 'No existe tangente eficiente con cortos cuando Rf ≥ E(R_GMV)', onClick: () => setCalRegime('unconstrained') }, "Con cortos")))),
                !((_g = frontier.unconstrained) === null || _g === void 0 ? void 0 : _g.tangencyValid) && (React.createElement("p", { className: "intec-note", style: { marginTop: 0, marginBottom: 12 } },
                    React.createElement("b", null, "Nota te\u00F3rica:"),
                    " Con Rf = ",
                    fmtPct(frontier.rf, 2),
                    " \u2265 retorno del GMV sin cortos (",
                    fmtPct((_j = (_h = frontier.unconstrained) === null || _h === void 0 ? void 0 : _h.gmv) === null || _j === void 0 ? void 0 : _j.ret, 2),
                    "), el punto tangente anal\u00EDtico cae en la rama ineficiente; por eso la CAL utiliza el portafolio tangente ",
                    React.createElement("em", null, "long-only"),
                    ".")),
                React.createElement("div", { className: "intec-kpis" },
                    React.createElement("div", null,
                        React.createElement("small", null, "GMV (Solo compras)"),
                        React.createElement("strong", null, fmtPct(frontier.longOnly.gmv.vol, 2)),
                        React.createElement("em", null,
                            "Retorno: ",
                            fmtPct(frontier.longOnly.gmv.ret, 2, true),
                            " \u00B7 Sharpe ",
                            fmtNum(frontier.longOnly.gmv.sharpe, 2))),
                    React.createElement("div", null,
                        React.createElement("small", null, "Tangente / M\u00E1x. Sharpe"),
                        React.createElement("strong", { className: "up" }, fmtNum(activeTangency === null || activeTangency === void 0 ? void 0 : activeTangency.sharpe, 2)),
                        React.createElement("em", null,
                            "E(R) ",
                            fmtPct(activeTangency === null || activeTangency === void 0 ? void 0 : activeTangency.ret, 2, true),
                            " \u00B7 \u03C3 ",
                            fmtPct(activeTangency === null || activeTangency === void 0 ? void 0 : activeTangency.vol, 2))),
                    React.createElement("div", null,
                        React.createElement("small", null, "Ganancia por permitir cortos"),
                        React.createElement("strong", null, ((_k = frontier.unconstrained) === null || _k === void 0 ? void 0 : _k.tangencyValid)
                            ? `+${fmtNum(Math.max(0, frontier.unconstrained.tangency.sharpe - frontier.longOnly.tangency.sharpe), 2)}`
                            : 'N/A'),
                        React.createElement("em", null, ((_l = frontier.unconstrained) === null || _l === void 0 ? void 0 : _l.ok)
                            ? `GMV con cortos σ: ${fmtPct(frontier.unconstrained.gmv.vol, 2)}`
                            : 'Sin datos')),
                    React.createElement("div", null,
                        React.createElement("small", null, "Brecha de Mi Cartera"),
                        React.createElement("strong", { className: frontier.current.sharpe >= frontier.longOnly.tangency.sharpe - 0.05 ? 'up' : '' }, fmtNum(frontier.current.sharpe - frontier.longOnly.tangency.sharpe, 2)),
                        React.createElement("em", null,
                            "Sharpe actual ",
                            fmtNum(frontier.current.sharpe, 2),
                            " vs. \u00F3ptimo ",
                            fmtNum(frontier.longOnly.tangency.sharpe, 2)))),
                React.createElement(FrontierChart, { frontier: frontier, separation: separation, showLongOnly: showLongOnly, showUnconstrained: showUnconstrained, showCal: showCal, showCloud: showCloud, showIndifference: showIndifference, calRegime: effectiveRegime, activeHighlight: activeHighlight })),
            separation && activeTangency && (React.createElement("section", { className: "simple-panel", "aria-label": "Tema III: Simulador del Teorema de Separaci\u00F3n" },
                React.createElement("header", { className: "intec-panel-head" },
                    React.createElement("div", null,
                        React.createElement("span", { className: "intec-unit-tag" }, "Temas 3.6 \u2013 3.8 \u00B7 Teorema de Separaci\u00F3n de Tobin"),
                        React.createElement("h2", null, "2. Combinaci\u00F3n con Activo Libre de Riesgo (Tasa Cierta Rf)"),
                        React.createElement("p", { className: "intec-sub" }, "Mueve el perfil de riesgo del inversor y comprueba que la mezcla interna de activos riesgosos permanece constante; s\u00F3lo cambia cu\u00E1nto se asigna a Rf frente al Portafolio Tangente.")),
                    React.createElement("div", { className: "simple-switch intec-pill-group", role: "group", "aria-label": "Modo del Teorema de Separaci\u00F3n" },
                        React.createElement("button", { type: "button", "aria-pressed": sepMode === 'fraction', onClick: () => setSepMode('fraction') }, "Elegir % en riesgoso (y)"),
                        React.createElement("button", { type: "button", "aria-pressed": sepMode === 'aversion', onClick: () => setSepMode('aversion') }, "Por aversi\u00F3n al riesgo (A)"))),
                React.createElement("div", { className: "intec-sep-grid" },
                    React.createElement("div", { className: "intec-sep-controls" },
                        sepMode === 'fraction' ? (React.createElement("label", { className: "intec-field" },
                            React.createElement("span", null,
                                "Proporci\u00F3n invertida en el Portafolio Tangente (y): ",
                                React.createElement("b", null,
                                    Math.round(riskyFractionPct),
                                    " %")),
                            React.createElement("input", { type: "range", min: "0", max: "150", step: "5", value: riskyFractionPct, "aria-label": "Porcentaje en el portafolio riesgoso", onChange: e => setRiskyFractionPct(Number(e.target.value)) }),
                            React.createElement("div", { className: "intec-range-marks" },
                                React.createElement("span", null, "0 % (100 % en Rf)"),
                                React.createElement("span", null, "100 % (Tangente T)"),
                                React.createElement("span", null, "150 % (Apalancado)")))) : (React.createElement("label", { className: "intec-field" },
                            React.createElement("span", null,
                                "Coeficiente de aversi\u00F3n al riesgo (A): ",
                                React.createElement("b", null, fmtNum(riskAversion, 1))),
                            React.createElement("input", { type: "range", min: "1", max: "12", step: "0.5", value: riskAversion, "aria-label": "Coeficiente de aversi\u00F3n al riesgo", onChange: e => setRiskAversion(Number(e.target.value)) }),
                            React.createElement("div", { className: "intec-range-marks" },
                                React.createElement("span", null, "1,0 (Agresivo)"),
                                React.createElement("span", null, "4,0 (Moderado)"),
                                React.createElement("span", null, "12,0 (Conservador)")),
                            React.createElement("small", null,
                                "Asignaci\u00F3n \u00F3ptima te\u00F3rica: y* = (E(R_T) \u2212 R_f) / (A\u00B7\u03C3_T\u00B2) = ",
                                React.createElement("b", null, fmtPct(separation.optimalY, 1)),
                                separation.optimalY > 1.5 ? ' (limitado a 150 % en el gráfico)' : '',
                                "."))),
                        React.createElement("div", { className: "intec-sep-kpis" },
                            React.createElement("div", null,
                                React.createElement("small", null, separation.isLeveraged ? 'Préstamo a tasa Rf' : 'Activo Libre de Riesgo (Rf)'),
                                React.createElement("strong", { className: separation.isLeveraged ? 'down' : '' }, fmtPct(separation.rfWeight, 1)),
                                React.createElement("em", null, fmtMoney(separation.rfWeight * capital))),
                            React.createElement("div", null,
                                React.createElement("small", null, "Portafolio Tangente (T)"),
                                React.createElement("strong", { className: "up" }, fmtPct(separation.y, 1)),
                                React.createElement("em", null, fmtMoney(separation.y * capital))),
                            React.createElement("div", null,
                                React.createElement("small", null, "Retorno / Riesgo Combinado (C)"),
                                React.createElement("strong", null, fmtPct(separation.ret, 2, true)),
                                React.createElement("em", null,
                                    "\u03C3 = ",
                                    fmtPct(separation.vol, 2),
                                    " \u00B7 Sharpe = ",
                                    fmtNum(separation.sharpe, 2)))),
                        React.createElement("div", { className: "intec-interpretation", style: { marginBottom: 0 } },
                            React.createElement("b", null, "Teorema de Separaci\u00F3n en acci\u00F3n:"),
                            ' ',
                            separation.isLeveraged
                                ? `Al invertir ${fmtPct(separation.y, 0)} en el portafolio tangente, el inversor se apalanca tomando prestado ${fmtMoney(Math.abs(separation.rfWeight) * capital)} a tasa Rf (${fmtPct(frontier.rf, 2)}).`
                                : separation.isLending
                                    ? `El inversor coloca ${fmtMoney(separation.rfWeight * capital)} en el activo libre de riesgo (${fmtPct(frontier.rf, 2)}) y ${fmtMoney(separation.y * capital)} en el portafolio tangente.`
                                    : 'El inversor coloca el 100 % de su capital exactamente en el Portafolio Tangente.',
                            ' ',
                            "Observa que el ",
                            React.createElement("b", null,
                                "Ratio de Sharpe (",
                                fmtNum(separation.sharpe, 2),
                                ")"),
                            " es id\u00E9ntico en cualquier punto de la CAL.")),
                    React.createElement("div", { className: "intec-sep-bars" },
                        React.createElement("h3", null, "Pesos efectivos (y \u00B7 w_T) vs. proporci\u00F3n interna en T (invariante)"),
                        React.createElement("div", { className: "intec-rc-list" },
                            React.createElement("div", { className: "intec-rc-item" },
                                React.createElement("div", { className: "intec-rc-head" },
                                    React.createElement("span", null,
                                        React.createElement("i", { className: "intec-dot", style: { background: 'var(--amber)' } }),
                                        React.createElement("b", null, "Activo Libre de Riesgo (Rf)")),
                                    React.createElement("small", null,
                                        React.createElement("b", null, fmtPct(separation.rfWeight, 1)),
                                        " (",
                                        fmtMoney(separation.rfWeight * capital),
                                        ")")),
                                React.createElement("div", { className: "intec-rc-track" },
                                    React.createElement("span", { style: { width: `${Math.min(100, Math.abs(separation.rfWeight) * 100)}%`, background: separation.isLeveraged ? 'var(--red)' : 'var(--amber)' } }))),
                            frontier.tickers.map((tk, i) => {
                                const relW = activeTangency.weights[i];
                                const effW = separation.assetWeights[i];
                                return (React.createElement("div", { key: tk, className: "intec-rc-item" },
                                    React.createElement("div", { className: "intec-rc-head" },
                                        React.createElement("span", null,
                                            React.createElement("i", { className: "intec-dot", style: { background: COLORS[i % COLORS.length] } }),
                                            React.createElement("b", null, tk)),
                                        React.createElement("small", null,
                                            "Total ",
                                            React.createElement("b", null, fmtPct(effW, 1)),
                                            " \u00B7 Dentro de T: ",
                                            fmtPct(relW, 1))),
                                    React.createElement("div", { className: "intec-rc-track" },
                                        React.createElement("span", { style: { width: `${Math.min(100, Math.abs(effW) * 100)}%`, background: effW < 0 ? 'var(--red)' : COLORS[i % COLORS.length] } }))));
                            })))))),
            React.createElement("section", { className: "simple-panel", "aria-label": "Tema III: Comparativa de portafolios \u00F3ptimos" },
                React.createElement("header", { className: "intec-panel-head" },
                    React.createElement("div", null,
                        React.createElement("span", { className: "intec-unit-tag" }, "Tema III \u00B7 Comparativa"),
                        React.createElement("h2", null, "3. Pesos y m\u00E9tricas de los portafolios clave"),
                        React.createElement("p", { className: "intec-sub" }, "Haz clic en cualquier fila para resaltarla en el gr\u00E1fico. Los valores negativos en rojo representan posiciones en corto (ventas descubiertas)."))),
                React.createElement("div", { className: "intec-table-wrap" },
                    React.createElement("table", { className: "simple-table intec-table" },
                        React.createElement("thead", null,
                            React.createElement("tr", null,
                                React.createElement("th", null, "Portafolio"),
                                React.createElement("th", null, "R\u00E9gimen"),
                                React.createElement("th", null, "Retorno anual"),
                                React.createElement("th", null, "Volatilidad"),
                                React.createElement("th", null, "Sharpe"),
                                frontier.tickers.map(tk => React.createElement("th", { key: tk }, tk)),
                                React.createElement("th", null, "Acci\u00F3n"))),
                        React.createElement("tbody", null, comparisonRows.map(r => (React.createElement("tr", { key: r.id, className: activeHighlight === r.id ? 'sel' : '', onClick: () => setActiveHighlight(r.id) },
                            React.createElement("td", null,
                                React.createElement("b", null, r.label)),
                            React.createElement("td", null,
                                React.createElement("span", { className: "intec-regime-tag" }, r.tag)),
                            React.createElement("td", { className: r.port.ret >= 0 ? 'up' : 'down' }, fmtPct(r.port.ret, 2, true)),
                            React.createElement("td", null, fmtPct(r.port.vol, 2)),
                            React.createElement("td", null,
                                React.createElement("b", null, fmtNum(r.port.sharpe, 2))),
                            r.port.weights.map((w, idx) => (React.createElement("td", { key: idx, className: w < -0.0005 ? 'down' : '' }, fmtPct(w, 1)))),
                            React.createElement("td", null, r.canApply ? (React.createElement("button", { type: "button", className: "intec-btn-mini", onClick: e => { if (e && typeof e.stopPropagation === 'function')
                                    e.stopPropagation(); onApplyWeights(r.port.weights, r.label); } }, "Usar pesos")) : React.createElement("span", { style: { color: 'var(--text-3)' } }, "\u2014")))))))))));
    }
    // Gráfico SVG de la Recta del Mercado de Títulos (SML): Beta vs. Retorno Esperado/Observado con conectores de Alfa.
    const SmlChart = memo(function SmlChart({ capm, selectedTarget, onSelectTarget }) {
        if (!(capm === null || capm === void 0 ? void 0 : capm.ok))
            return null;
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
        return (React.createElement("figure", { className: "intec-chart intec-frontier-svg" },
            React.createElement("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Recta del Mercado de T\u00EDtulos (SML) mostrando Beta frente a retorno esperado y alfa" },
                yTicks.map((v, i) => (React.createElement("g", { key: 'y' + i },
                    React.createElement("line", { x1: padL, x2: W - padR, y1: sy(v), y2: sy(v), stroke: "var(--border)", strokeWidth: "1" }),
                    React.createElement("text", { x: padL - 8, y: sy(v) + 4, textAnchor: "end", fontSize: "11", fill: "var(--text-2)" }, fmtPct(v, 1))))),
                xTicks.map((v, i) => (React.createElement("g", { key: 'x' + i },
                    React.createElement("line", { x1: sx(v), x2: sx(v), y1: padT, y2: H - padB, stroke: "var(--border)", strokeDasharray: "3 3", strokeWidth: "1" }),
                    React.createElement("text", { x: sx(v), y: H - padB + 16, textAnchor: "middle", fontSize: "11", fill: "var(--text-2)" }, fmtNum(v, 2))))),
                React.createElement("line", { x1: sx(0), x2: sx(0), y1: padT, y2: H - padB, stroke: "var(--text-3)", strokeWidth: "1.2" }),
                React.createElement("line", { x1: sx(1), x2: sx(1), y1: padT, y2: H - padB, stroke: "var(--amber)", strokeDasharray: "4 4", strokeWidth: "1.2", opacity: "0.65" }),
                React.createElement("line", { x1: sx(minB), y1: sy(smlY(minB)), x2: sx(maxB), y2: sy(smlY(maxB)), stroke: "var(--amber)", strokeWidth: "2.8" }),
                React.createElement("circle", { cx: sx(0), cy: sy(capm.rf), r: "4.5", fill: "var(--amber)", stroke: "var(--bg-1)", strokeWidth: "1.5" }),
                React.createElement("text", { x: sx(0) + 7, y: sy(capm.rf) - 7, fontSize: "10.5", fontWeight: "700", fill: "var(--amber)" }, "Rf"),
                React.createElement("rect", { x: sx(1) - 5, y: sy(capm.benchmark.expectedReturnAnn) - 5, width: "10", height: "10", fill: "var(--amber)", stroke: "var(--bg-1)", strokeWidth: "1.6" }),
                React.createElement("text", { x: sx(1) + 8, y: sy(capm.benchmark.expectedReturnAnn) + 4, fontSize: "10.5", fontWeight: "700", fill: "var(--amber)" },
                    "M (",
                    capm.benchmark.ticker,
                    ")"),
                allPoints.map(pt => {
                    const isSel = selectedTarget === pt.id;
                    const alphaColor = pt.alpha >= 0 ? 'var(--green)' : 'var(--red)';
                    return (React.createElement("g", { key: pt.id, style: { cursor: 'pointer' }, onClick: () => onSelectTarget(pt.id) },
                        React.createElement("line", { x1: sx(pt.beta), y1: sy(pt.capmRet), x2: sx(pt.beta), y2: sy(pt.ret), stroke: alphaColor, strokeWidth: isSel ? 2.4 : 1.5, strokeDasharray: "3 2", opacity: "0.85" }),
                        isSel && React.createElement("circle", { cx: sx(pt.beta), cy: sy(pt.ret), r: "11", fill: "none", stroke: "var(--accent)", strokeWidth: "2", strokeDasharray: "3 2" }),
                        React.createElement("circle", { cx: sx(pt.beta), cy: sy(pt.ret), r: pt.isPortfolio ? 7 : 5.5, fill: pt.color, stroke: pt.isPortfolio ? 'var(--accent)' : 'var(--bg-1)', strokeWidth: pt.isPortfolio ? 2.4 : 1.6 }),
                        React.createElement("text", { x: sx(pt.beta) + 8, y: sy(pt.ret) - 4, fontSize: "11", fontWeight: "700", fill: pt.isPortfolio ? 'var(--text-0)' : 'var(--text-1)' }, pt.label)));
                }),
                React.createElement("text", { x: (padL + W - padR) / 2, y: H - 6, textAnchor: "middle", fontSize: "12", fontWeight: "600", fill: "var(--text-1)" }, "Coeficiente Beta (\u03B2) \u2014 Riesgo Sistem\u00E1tico"),
                React.createElement("text", { x: "16", y: (padT + H - padB) / 2, textAnchor: "middle", fontSize: "12", fontWeight: "600", fill: "var(--text-1)", transform: `rotate(-90 16 ${(padT + H - padB) / 2})` }, "Retorno Anual E(R)")),
            React.createElement("figcaption", { className: "intec-legend" },
                React.createElement("span", null,
                    React.createElement("i", { style: { background: 'var(--amber)' } }),
                    "Recta SML de equilibrio CAPM"),
                React.createElement("span", null,
                    React.createElement("i", { style: { background: 'var(--green)' } }),
                    "Alfa > 0 (Infravalorado: arriba de la SML)"),
                React.createElement("span", null,
                    React.createElement("i", { style: { background: 'var(--red)' } }),
                    "Alfa < 0 (Sobrevalorado: debajo de la SML)"),
                React.createElement("span", null,
                    React.createElement("i", { style: { background: 'var(--text-0)' } }),
                    "Mi Cartera actual"))));
    });
    // Gráfico SVG de la Línea Característica de Títulos (SCL): dispersión de retornos en exceso vs. mercado + recta OLS.
    const SclRegressionChart = memo(function SclRegressionChart({ target, benchmarkTicker, freqShort }) {
        var _a;
        if (!((_a = target === null || target === void 0 ? void 0 : target.scatter) === null || _a === void 0 ? void 0 : _a.length))
            return null;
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
        return (React.createElement("figure", { className: "intec-chart" },
            React.createElement("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `Regresión SCL de ${target.ticker} frente a ${benchmarkTicker}` },
                React.createElement("line", { x1: padL, x2: W - padR, y1: sy(0), y2: sy(0), stroke: "var(--border)", strokeWidth: "1.2" }),
                React.createElement("line", { x1: sx(0), x2: sx(0), y1: padT, y2: H - padB, stroke: "var(--border)", strokeWidth: "1.2" }),
                target.scatter.map((pt, idx) => (React.createElement("circle", { key: idx, cx: sx(pt.x), cy: sy(pt.y), r: "2.6", fill: "var(--accent)", opacity: "0.52" }))),
                React.createElement("line", { x1: sx(x0), y1: sy(regY(x0)), x2: sx(x1), y2: sy(regY(x1)), stroke: "var(--green)", strokeWidth: "2.6" }),
                React.createElement("text", { x: padL, y: H - padB + 15, fontSize: "10.5", fill: "var(--text-2)" }, fmtPct(x0, 1)),
                React.createElement("text", { x: W - padR, y: H - padB + 15, textAnchor: "end", fontSize: "10.5", fill: "var(--text-2)" }, fmtPct(x1, 1)),
                React.createElement("text", { x: padL - 6, y: padT + 10, textAnchor: "end", fontSize: "10.5", fill: "var(--text-2)" }, fmtPct(y1, 1)),
                React.createElement("text", { x: padL - 6, y: H - padB, textAnchor: "end", fontSize: "10.5", fill: "var(--text-2)" }, fmtPct(y0, 1)),
                React.createElement("text", { x: (padL + W - padR) / 2, y: H - 5, textAnchor: "middle", fontSize: "11.5", fontWeight: "600", fill: "var(--text-1)" },
                    "Exceso de retorno de ",
                    benchmarkTicker,
                    " (",
                    freqShort,
                    ")"),
                React.createElement("text", { x: "14", y: (padT + H - padB) / 2, textAnchor: "middle", fontSize: "11.5", fontWeight: "600", fill: "var(--text-1)", transform: `rotate(-90 14 ${(padT + H - padB) / 2})` },
                    "Exceso ",
                    target.ticker))));
    });
    // Sección completa del Tema IV: CAPM, CML, SML, Regresión Beta y Costo de Capital (Ke / WACC).
    function Tema4Section({ dataset, benchmarkTicker, benchmarkData, benchmarkLoading, onChangeBenchmark, loading, riskFreePct, setRiskFreePct, rawWeights, freqShort, onLoadDefault, onGoSetup, notify, }) {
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
            if (!(dataset === null || dataset === void 0 ? void 0 : dataset.ok) || !(benchmarkData === null || benchmarkData === void 0 ? void 0 : benchmarkData.ok) || !cc)
                return null;
            return cc.computeCapmAnalysis(dataset, benchmarkData, rawWeights.map(w => (Number(w) || 0) / 100), {
                riskFreePct,
                useCustomMarketReturn: useCustomMkt,
                customMarketReturnPct: customMktRetPct,
            });
        }, [dataset, benchmarkData, rawWeights, riskFreePct, useCustomMkt, customMktRetPct, cc]);
        const activeRegTarget = useMemo(() => {
            if (!(capm === null || capm === void 0 ? void 0 : capm.ok))
                return null;
            if (selectedTarget === 'PORTAFOLIO')
                return capm.portfolio;
            return capm.assets.find(a => a.ticker === selectedTarget) || capm.portfolio;
        }, [capm, selectedTarget]);
        const effectiveKeBeta = useMemo(() => {
            if (keBetaSource === 'CUSTOM' || !(capm === null || capm === void 0 ? void 0 : capm.ok))
                return Number(keCustomBeta) || 0;
            const item = keBetaSource === 'PORTAFOLIO'
                ? capm.portfolio
                : capm.assets.find(a => a.ticker === keBetaSource);
            if (!item)
                return Number(keCustomBeta) || 1;
            return keUseBlume ? item.blumeBeta : item.beta;
        }, [keBetaSource, keUseBlume, keCustomBeta, capm]);
        const effectiveMktRetPct = (capm === null || capm === void 0 ? void 0 : capm.ok) ? capm.benchmark.expectedReturnAnn * 100 : customMktRetPct;
        const costOfCapital = useMemo(() => {
            if (!cc)
                return null;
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
        if (!(dataset === null || dataset === void 0 ? void 0 : dataset.ok)) {
            return (React.createElement("section", { className: "simple-panel intec-upcoming", "aria-label": "Tema IV: CAPM" },
                React.createElement("span", { className: "intec-unit-tag" }, "Tema IV \u00B7 Semanas 7\u20138"),
                React.createElement("h2", null, "Modelo de Equilibrio CAPM, CML, SML y Costo de Capital"),
                React.createElement("p", { className: "intec-sub" }, "Primero carga una cartera de activos para estimar sus coeficientes Beta frente al \u00EDndice de mercado, graficar la SML y calcular el Costo de Capital (Ke)."),
                React.createElement("div", { className: "intec-launch-row", style: { marginTop: 16 } },
                    React.createElement("button", { type: "button", className: "simple-play", disabled: loading, onClick: onLoadDefault }, loading ? 'Descargando datos…' : 'Cargar cartera seleccionada y calcular CAPM'),
                    React.createElement("button", { type: "button", className: "intec-btn-ghost", onClick: onGoSetup }, "Elegir activos en Temas I\u2013II"))));
        }
        const handleExportTema4 = () => {
            if (!(capm === null || capm === void 0 ? void 0 : capm.ok))
                return;
            const csv = cc.exportTema4Csv(capm, costOfCapital);
            const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = `INTEC_LIF305_Tema4_CAPM_${new Date().toISOString().slice(0, 10)}.csv`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 1000);
            if (notify)
                notify({ type: 'success', title: 'CSV Tema IV descargado', message: 'Incluye tabla CAPM/SML, regresión Beta, descomposición de riesgo y Ke/WACC.' });
        };
        const statusBadge = st => (st === 'undervalued'
            ? React.createElement("span", { className: "intec-status-tag up" }, "Infravalorado")
            : st === 'overvalued'
                ? React.createElement("span", { className: "intec-status-tag down" }, "Sobrevalorado")
                : React.createElement("span", { className: "intec-status-tag" }, "En equilibrio"));
        return (React.createElement(React.Fragment, null,
            React.createElement("section", { className: "simple-panel", "aria-label": "Tema IV: Recta del Mercado de T\u00EDtulos SML" },
                React.createElement("header", { className: "intec-panel-head" },
                    React.createElement("div", null,
                        React.createElement("span", { className: "intec-unit-tag" }, "Temas 4.1 \u2013 4.5 \u00B7 Modelo CAPM y Equilibrio"),
                        React.createElement("h2", null, "1. Recta del Mercado de T\u00EDtulos (SML) y Coeficiente Beta"),
                        React.createElement("p", { className: "intec-sub" }, "Relaciona el riesgo sistem\u00E1tico (\u03B2) de cada activo con el retorno exigido en equilibrio: E(R_i) = R_f + \u03B2_i [E(R_m) \u2212 R_f].")),
                    React.createElement("div", { className: "intec-weight-actions" },
                        React.createElement("button", { type: "button", className: "intec-btn-ghost", "aria-expanded": showFormulas4, onClick: () => setShowFormulas4(v => !v) }, showFormulas4 ? 'Ocultar supuestos y fórmulas' : 'ⓘ Supuestos y fórmulas'),
                        (capm === null || capm === void 0 ? void 0 : capm.ok) && React.createElement("button", { type: "button", className: "intec-btn-ghost", onClick: handleExportTema4 }, "Exportar CSV Tema IV"))),
                showFormulas4 && (React.createElement("div", { className: "intec-formulas" },
                    React.createElement("div", null,
                        React.createElement("b", null, "Supuestos del CAPM (Tema 4.1):"),
                        " inversores racionales aversos al riesgo (media-varianza), expectativas homog\u00E9neas, mercados sin fricciones ni impuestos, activos divisibles y posibilidad de prestar/pedir prestado a tasa libre de riesgo R_f."),
                    React.createElement("div", null,
                        React.createElement("b", null, "Relaci\u00F3n de equilibrio SML (Tema 4.4\u20134.5):"),
                        " E(R_i) = R_f + \u03B2_i (E(R_m) \u2212 R_f), con \u03B2_i = Cov(r_i, r_m) / Var(r_m). La Beta de un portafolio es lineal: \u03B2_p = \u2211 w_i \u03B2_i."),
                    React.createElement("div", null,
                        React.createElement("b", null, "Descomposici\u00F3n de varianza:"),
                        " \u03C3_i\u00B2 = \u03B2_i\u00B2 \u03C3_m\u00B2 (sistem\u00E1tico, no diversificable) + \u03C3_\u03B5\u00B2 (idiosincr\u00E1tico, diversificable). El R\u00B2 mide la fracci\u00F3n de riesgo sistem\u00E1tico."),
                    React.createElement("div", null,
                        React.createElement("b", null, "Variantes del CAPM (Tema 4.6):"),
                        " Beta ajustada de Blume (\u03B2_adj = \u2154 \u03B2 + \u2153, reversi\u00F3n hacia 1), CAPM Cero-Beta de Black (sin activo libre de riesgo) y modelos multifactoriales (Fama-French 3/5 factores, APT)."))),
                React.createElement("div", { className: "intec-frontier-toolbar" },
                    React.createElement("div", { className: "intec-field" },
                        React.createElement("span", null, "\u00CDndice de mercado (Benchmark Rm)"),
                        React.createElement("div", { className: "simple-switch intec-pill-group", role: "group", "aria-label": "\u00CDndice de mercado CAPM" }, cc.BENCHMARKS.map(b => (React.createElement("button", { key: b.id, type: "button", disabled: benchmarkLoading, "aria-pressed": benchmarkTicker === b.id, onClick: () => onChangeBenchmark(b.id) }, b.id))))),
                    React.createElement("label", { className: "intec-field intec-rf-inline" },
                        React.createElement("span", null, "Tasa libre de riesgo Rf (% anual)"),
                        React.createElement("input", { type: "number", min: "0", max: "25", step: "0.25", value: riskFreePct, "aria-label": "Tasa libre de riesgo Tema IV", onChange: e => setRiskFreePct(Math.max(0, Math.min(25, Number(e.target.value) || 0))) })),
                    React.createElement("div", { className: "intec-field" },
                        React.createElement("span", null, "Retorno esperado del mercado E(Rm)"),
                        React.createElement("div", { className: "intec-mkt-ret-row" },
                            React.createElement("div", { className: "simple-switch intec-pill-group", role: "group", "aria-label": "Origen de E(Rm)" },
                                React.createElement("button", { type: "button", "aria-pressed": !useCustomMkt, onClick: () => setUseCustomMkt(false) },
                                    "Hist\u00F3rico (",
                                    (capm === null || capm === void 0 ? void 0 : capm.ok) ? fmtPct(capm.benchmark.histReturnAnn, 1) : '—',
                                    ")"),
                                React.createElement("button", { type: "button", "aria-pressed": useCustomMkt, onClick: () => setUseCustomMkt(true) }, "Supuesto manual")),
                            useCustomMkt && (React.createElement("input", { type: "number", min: "-20", max: "40", step: "0.5", value: customMktRetPct, "aria-label": "Retorno esperado manual del mercado", className: "intec-mini-num", onChange: e => setCustomMktRetPct(Number(e.target.value) || 0) }))))),
                benchmarkLoading && React.createElement("p", { className: "intec-note" },
                    "Cargando \u00EDndice de mercado ",
                    benchmarkTicker,
                    "\u2026"),
                !benchmarkLoading && !(capm === null || capm === void 0 ? void 0 : capm.ok) && (React.createElement("p", { className: "intec-error", role: "alert" }, (benchmarkData === null || benchmarkData === void 0 ? void 0 : benchmarkData.error) || `No se pudo alinear el índice ${benchmarkTicker} con la cartera. Prueba otro benchmark.`)),
                (capm === null || capm === void 0 ? void 0 : capm.ok) && (React.createElement(React.Fragment, null,
                    React.createElement("div", { className: "intec-kpis" },
                        React.createElement("div", null,
                            React.createElement("small", null, "Beta del Portafolio (\u03B2p)"),
                            React.createElement("strong", null, fmtNum(capm.portfolio.beta, 2)),
                            React.createElement("em", null,
                                "\u2211 w\u1D62\u03B2\u1D62 = ",
                                fmtNum(capm.portfolio.weightedBetaSum, 2),
                                " \u00B7 Blume: ",
                                fmtNum(capm.portfolio.blumeBeta, 2))),
                        React.createElement("div", null,
                            React.createElement("small", null, "E(R) CAPM del Portafolio"),
                            React.createElement("strong", { className: capm.portfolio.capmExpectedAnn >= 0 ? 'up' : 'down' }, fmtPct(capm.portfolio.capmExpectedAnn, 2, true)),
                            React.createElement("em", null,
                                "Observado: ",
                                fmtPct(capm.portfolio.obsReturnAnn, 2, true),
                                " \u00B7 Alfa: ",
                                fmtPct(capm.portfolio.smlAlpha, 2, true))),
                        React.createElement("div", null,
                            React.createElement("small", null, "Prima de Mercado (ERP)"),
                            React.createElement("strong", null, fmtPct(capm.erp, 2, true)),
                            React.createElement("em", null,
                                "E(Rm) ",
                                fmtPct(capm.benchmark.expectedReturnAnn, 1),
                                " \u2212 Rf ",
                                fmtPct(capm.rf, 1),
                                " \u00B7 CML Sharpe ",
                                fmtNum(capm.cmlSlope, 2))),
                        React.createElement("div", null,
                            React.createElement("small", null, "Riesgo Sistem\u00E1tico (R\u00B2)"),
                            React.createElement("strong", null, fmtPct(capm.portfolio.systematicShare, 1)),
                            React.createElement("em", null,
                                "Idiosincr\u00E1tico diversificable: ",
                                fmtPct(capm.portfolio.idiosyncraticShare, 1)))),
                    React.createElement(SmlChart, { capm: capm, selectedTarget: selectedTarget, onSelectTarget: setSelectedTarget }),
                    React.createElement("div", { className: "intec-cml-sml" },
                        React.createElement("div", null,
                            React.createElement("span", { className: "intec-unit-tag" }, "Tema 4.3 \u00B7 CML"),
                            React.createElement("strong", null, "Recta del Mercado de Capitales (CML)"),
                            React.createElement("p", null,
                                "Mide el ",
                                React.createElement("b", null, "riesgo total (\u03C3)"),
                                ". Pendiente = Sharpe del mercado (",
                                React.createElement("b", null, fmtNum(capm.cmlSlope, 2)),
                                " con \u03C3_m = ",
                                fmtPct(capm.benchmark.volAnn, 1),
                                "). S\u00F3lo los ",
                                React.createElement("b", null, "portafolios eficientes"),
                                " (combinaciones de R_f y M) se ubican sobre la CML.")),
                        React.createElement("div", null,
                            React.createElement("span", { className: "intec-unit-tag" }, "Tema 4.4 \u00B7 SML"),
                            React.createElement("strong", null, "Recta del Mercado de T\u00EDtulos (SML)"),
                            React.createElement("p", null,
                                "Mide el ",
                                React.createElement("b", null, "riesgo sistem\u00E1tico (\u03B2)"),
                                ". Pendiente = prima de mercado ERP (",
                                React.createElement("b", null, fmtPct(capm.erp, 2)),
                                "). Aplica a ",
                                React.createElement("b", null, "cualquier activo individual o cartera"),
                                "; estar encima de la SML implica alfa positivo (infravaloraci\u00F3n).")))))),
            (capm === null || capm === void 0 ? void 0 : capm.ok) && activeRegTarget && (React.createElement("section", { className: "simple-panel", "aria-label": "Tema IV: Regresi\u00F3n Beta y Riesgo Sistem\u00E1tico" },
                React.createElement("header", { className: "intec-panel-head" },
                    React.createElement("div", null,
                        React.createElement("span", { className: "intec-unit-tag" }, "Temas 4.5 \u2013 4.6 \u00B7 Regresi\u00F3n Caracter\u00EDstica (SCL) y Variantes"),
                        React.createElement("h2", null, "2. Estimaci\u00F3n de Beta (OLS) y Riesgo Sistem\u00E1tico vs. Idiosincr\u00E1tico"),
                        React.createElement("p", { className: "intec-sub" },
                            "Selecciona un activo o el portafolio para inspeccionar su regresi\u00F3n lineal frente a ",
                            capm.benchmark.ticker,
                            " y qu\u00E9 fracci\u00F3n de su varianza proviene del mercado."))),
                React.createElement("div", { className: "intec-toggle-row", role: "group", "aria-label": "Activo para regresi\u00F3n SCL", style: { marginBottom: 14 } },
                    React.createElement("button", { type: "button", className: "intec-toggle-chip", "aria-pressed": selectedTarget === 'PORTAFOLIO', onClick: () => setSelectedTarget('PORTAFOLIO') },
                        "PORTAFOLIO (\u03B2=",
                        fmtNum(capm.portfolio.beta, 2),
                        ")"),
                    capm.assets.map(a => (React.createElement("button", { key: a.ticker, type: "button", className: "intec-toggle-chip", "aria-pressed": selectedTarget === a.ticker, onClick: () => setSelectedTarget(a.ticker) },
                        a.ticker,
                        " (\u03B2=",
                        fmtNum(a.beta, 2),
                        ")")))),
                React.createElement("div", { className: "intec-two-col" },
                    React.createElement("div", { className: "intec-subblock", style: { marginTop: 0 } },
                        React.createElement("h3", null,
                            "Recta caracter\u00EDstica (SCL): ",
                            activeRegTarget.ticker,
                            " vs. ",
                            capm.benchmark.ticker),
                        React.createElement(SclRegressionChart, { target: activeRegTarget, benchmarkTicker: capm.benchmark.ticker, freqShort: freqShort }),
                        React.createElement("p", { className: "intec-note" },
                            "Ecuaci\u00F3n estimada (",
                            activeRegTarget.obs,
                            " obs.): ",
                            React.createElement("b", null,
                                "r \u2212 Rf = ",
                                fmtPct(activeRegTarget.alphaPer, 3, true),
                                " + ",
                                fmtNum(activeRegTarget.beta, 3),
                                "\u00B7(r_m \u2212 Rf)"),
                            " \u00B7 R\u00B2 = ",
                            React.createElement("b", null, fmtPct(activeRegTarget.rSquared, 1)),
                            " \u00B7 t(\u03B2) = ",
                            React.createElement("b", null, fmtNum(activeRegTarget.tBeta, 2)),
                            " \u00B7 Beta Blume = ",
                            React.createElement("b", null, fmtNum(activeRegTarget.blumeBeta, 2)),
                            ".")),
                    React.createElement("div", { className: "intec-subblock", style: { marginTop: 0 } },
                        React.createElement("h3", null, "Descomposici\u00F3n de la varianza: Sistem\u00E1tico (R\u00B2) vs. Diversificable"),
                        React.createElement("p", { className: "intec-note", style: { marginTop: 0, marginBottom: 10 } }, "Al combinar varios activos en un portafolio, el riesgo no sistem\u00E1tico (idiosincr\u00E1tico) se diversifica y la proporci\u00F3n de riesgo sistem\u00E1tico (R\u00B2) suele subir."),
                        React.createElement("div", { className: "intec-rc-list" }, [...capm.assets, capm.portfolio].map((item, idx) => {
                            const sysPct = item.systematicShare * 100;
                            const idioPct = item.idiosyncraticShare * 100;
                            const isPort = item.ticker === 'PORTAFOLIO';
                            return (React.createElement("div", { key: item.ticker, className: 'intec-rc-item' + (isPort ? ' port-highlight' : '') },
                                React.createElement("div", { className: "intec-rc-head" },
                                    React.createElement("span", null,
                                        !isPort && React.createElement("i", { className: "intec-dot", style: { background: COLORS[idx % COLORS.length] } }),
                                        React.createElement("b", null, item.ticker),
                                        " (\u03B2 = ",
                                        fmtNum(item.beta, 2),
                                        ")"),
                                    React.createElement("small", null,
                                        "Sistem\u00E1tico ",
                                        React.createElement("b", null, fmtPct(item.systematicShare, 1)),
                                        " \u00B7 Idiosincr\u00E1tico ",
                                        fmtPct(item.idiosyncraticShare, 1))),
                                React.createElement("div", { className: "intec-stacked-bar", title: `Sistemático ${fmtPct(item.systematicShare, 1)} / Idiosincrático ${fmtPct(item.idiosyncraticShare, 1)}` },
                                    React.createElement("span", { style: { width: `${sysPct}%`, background: 'var(--accent)' } }),
                                    React.createElement("span", { style: { width: `${idioPct}%`, background: 'var(--amber)' } }))));
                        })))),
                React.createElement("div", { className: "intec-table-wrap" },
                    React.createElement("table", { className: "simple-table intec-table" },
                        React.createElement("thead", null,
                            React.createElement("tr", null,
                                React.createElement("th", null, "Activo"),
                                React.createElement("th", null, "Peso"),
                                React.createElement("th", null, "Beta (\u03B2)"),
                                React.createElement("th", { title: "Beta ajustada de Blume: (2/3)\u03B2 + (1/3)" }, "Beta Blume"),
                                React.createElement("th", { title: "Estad\u00EDstico t de significancia de Beta" }, "t(\u03B2)"),
                                React.createElement("th", null, "R\u00B2 (Sist.)"),
                                React.createElement("th", null, "Ret. Obs."),
                                React.createElement("th", null, "E(R) CAPM"),
                                React.createElement("th", null, "Alfa SML"),
                                React.createElement("th", null, "Estado SML"),
                                React.createElement("th", null, "Costo Capital"))),
                        React.createElement("tbody", null,
                            capm.assets.map((a, i) => (React.createElement("tr", { key: a.ticker, className: selectedTarget === a.ticker ? 'sel' : '', onClick: () => setSelectedTarget(a.ticker) },
                                React.createElement("td", { className: "tk" },
                                    React.createElement("i", { className: "intec-dot", style: { background: COLORS[i % COLORS.length] } }),
                                    React.createElement("b", null, a.ticker)),
                                React.createElement("td", null, fmtPct(a.weight, 1)),
                                React.createElement("td", null,
                                    React.createElement("b", null, fmtNum(a.beta, 2))),
                                React.createElement("td", null, fmtNum(a.blumeBeta, 2)),
                                React.createElement("td", null, fmtNum(a.tBeta, 1)),
                                React.createElement("td", null, fmtPct(a.rSquared, 1)),
                                React.createElement("td", { className: a.obsReturnAnn >= 0 ? 'up' : 'down' }, fmtPct(a.obsReturnAnn, 2, true)),
                                React.createElement("td", null, fmtPct(a.capmExpectedAnn, 2, true)),
                                React.createElement("td", { className: a.smlAlpha >= 0 ? 'up' : 'down' },
                                    React.createElement("b", null, fmtPct(a.smlAlpha, 2, true))),
                                React.createElement("td", null, statusBadge(a.status)),
                                React.createElement("td", null,
                                    React.createElement("button", { type: "button", className: "intec-btn-mini", onClick: e => { if (e && typeof e.stopPropagation === 'function')
                                            e.stopPropagation(); setKeBetaSource(a.ticker); } }, "Usar en Ke"))))),
                            React.createElement("tr", { className: 'intec-summary-row' + (selectedTarget === 'PORTAFOLIO' ? ' sel' : ''), onClick: () => setSelectedTarget('PORTAFOLIO') },
                                React.createElement("td", { className: "tk" },
                                    React.createElement("b", null, "PORTAFOLIO")),
                                React.createElement("td", null, "100,0 %"),
                                React.createElement("td", null,
                                    React.createElement("b", null, fmtNum(capm.portfolio.beta, 2))),
                                React.createElement("td", null, fmtNum(capm.portfolio.blumeBeta, 2)),
                                React.createElement("td", null, fmtNum(capm.portfolio.tBeta, 1)),
                                React.createElement("td", null, fmtPct(capm.portfolio.rSquared, 1)),
                                React.createElement("td", { className: capm.portfolio.obsReturnAnn >= 0 ? 'up' : 'down' }, fmtPct(capm.portfolio.obsReturnAnn, 2, true)),
                                React.createElement("td", null, fmtPct(capm.portfolio.capmExpectedAnn, 2, true)),
                                React.createElement("td", { className: capm.portfolio.smlAlpha >= 0 ? 'up' : 'down' },
                                    React.createElement("b", null, fmtPct(capm.portfolio.smlAlpha, 2, true))),
                                React.createElement("td", null, statusBadge(capm.portfolio.status)),
                                React.createElement("td", null,
                                    React.createElement("button", { type: "button", className: "intec-btn-mini", onClick: e => { if (e && typeof e.stopPropagation === 'function')
                                            e.stopPropagation(); setKeBetaSource('PORTAFOLIO'); } }, "Usar en Ke")))))))),
            (capm === null || capm === void 0 ? void 0 : capm.ok) && costOfCapital && (React.createElement("section", { className: "simple-panel", "aria-label": "Tema IV: Costo del Capital y CAPM" },
                React.createElement("header", { className: "intec-panel-head" },
                    React.createElement("div", null,
                        React.createElement("span", { className: "intec-unit-tag" }, "Tema 4.7 \u00B7 El Costo del Capital y CAPM"),
                        React.createElement("h2", null, "3. Calculadora de Costo de Capital Propio (Ke) y WACC"),
                        React.createElement("p", { className: "intec-sub" }, "Aplica la Beta estimada para determinar la tasa m\u00EDnima de rendimiento exigida por los accionistas (Ke) y el costo promedio ponderado de capital (WACC)."))),
                React.createElement("div", { className: "intec-controls-grid" },
                    React.createElement("div", { className: "intec-field" },
                        React.createElement("span", null, "Origen de la Beta (\u03B2)"),
                        React.createElement("select", { "aria-label": "Origen de Beta para Ke", className: "intec-select", value: keBetaSource, onChange: e => setKeBetaSource(e.target.value) },
                            React.createElement("option", { value: "PORTAFOLIO" },
                                "PORTAFOLIO (\u03B2 = ",
                                fmtNum(capm.portfolio.beta, 2),
                                ")"),
                            capm.assets.map(a => (React.createElement("option", { key: a.ticker, value: a.ticker },
                                a.ticker,
                                " (\u03B2 = ",
                                fmtNum(a.beta, 2),
                                ")"))),
                            React.createElement("option", { value: "CUSTOM" }, "Ingresar Beta manual\u2026"))),
                    keBetaSource === 'CUSTOM' ? (React.createElement("label", { className: "intec-field" },
                        React.createElement("span", null, "Beta manual (\u03B2)"),
                        React.createElement("input", { type: "number", min: "-2", max: "5", step: "0.05", value: keCustomBeta, "aria-label": "Beta manual para Ke", onChange: e => setKeCustomBeta(Number(e.target.value) || 0) }))) : (React.createElement("div", { className: "intec-field" },
                        React.createElement("span", null, "Tipo de Beta"),
                        React.createElement("div", { className: "simple-switch intec-pill-group", role: "group", "aria-label": "Tipo de Beta para Ke" },
                            React.createElement("button", { type: "button", "aria-pressed": !keUseBlume, onClick: () => setKeUseBlume(false) }, "Hist\u00F3rica"),
                            React.createElement("button", { type: "button", "aria-pressed": keUseBlume, onClick: () => setKeUseBlume(true) }, "Blume")))),
                    React.createElement("label", { className: "intec-field" },
                        React.createElement("span", null, "Prima riesgo pa\u00EDs CRP (%)"),
                        React.createElement("input", { type: "number", min: "0", max: "20", step: "0.25", value: countryRiskPct, "aria-label": "Prima de riesgo pa\u00EDs", onChange: e => setCountryRiskPct(Math.max(0, Number(e.target.value) || 0)) }),
                        React.createElement("small", null, "Opcional (0 % para EE. UU.; ej. 2\u20133 % mercados emergentes)")),
                    React.createElement("label", { className: "intec-field" },
                        React.createElement("span", null, "Peso de Deuda D/(D+E) (%)"),
                        React.createElement("input", { type: "number", min: "0", max: "95", step: "5", value: debtWeightPct, "aria-label": "Peso de deuda en WACC", onChange: e => setDebtWeightPct(Math.max(0, Math.min(95, Number(e.target.value) || 0))) })),
                    React.createElement("label", { className: "intec-field" },
                        React.createElement("span", null, "Costo de la Deuda Kd (% anual)"),
                        React.createElement("input", { type: "number", min: "0", max: "30", step: "0.25", value: debtCostPct, "aria-label": "Costo de deuda Kd", onChange: e => setDebtCostPct(Math.max(0, Number(e.target.value) || 0)) })),
                    React.createElement("label", { className: "intec-field" },
                        React.createElement("span", null, "Tasa impositiva corporativa T (%)"),
                        React.createElement("input", { type: "number", min: "0", max: "50", step: "1", value: taxRatePct, "aria-label": "Tasa impositiva T", onChange: e => setTaxRatePct(Math.max(0, Math.min(50, Number(e.target.value) || 0))) }),
                        React.createElement("small", null, "Referencia ISR Rep\u00FAblica Dominicana: 27 %"))),
                React.createElement("div", { className: "intec-sep-kpis", style: { marginBottom: 14 } },
                    React.createElement("div", null,
                        React.createElement("small", null, "Costo del Patrimonio (Ke)"),
                        React.createElement("strong", { className: "up" }, fmtPct(costOfCapital.ke, 2)),
                        React.createElement("em", null,
                            "Rf (",
                            fmtPct(costOfCapital.rf, 1),
                            ") + ",
                            fmtNum(costOfCapital.beta, 2),
                            " \u00D7 ",
                            fmtPct(costOfCapital.erp, 1),
                            costOfCapital.countryRisk > 0 ? ` + ${fmtPct(costOfCapital.countryRisk, 1)}` : '')),
                    React.createElement("div", null,
                        React.createElement("small", null, "Costo Deuda neto de impuestos"),
                        React.createElement("strong", null, fmtPct(costOfCapital.afterTaxKd, 2)),
                        React.createElement("em", null,
                            "Kd ",
                            fmtPct(costOfCapital.kd, 1),
                            " \u00D7 (1 \u2212 ",
                            fmtPct(costOfCapital.taxRate, 0),
                            ")")),
                    React.createElement("div", null,
                        React.createElement("small", null, "Costo de Capital (WACC)"),
                        React.createElement("strong", { style: { color: 'var(--accent)' } }, fmtPct(costOfCapital.wacc, 2)),
                        React.createElement("em", null,
                            fmtPct(costOfCapital.equityWeight, 0),
                            " Patrimonio + ",
                            fmtPct(costOfCapital.debtWeight, 0),
                            " Deuda"))),
                React.createElement("div", { className: "intec-interpretation", style: { marginBottom: 0 } },
                    React.createElement("b", null, "Aplicaci\u00F3n empresarial (Tema 4.7):"),
                    " Un proyecto o empresa con ",
                    React.createElement("b", null,
                        "\u03B2 = ",
                        fmtNum(costOfCapital.beta, 2)),
                    " debe generar al menos ",
                    React.createElement("b", null, fmtPct(costOfCapital.ke, 2)),
                    " anual para sus accionistas (Ke) y superar un ",
                    React.createElement("b", null,
                        "WACC de ",
                        fmtPct(costOfCapital.wacc, 2)),
                    " para crear valor econ\u00F3mico (VAN > 0).")))));
    }
    // Gráfico SVG de evolución de cuenta del inversor con marcadores de aportes y retiros (Tema 5.1).
    const TwrrFlowChart = memo(function TwrrFlowChart({ twrr }) {
        var _a;
        if (!(twrr === null || twrr === void 0 ? void 0 : twrr.ok) || !((_a = twrr.accountPath) === null || _a === void 0 ? void 0 : _a.length) || twrr.accountPath.length < 2)
            return null;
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
        return (React.createElement("figure", { className: "intec-chart" },
            React.createElement("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Evoluci\u00F3n del saldo de la cuenta con aportes y retiros externos" },
                ticks.map((v, idx) => (React.createElement("g", { key: idx },
                    React.createElement("line", { x1: padL, x2: W - padR, y1: sy(v), y2: sy(v), stroke: "var(--border)", strokeWidth: "1" }),
                    React.createElement("text", { x: padL - 8, y: sy(v) + 4, textAnchor: "end", fontSize: "10.5", fill: "var(--text-2)" }, fmtMoney(v))))),
                React.createElement("path", { d: area, fill: "var(--accent)", opacity: "0.10" }),
                React.createElement("path", { d: path, fill: "none", stroke: "var(--accent)", strokeWidth: "2.6", strokeLinejoin: "round" }),
                pts.map((p, i) => {
                    if (!p.flow)
                        return null;
                    const isInflow = p.flow > 0;
                    return (React.createElement("g", { key: i },
                        React.createElement("line", { x1: sx(i), x2: sx(i), y1: padT, y2: H - padB, stroke: isInflow ? 'var(--green)' : 'var(--amber)', strokeDasharray: "3 3", strokeWidth: "1.2" }),
                        React.createElement("circle", { cx: sx(i), cy: sy(p.value), r: "5.5", fill: isInflow ? 'var(--green)' : 'var(--amber)', stroke: "var(--bg-1)", strokeWidth: "1.6" }),
                        React.createElement("text", { x: sx(i) + 6, y: Math.max(padT + 12, sy(p.value) - 8), fontSize: "10", fontWeight: "700", fill: isInflow ? 'var(--green)' : 'var(--amber)' },
                            isInflow ? '+' : '−',
                            fmtMoney(Math.abs(p.flow)))));
                }),
                React.createElement("text", { x: padL, y: H - 6, fontSize: "10.5", fill: "var(--text-2)" }, fmtShortDate(pts[0].time)),
                React.createElement("text", { x: W - padR, y: H - 6, textAnchor: "end", fontSize: "10.5", fill: "var(--text-2)" }, fmtShortDate(pts[pts.length - 1].time)))));
    });
    // Gráfico SVG doble de Monitoreo: Evolución en $ (Rebalanceo vs. Buy & Hold vs. Benchmark) + Drawdown %.
    const MonitoringChart = memo(function MonitoringChart({ monitoring }) {
        var _a;
        if (!(monitoring === null || monitoring === void 0 ? void 0 : monitoring.ok) || !((_a = monitoring.times) === null || _a === void 0 ? void 0 : _a.length) || monitoring.times.length < 2)
            return null;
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
        return (React.createElement("figure", { className: "intec-chart" },
            React.createElement("svg", { viewBox: `0 0 ${W} ${H1}`, role: "img", "aria-label": "Evoluci\u00F3n del capital: Rebalanceo peri\u00F3dico, Buy and Hold y Benchmark" },
                eqTicks.map((v, idx) => (React.createElement("g", { key: idx },
                    React.createElement("line", { x1: padL, x2: W - padR, y1: sy1(v), y2: sy1(v), stroke: Math.abs(v - monitoring.capital) < eqSpan * 0.02 ? 'var(--text-3)' : 'var(--border)', strokeDasharray: Math.abs(v - monitoring.capital) < eqSpan * 0.02 ? '4 4' : '0', strokeWidth: "1" }),
                    React.createElement("text", { x: padL - 8, y: sy1(v) + 4, textAnchor: "end", fontSize: "10.5", fill: "var(--text-2)" }, fmtMoney(v))))),
                monitoring.benchmark && (React.createElement("path", { d: toPath1(monitoring.benchmark.values), fill: "none", stroke: "var(--text-2)", strokeWidth: "2", strokeDasharray: "6 4" })),
                React.createElement("path", { d: toPath1(monitoring.buyHold.values), fill: "none", stroke: "var(--green)", strokeWidth: "2.4", strokeLinejoin: "round" }),
                React.createElement("path", { d: toPath1(monitoring.rebalanced.values), fill: "none", stroke: "var(--accent)", strokeWidth: "2.8", strokeLinejoin: "round" }),
                React.createElement("text", { x: padL, y: H1 - 6, fontSize: "10.5", fill: "var(--text-2)" }, fmtShortDate(times[0])),
                React.createElement("text", { x: (padL + W - padR) / 2, y: H1 - 6, textAnchor: "middle", fontSize: "10.5", fill: "var(--text-2)" }, fmtShortDate(times[Math.floor(nPts / 2)])),
                React.createElement("text", { x: W - padR, y: H1 - 6, textAnchor: "end", fontSize: "10.5", fill: "var(--text-2)" }, fmtShortDate(times[nPts - 1]))),
            React.createElement("svg", { viewBox: `0 0 ${W} ${H2}`, role: "img", "aria-label": "Curva de drawdown de la cartera frente al benchmark", style: { marginTop: 4 } },
                React.createElement("line", { x1: padL, x2: W - padR, y1: sy2(0), y2: sy2(0), stroke: "var(--border)", strokeWidth: "1" }),
                React.createElement("line", { x1: padL, x2: W - padR, y1: sy2(minDd), y2: sy2(minDd), stroke: "var(--border)", strokeDasharray: "3 3", strokeWidth: "1" }),
                React.createElement("text", { x: padL - 8, y: sy2(0) + 4, textAnchor: "end", fontSize: "10", fill: "var(--text-2)" }, "0 %"),
                React.createElement("text", { x: padL - 8, y: sy2(minDd) + 4, textAnchor: "end", fontSize: "10", fill: "var(--text-2)" }, fmtPct(minDd, 0)),
                React.createElement("path", { d: ddArea, fill: "var(--red)", opacity: "0.14" }),
                monitoring.benchmark && (React.createElement("path", { d: toPath2(monitoring.benchmark.drawdown), fill: "none", stroke: "var(--text-2)", strokeWidth: "1.4", strokeDasharray: "5 4" })),
                React.createElement("path", { d: toPath2(monitoring.rebalanced.drawdown), fill: "none", stroke: "var(--red)", strokeWidth: "1.9" }),
                React.createElement("text", { x: padL + 6, y: H2 - 6, fontSize: "10.5", fill: "var(--text-3)" }, "Drawdown (ca\u00EDda desde m\u00E1ximos)")),
            React.createElement("figcaption", { className: "intec-legend" },
                React.createElement("span", null,
                    React.createElement("i", { style: { background: 'var(--accent)' } }),
                    "Rebalanceo peri\u00F3dico (",
                    fmtMoney(monitoring.rebalanced.finalValue),
                    ")"),
                React.createElement("span", null,
                    React.createElement("i", { style: { background: 'var(--green)' } }),
                    "Buy & Hold sin rebalanceo (",
                    fmtMoney(monitoring.buyHold.finalValue),
                    ")"),
                monitoring.benchmark && React.createElement("span", null,
                    React.createElement("i", { style: { background: 'var(--text-2)' } }),
                    "Benchmark ",
                    monitoring.benchmark.ticker,
                    " (",
                    fmtMoney(monitoring.benchmark.finalValue),
                    ")"),
                React.createElement("span", null,
                    React.createElement("i", { style: { background: 'var(--red)' } }),
                    "Drawdown cartera"))));
    });
    // Sección completa del Tema V: Evaluación de Carteras (5.1 TWRR vs MWRR, 5.2 las 5 medidas) + Monitoreo y Casos JSON.
    function Tema5Section({ dataset, benchmarkTicker, benchmarkData, benchmarkLoading, onChangeBenchmark, loading, capital, riskFreePct, setRiskFreePct, rawWeights, freq, range, savedCases, onSaveCase, onDeleteCase, onLoadCase, onExportCaseJson, onImportCaseFile, onLoadDefault, onGoSetup, notify, }) {
        var _a;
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
            if (!(dataset === null || dataset === void 0 ? void 0 : dataset.ok) || !(benchmarkData === null || benchmarkData === void 0 ? void 0 : benchmarkData.ok) || !ec)
                return null;
            return ec.computeEvaluationSuite(dataset, benchmarkData, rawWeights.map(w => (Number(w) || 0) / 100), {
                riskFreePct,
                capital,
            });
        }, [dataset, benchmarkData, rawWeights, riskFreePct, capital, ec]);
        const twrrResult = useMemo(() => {
            if (!(evalSuite === null || evalSuite === void 0 ? void 0 : evalSuite.ok) || !ec)
                return null;
            return ec.computeTwrrVsMwrr(evalSuite.currentReturns, evalSuite.returnTimes, evalSuite.startTime, capital, cashFlows, evalSuite.ppy);
        }, [evalSuite, capital, cashFlows, ec]);
        if (!(dataset === null || dataset === void 0 ? void 0 : dataset.ok)) {
            return (React.createElement("section", { className: "simple-panel intec-upcoming", "aria-label": "Tema V: Evaluaci\u00F3n de Carteras" },
                React.createElement("span", { className: "intec-unit-tag" }, "Tema V \u00B7 Semanas 9\u201310"),
                React.createElement("h2", null, "Evaluaci\u00F3n de la Gesti\u00F3n de Carteras y Monitoreo"),
                React.createElement("p", { className: "intec-sub" }, "Primero carga una cartera para comparar TWRR vs. MWRR, calcular las 5 medidas ajustadas por riesgo (Jensen, Treynor, Sharpe, Modigliani M\u00B2, Tracking Error e IR) y monitorear su evoluci\u00F3n."),
                React.createElement("div", { className: "intec-launch-row", style: { marginTop: 16 } },
                    React.createElement("button", { type: "button", className: "simple-play", disabled: loading, onClick: onLoadDefault }, loading ? 'Descargando datos…' : 'Cargar cartera seleccionada y evaluar'),
                    React.createElement("button", { type: "button", className: "intec-btn-ghost", onClick: onGoSetup }, "Elegir activos en Temas I\u2013II"))));
        }
        // Escenarios pedagógicos instantáneos para demostrar TWRR vs. MWRR en clase (Tema 5.1).
        const applyFlowScenario = kind => {
            var _a;
            const T = ((_a = evalSuite === null || evalSuite === void 0 ? void 0 : evalSuite.currentReturns) === null || _a === void 0 ? void 0 : _a.length) || 0;
            if (T < 6)
                return;
            if (kind === 'none') {
                setCashFlows([]);
                return;
            }
            if (kind === 'dca') {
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
            for (let s = Math.max(2, Math.floor(T * 0.15)); s <= Math.min(T - win, Math.floor(T * 0.8)); s++) {
                let prod = 1;
                for (let k = s; k < s + win; k++)
                    prod *= (1 + rets[k]);
                if (prod > bestFwd) {
                    bestFwd = prod;
                    bestStep = s;
                }
                if (prod < worstFwd) {
                    worstFwd = prod;
                    worstStep = s;
                }
            }
            const amt = Math.round(capital * 0.8);
            if (kind === 'badTiming') {
                setCashFlows([{ id: 'bad', step: worstStep, amount: amt, label: 'Aporte fuerte antes de caída' }]);
            }
            else {
                setCashFlows([{ id: 'good', step: bestStep, amount: amt, label: 'Aporte fuerte antes de rally' }]);
            }
        };
        const addCustomFlow = () => {
            var _a;
            const T = ((_a = evalSuite === null || evalSuite === void 0 ? void 0 : evalSuite.currentReturns) === null || _a === void 0 ? void 0 : _a.length) || 0;
            if (T < 3)
                return;
            const amt = Math.max(100, Number(newFlowAmount) || 0);
            const step = Math.max(1, Math.min(T - 1, Math.round((newFlowPctTime / 100) * T)));
            const signed = newFlowType === 'outflow' ? -amt : amt;
            setCashFlows(prev => [
                ...prev,
                { id: 'cf_' + Date.now(), step, amount: signed, label: newFlowType === 'outflow' ? 'Retiro manual' : 'Aporte manual' },
            ]);
        };
        const handleExportTema5 = () => {
            if (!(evalSuite === null || evalSuite === void 0 ? void 0 : evalSuite.ok))
                return;
            const csv = ec.exportTema5Csv(evalSuite, twrrResult);
            const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = `INTEC_LIF305_Tema5_Evaluacion_${new Date().toISOString().slice(0, 10)}.csv`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 1000);
            if (notify)
                notify({ type: 'success', title: 'CSV Tema V descargado', message: 'Incluye TWRR vs MWRR, las 5 medidas de evaluación y el monitoreo.' });
        };
        const m = evalSuite === null || evalSuite === void 0 ? void 0 : evalSuite.currentMetrics;
        return (React.createElement(React.Fragment, null,
            React.createElement("section", { className: "simple-panel", "aria-label": "Tema V: Medidas de Evaluaci\u00F3n Ajustada por Riesgo" },
                React.createElement("header", { className: "intec-panel-head" },
                    React.createElement("div", null,
                        React.createElement("span", { className: "intec-unit-tag" }, "Tema 5.2 \u00B7 Evaluaci\u00F3n del Desempe\u00F1o"),
                        React.createElement("h2", null, "1. Las 5 Medidas de Evaluaci\u00F3n Ajustada por Riesgo"),
                        React.createElement("p", { className: "intec-sub" },
                            "Eval\u00FAa si el rendimiento obtenido compens\u00F3 el riesgo asumido frente al mercado (",
                            benchmarkTicker,
                            ") y compara tu cartera contra portafolios eficientes.")),
                    React.createElement("div", { className: "intec-weight-actions" },
                        React.createElement("button", { type: "button", className: "intec-btn-ghost", "aria-expanded": showFormulas5, onClick: () => setShowFormulas5(v => !v) }, showFormulas5 ? 'Ocultar fórmulas' : 'ⓘ Ver fórmulas'),
                        (evalSuite === null || evalSuite === void 0 ? void 0 : evalSuite.ok) && React.createElement("button", { type: "button", className: "intec-btn-ghost", onClick: handleExportTema5 }, "Exportar CSV Tema V"))),
                showFormulas5 && (React.createElement("div", { className: "intec-formulas" },
                    React.createElement("div", null,
                        React.createElement("b", null, "5.2.1 \u00CDndice de Jensen (\u03B1):"),
                        " \u03B1 = R_p \u2212 [R_f + \u03B2_p (R_m \u2212 R_f)]. Exceso de rendimiento sobre lo predicho por CAPM."),
                    React.createElement("div", null,
                        React.createElement("b", null, "5.2.2 \u00CDndice de Treynor:"),
                        " T_p = (R_p \u2212 R_f) / \u03B2_p. Prima de riesgo obtenida por unidad de riesgo sistem\u00E1tico (\u00FAtil en carteras bien diversificadas)."),
                    React.createElement("div", null,
                        React.createElement("b", null, "5.2.3 \u00CDndice de Sharpe:"),
                        " S_p = (R_p \u2212 R_f) / \u03C3_p. Prima de riesgo por unidad de riesgo total."),
                    React.createElement("div", null,
                        React.createElement("b", null, "5.2.4 Medida de Modigliani (M\u00B2):"),
                        " M\u00B2 = R_f + S_p \u00B7 \u03C3_m. Expresa el Sharpe en porcentaje anual ajustando el riesgo del portafolio al del mercado; si M\u00B2 > R_m, super\u00F3 al mercado."),
                    React.createElement("div", null,
                        React.createElement("b", null, "5.2.5 Tracking Error y Ratio de Informaci\u00F3n:"),
                        " TE = \u03C3(r_p \u2212 r_m)\u00B7\u221Appy; IR = (R_p \u2212 R_m) / TE. Mide la consistencia del retorno activo frente al benchmark."))),
                React.createElement("div", { className: "intec-frontier-toolbar" },
                    React.createElement("div", { className: "intec-field" },
                        React.createElement("span", null, "Benchmark de evaluaci\u00F3n"),
                        React.createElement("div", { className: "simple-switch intec-pill-group", role: "group", "aria-label": "Benchmark Tema V" }, ((cc === null || cc === void 0 ? void 0 : cc.BENCHMARKS) || []).map(b => (React.createElement("button", { key: b.id, type: "button", disabled: benchmarkLoading, "aria-pressed": benchmarkTicker === b.id, onClick: () => onChangeBenchmark(b.id) }, b.id))))),
                    React.createElement("label", { className: "intec-field intec-rf-inline" },
                        React.createElement("span", null, "Tasa libre de riesgo Rf (% anual)"),
                        React.createElement("input", { type: "number", min: "0", max: "25", step: "0.25", value: riskFreePct, "aria-label": "Tasa libre de riesgo Tema V", onChange: e => setRiskFreePct(Math.max(0, Math.min(25, Number(e.target.value) || 0))) }))),
                !(evalSuite === null || evalSuite === void 0 ? void 0 : evalSuite.ok) && (React.createElement("p", { className: "intec-error", role: "alert" }, (benchmarkData === null || benchmarkData === void 0 ? void 0 : benchmarkData.error) || `No se pudo alinear el benchmark ${benchmarkTicker} para la evaluación.`)),
                (evalSuite === null || evalSuite === void 0 ? void 0 : evalSuite.ok) && m && (React.createElement(React.Fragment, null,
                    React.createElement("div", { className: "intec-eval-cards" },
                        React.createElement("article", { className: "intec-var-card" },
                            React.createElement("span", { className: "intec-var-tag accent" }, "5.2.1 \u00B7 \u00CDndice de Jensen (\u03B1)"),
                            React.createElement("strong", { className: m.jensenAlpha >= 0 ? 'up' : 'down' }, fmtPct(m.jensenAlpha, 2, true)),
                            React.createElement("small", null,
                                m.jensenAlpha >= 0 ? 'Generó valor por encima de lo exigido por CAPM' : 'Rindió por debajo de lo exigido por su Beta',
                                " (\u03B2 = ",
                                fmtNum(m.beta, 2),
                                ")")),
                        React.createElement("article", { className: "intec-var-card" },
                            React.createElement("span", { className: "intec-var-tag accent" }, "5.2.2 \u00B7 \u00CDndice de Treynor"),
                            React.createElement("strong", null, m.treynor == null ? 'N/A' : fmtPct(m.treynor, 2, true)),
                            React.createElement("small", null,
                                "Mercado (",
                                benchmarkTicker,
                                "): ",
                                fmtPct(m.marketTreynor, 2, true),
                                " \u00B7 Prima por unidad de \u03B2")),
                        React.createElement("article", { className: "intec-var-card" },
                            React.createElement("span", { className: "intec-var-tag accent" }, "5.2.3 \u00B7 \u00CDndice de Sharpe"),
                            React.createElement("strong", { className: m.sharpe >= m.marketSharpe ? 'up' : '' }, fmtNum(m.sharpe, 2)),
                            React.createElement("small", null,
                                "Mercado (",
                                benchmarkTicker,
                                "): ",
                                fmtNum(m.marketSharpe, 2),
                                " \u00B7 Prima por riesgo total \u03C3")),
                        React.createElement("article", { className: "intec-var-card" },
                            React.createElement("span", { className: "intec-var-tag amber" }, "5.2.4 \u00B7 Medida de Modigliani (M\u00B2)"),
                            React.createElement("strong", { className: m.modiglianiAlpha >= 0 ? 'up' : 'down' }, fmtPct(m.modiglianiM2, 2, true)),
                            React.createElement("small", null,
                                "M\u00B2 alfa vs. ",
                                benchmarkTicker,
                                ": ",
                                React.createElement("b", null, fmtPct(m.modiglianiAlpha, 2, true)),
                                " (escala \u03C3_m/\u03C3_p = ",
                                fmtNum(m.modiglianiLeverage, 2),
                                "x)")),
                        React.createElement("article", { className: "intec-var-card" },
                            React.createElement("span", { className: "intec-var-tag red" }, "5.2.5 \u00B7 Tracking Error e IR"),
                            React.createElement("strong", { className: m.informationRatio >= 0 ? 'up' : 'down' },
                                "IR ",
                                fmtNum(m.informationRatio, 2)),
                            React.createElement("small", null,
                                "Tracking Error: ",
                                React.createElement("b", null, fmtPct(m.trackingError, 2)),
                                " \u00B7 Ret. activo: ",
                                fmtPct(m.activeReturnAnn, 2, true)))),
                    React.createElement("div", { className: "intec-subblock" },
                        React.createElement("h3", null, "Comparativa de desempe\u00F1o entre carteras"),
                        React.createElement("div", { className: "intec-table-wrap" },
                            React.createElement("table", { className: "simple-table intec-table" },
                                React.createElement("thead", null,
                                    React.createElement("tr", null,
                                        React.createElement("th", null, "Cartera"),
                                        React.createElement("th", null, "Ret. Anual"),
                                        React.createElement("th", null, "Volatilidad"),
                                        React.createElement("th", null, "Beta"),
                                        React.createElement("th", null, "Jensen (\u03B1)"),
                                        React.createElement("th", null, "Treynor"),
                                        React.createElement("th", null, "Sharpe"),
                                        React.createElement("th", null, "Modigliani (M\u00B2)"),
                                        React.createElement("th", null, "M\u00B2 Alfa"),
                                        React.createElement("th", null, "Tracking Err."),
                                        React.createElement("th", null, "Ratio Info."),
                                        React.createElement("th", null, "DD M\u00E1x."))),
                                React.createElement("tbody", null, evalSuite.portfolios.map(p => (React.createElement("tr", { key: p.id, className: p.id === 'current' ? 'sel' : p.isBenchmark ? 'intec-summary-row' : '' },
                                    React.createElement("td", null,
                                        React.createElement("b", null, p.label)),
                                    React.createElement("td", { className: p.annReturnArith >= 0 ? 'up' : 'down' }, fmtPct(p.annReturnArith, 2, true)),
                                    React.createElement("td", null, fmtPct(p.volAnn, 2)),
                                    React.createElement("td", null, fmtNum(p.beta, 2)),
                                    React.createElement("td", { className: p.jensenAlpha >= 0 ? 'up' : 'down' },
                                        React.createElement("b", null, fmtPct(p.jensenAlpha, 2, true))),
                                    React.createElement("td", null, p.treynor == null ? 'N/A' : fmtPct(p.treynor, 2, true)),
                                    React.createElement("td", null,
                                        React.createElement("b", null, fmtNum(p.sharpe, 2))),
                                    React.createElement("td", null, fmtPct(p.modiglianiM2, 2, true)),
                                    React.createElement("td", { className: p.modiglianiAlpha >= 0 ? 'up' : 'down' }, fmtPct(p.modiglianiAlpha, 2, true)),
                                    React.createElement("td", null, fmtPct(p.trackingError, 2)),
                                    React.createElement("td", { className: p.informationRatio >= 0 ? 'up' : 'down' }, fmtNum(p.informationRatio, 2)),
                                    React.createElement("td", { className: "down" },
                                        "\u2212",
                                        fmtPct(p.maxDrawdown, 1)))))))))))),
            (evalSuite === null || evalSuite === void 0 ? void 0 : evalSuite.ok) && (twrrResult === null || twrrResult === void 0 ? void 0 : twrrResult.ok) && (React.createElement("section", { className: "simple-panel", "aria-label": "Tema V: TWRR frente a MWRR" },
                React.createElement("header", { className: "intec-panel-head" },
                    React.createElement("div", null,
                        React.createElement("span", { className: "intec-unit-tag" }, "Tema 5.1 \u00B7 Rentabilidad del Inversor vs. Gestor"),
                        React.createElement("h2", null, "2. TWRR (Gestor de Fondos) vs. MWRR / TIR (Inversor)"),
                        React.createElement("p", { className: "intec-sub" }, "Simula aportes o retiros de efectivo en distintos momentos y observa por qu\u00E9 la rentabilidad del gestor (TWRR) nunca cambia mientras la del inversor (MWRR) depende del momento en que entr\u00F3 el dinero."))),
                React.createElement("div", { className: "intec-toggle-row", role: "group", "aria-label": "Escenarios r\u00E1pidos de flujos", style: { marginBottom: 14 } },
                    React.createElement("button", { type: "button", className: "intec-toggle-chip", "aria-pressed": cashFlows.length === 0, onClick: () => applyFlowScenario('none') }, "Sin flujos (TWRR = MWRR)"),
                    React.createElement("button", { type: "button", className: "intec-toggle-chip", onClick: () => applyFlowScenario('badTiming') }, "Aporte antes de ca\u00EDda (MWRR < TWRR)"),
                    React.createElement("button", { type: "button", className: "intec-toggle-chip", onClick: () => applyFlowScenario('goodTiming') }, "Aporte antes de rally (MWRR > TWRR)"),
                    React.createElement("button", { type: "button", className: "intec-toggle-chip", onClick: () => applyFlowScenario('dca') }, "Aportes peri\u00F3dicos (DCA)")),
                React.createElement("div", { className: "intec-kpis" },
                    React.createElement("div", null,
                        React.createElement("small", null, "TWRR Anual (Gestor)"),
                        React.createElement("strong", { className: twrrResult.twrrAnnual >= 0 ? 'up' : 'down' }, fmtPct(twrrResult.twrrAnnual, 2, true)),
                        React.createElement("em", null,
                            "Acumulado: ",
                            fmtPct(twrrResult.twrrTotal, 1, true),
                            " \u00B7 Inmune a flujos")),
                    React.createElement("div", null,
                        React.createElement("small", null, "MWRR / TIR Anual (Inversor)"),
                        React.createElement("strong", { className: twrrResult.mwrrAnnual >= 0 ? 'up' : 'down' }, fmtPct(twrrResult.mwrrAnnual, 2, true)),
                        React.createElement("em", null,
                            "Acumulado: ",
                            fmtPct(twrrResult.mwrrTotal, 1, true),
                            " \u00B7 Sensible al timing")),
                    React.createElement("div", null,
                        React.createElement("small", null, "Brecha de Timing (MWRR \u2212 TWRR)"),
                        React.createElement("strong", { className: twrrResult.timingGapAnnual >= 0 ? 'up' : 'down' }, fmtPct(twrrResult.timingGapAnnual, 2, true)),
                        React.createElement("em", null, Math.abs(twrrResult.timingGapAnnual) < 0.0005 ? 'Sin flujos externos: ambas coinciden' : twrrResult.timingGapAnnual > 0 ? 'El timing de flujos favoreció al inversor' : 'El timing de flujos perjudicó al inversor')),
                    React.createElement("div", null,
                        React.createElement("small", null, "Valor Final de la Cuenta"),
                        React.createElement("strong", null, fmtMoney(twrrResult.finalValue)),
                        React.createElement("em", null,
                            "Aporte neto ",
                            fmtMoney(twrrResult.netContributed),
                            " \u00B7 Ganancia ",
                            fmtMoney(twrrResult.dollarGain)))),
                React.createElement(TwrrFlowChart, { twrr: twrrResult }),
                React.createElement("div", { className: "intec-flow-builder" },
                    React.createElement("div", { className: "simple-switch intec-pill-group", role: "group", "aria-label": "Tipo de flujo" },
                        React.createElement("button", { type: "button", "aria-pressed": newFlowType === 'inflow', onClick: () => setNewFlowType('inflow') }, "+ Aporte"),
                        React.createElement("button", { type: "button", "aria-pressed": newFlowType === 'outflow', onClick: () => setNewFlowType('outflow') }, "\u2212 Retiro")),
                    React.createElement("label", { className: "intec-flow-input" },
                        React.createElement("span", null, "Monto ($)"),
                        React.createElement("input", { type: "number", min: "100", step: "5000", value: newFlowAmount, "aria-label": "Monto del flujo de efectivo", onChange: e => setNewFlowAmount(Math.max(100, Number(e.target.value) || 0)) })),
                    React.createElement("label", { className: "intec-flow-input" },
                        React.createElement("span", null,
                            "Momento del periodo (",
                            newFlowPctTime,
                            " %)"),
                        React.createElement("input", { type: "range", min: "10", max: "90", step: "5", value: newFlowPctTime, "aria-label": "Momento del flujo en el periodo", onChange: e => setNewFlowPctTime(Number(e.target.value)) })),
                    React.createElement("button", { type: "button", className: "intec-btn-ghost accent", onClick: addCustomFlow }, "Agregar flujo")),
                twrrResult.events.length > 0 && (React.createElement("div", { className: "intec-flow-chips" }, twrrResult.events.map(ev => (React.createElement("span", { key: ev.id, className: 'intec-flow-chip ' + (ev.amount >= 0 ? 'up' : 'down') },
                    React.createElement("b", null,
                        ev.amount >= 0 ? '+' : '−',
                        fmtMoney(Math.abs(ev.amount))),
                    " (",
                    ev.label,
                    " \u00B7 ",
                    fmtShortDate(ev.time),
                    ")",
                    React.createElement("button", { type: "button", "aria-label": `Eliminar ${ev.label}`, onClick: () => setCashFlows(prev => prev.filter(x => x.id !== ev.id)) }, "\u00D7")))))))),
            ((_a = evalSuite === null || evalSuite === void 0 ? void 0 : evalSuite.monitoring) === null || _a === void 0 ? void 0 : _a.ok) && (React.createElement("section", { className: "simple-panel", "aria-label": "Tema V: Monitoreo en el tiempo y Casos de Estudio" },
                React.createElement("header", { className: "intec-panel-head" },
                    React.createElement("div", null,
                        React.createElement("span", { className: "intec-unit-tag" }, "Exposici\u00F3n Final \u00B7 Monitoreo y Casos de Estudio"),
                        React.createElement("h2", null, "3. Monitoreo en el Tiempo: Rebalanceo vs. Buy & Hold"),
                        React.createElement("p", { className: "intec-sub" }, "Compara mantener pesos fijos mediante rebalanceo peri\u00F3dico frente a dejar derivar la cartera (Buy & Hold) y guarda/comparte casos de estudio para clase."))),
                React.createElement(MonitoringChart, { monitoring: evalSuite.monitoring }),
                React.createElement("div", { className: "intec-subblock" },
                    React.createElement("h3", null, "Deriva de pesos en Buy & Hold (sin rebalanceo)"),
                    React.createElement("div", { className: "intec-table-wrap" },
                        React.createElement("table", { className: "simple-table intec-table" },
                            React.createElement("thead", null,
                                React.createElement("tr", null,
                                    React.createElement("th", null, "Activo"),
                                    React.createElement("th", null, "Peso Objetivo Inicial"),
                                    React.createElement("th", null, "Peso Final sin Rebalancear"),
                                    React.createElement("th", null, "Deriva (Desviaci\u00F3n)"),
                                    React.createElement("th", null, "Acci\u00F3n de Monitoreo"))),
                            React.createElement("tbody", null, evalSuite.monitoring.buyHold.finalDriftWeights.map((d, idx) => (React.createElement("tr", { key: d.ticker },
                                React.createElement("td", { className: "tk" },
                                    React.createElement("i", { className: "intec-dot", style: { background: COLORS[idx % COLORS.length] } }),
                                    React.createElement("b", null, d.ticker)),
                                React.createElement("td", null, fmtPct(d.targetWeight, 1)),
                                React.createElement("td", null,
                                    React.createElement("b", null, fmtPct(d.finalWeight, 1))),
                                React.createElement("td", { className: d.drift >= 0 ? 'up' : 'down' }, fmtPct(d.drift, 1, true)),
                                React.createElement("td", null, Math.abs(d.drift) < 0.02
                                    ? React.createElement("span", { className: "intec-status-tag" }, "En rango")
                                    : d.drift > 0
                                        ? React.createElement("span", { className: "intec-status-tag down" }, "Sobreponderado \u00B7 Recortar")
                                        : React.createElement("span", { className: "intec-status-tag up" }, "Infraponderado \u00B7 Comprar"))))))))),
                React.createElement("div", { className: "intec-cases-box" },
                    React.createElement("div", { className: "intec-cases-head" },
                        React.createElement("div", null,
                            React.createElement("h3", null, "Carteras guardadas y Casos de Estudio (.json)"),
                            React.createElement("p", { className: "intec-note", style: { marginTop: 2 } },
                                "Guarda tu portafolio para monitorearlo semana a semana, o exporta un archivo ",
                                React.createElement("code", null, ".json"),
                                " para que el docente comparta el mismo caso con toda la clase.")),
                        React.createElement("div", { className: "intec-weight-actions" },
                            React.createElement("button", { type: "button", className: "intec-btn-ghost", onClick: () => onExportCaseJson(caseName, cashFlows) }, "Exportar caso (.json)"),
                            React.createElement("button", { type: "button", className: "intec-btn-ghost", onClick: () => { var _a, _b; return (_b = (_a = fileInputRef.current) === null || _a === void 0 ? void 0 : _a.click) === null || _b === void 0 ? void 0 : _b.call(_a); } }, "Importar caso (.json)"),
                            React.createElement("input", { ref: fileInputRef, type: "file", accept: ".json,application/json", style: { display: 'none' }, onChange: e => { var _a; const f = (_a = e.target.files) === null || _a === void 0 ? void 0 : _a[0]; if (f)
                                    onImportCaseFile(f); e.target.value = ''; } }))),
                    React.createElement("div", { className: "intec-save-row" },
                        React.createElement("input", { type: "text", placeholder: "Nombre del portafolio o caso (ej.: Grupo 2 \u00B7 Cartera Conservadora)", "aria-label": "Nombre del caso a guardar", value: caseName, onChange: e => setCaseName(e.target.value) }),
                        React.createElement("button", { type: "button", className: "intec-btn-ghost accent", onClick: () => { onSaveCase(caseName || `Cartera ${dataset.assets.map(a => a.ticker).slice(0, 3).join('-')}`, cashFlows); setCaseName(''); } }, "Guardar cartera")),
                    savedCases.length > 0 && (React.createElement("div", { className: "intec-saved-list" }, savedCases.map(sc => (React.createElement("div", { key: sc.id, className: "intec-saved-item" },
                        React.createElement("div", null,
                            React.createElement("strong", null, sc.name),
                            React.createElement("small", null,
                                sc.tickers.join(', '),
                                " \u00B7 ",
                                sc.freq,
                                " / ",
                                sc.range,
                                " \u00B7 Bench ",
                                sc.benchmarkTicker,
                                " \u00B7 Rf ",
                                sc.riskFreePct,
                                " %")),
                        React.createElement("div", { className: "intec-weight-actions" },
                            React.createElement("button", { type: "button", className: "intec-btn-mini", onClick: () => onLoadCase(sc) }, "Cargar y actualizar"),
                            React.createElement("button", { type: "button", className: "intec-btn-ghost", onClick: () => onDeleteCase(sc.id) }, "Eliminar"))))))))))));
    }
    function IntecMode({ notify }) {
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
            if (p.benchmark)
                setBenchmarkTicker(p.benchmark);
        };
        const handleFreqChange = nextFreq => {
            setFreq(nextFreq);
            setHorizonPeriods(1);
        };
        // Descarga en un solo lote (/api/charts) los activos + el benchmark y alinea las series por fechas comunes.
        // Admite overrides opcionales para cargar directamente un caso de estudio guardado o importado (.json).
        const loadPortfolioData = useCallback(async (override = null) => {
            var _a;
            const targetText = (override === null || override === void 0 ? void 0 : override.tickers) ? override.tickers.join(', ') : tickersText;
            const targetFreq = (override === null || override === void 0 ? void 0 : override.freq) || freq;
            const targetRange = (override === null || override === void 0 ? void 0 : override.range) || range;
            const targetBench = (override === null || override === void 0 ? void 0 : override.benchmarkTicker) || benchmarkTicker || 'SPY';
            const symbols = parseTickersInput(targetText);
            if (symbols.length < 2) {
                setError('Ingresa al menos 2 símbolos bursátiles válidos (ej. SPY, QQQ, TLT, GLD).');
                return;
            }
            setLoading(true);
            setError('');
            try {
                const fDef = core.FREQUENCIES.find(f => f.id === targetFreq) || core.FREQUENCIES[1];
                const benchSym = String(targetBench).trim().toUpperCase();
                const requestSymbols = symbols.includes(benchSym) ? symbols : [...symbols, benchSym];
                const resp = await fetch('/api/charts', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ symbols: requestSymbols, interval: fDef.yahooInterval, range: targetRange, compact: true }),
                });
                if (!resp.ok)
                    throw new Error(`Error del servidor (HTTP ${resp.status})`);
                const json = await resp.json();
                const rawResults = (json === null || json === void 0 ? void 0 : json.results) || {};
                // Enriquecimiento opcional con nombres completos desde /api/quotes sin bloquear si falla.
                let quotesMap = {};
                try {
                    if (typeof ((_a = window.StockScannerApi) === null || _a === void 0 ? void 0 : _a.fetchQuotes) === 'function') {
                        quotesMap = await window.StockScannerApi.fetchQuotes(symbols);
                    }
                }
                catch { }
                const failed = [];
                const parsed = symbols.map(sym => {
                    const item = core.parseYahooChartPayload(sym, rawResults[sym]);
                    if (!item.ok) {
                        failed.push(`${sym} (${item.error})`);
                        return item;
                    }
                    const q = quotesMap === null || quotesMap === void 0 ? void 0 : quotesMap[sym];
                    if ((q === null || q === void 0 ? void 0 : q.shortName) || (q === null || q === void 0 ? void 0 : q.longName))
                        item.name = q.shortName || q.longName;
                    return item;
                });
                const aligned = core.alignAssetSeries(parsed, targetFreq);
                if (!aligned.ok) {
                    setError(aligned.error);
                    setDataset(null);
                    setBenchmarkData(null);
                    return;
                }
                setDataset(aligned);
                setIsOfflineDemo(false);
                if (Array.isArray(override === null || override === void 0 ? void 0 : override.weights) && override.weights.length === aligned.assets.length) {
                    setRawWeights(override.weights.map(w => Number(Number(w).toFixed(2))));
                }
                else {
                    const eq = 100 / aligned.assets.length;
                    setRawWeights(aligned.assets.map(() => Number(eq.toFixed(2))));
                }
                setFocusTicker(null);
                // Alinear el benchmark descargado en el mismo lote para Tema IV (CAPM) y Tema V (Evaluación).
                const cc = capmCore();
                if (cc) {
                    const benchParsed = core.parseYahooChartPayload(benchSym, rawResults[benchSym]);
                    setBenchmarkData(benchParsed.ok ? cc.alignBenchmarkToDataset(benchParsed, aligned) : { ok: false, error: benchParsed.error });
                }
                if (failed.length && notify) {
                    notify({ type: 'warning', title: 'Algunos símbolos no se pudieron cargar', message: failed.join(' · ') });
                }
            }
            catch (err) {
                setError((err === null || err === void 0 ? void 0 : err.message) || 'No se pudieron descargar los datos históricos.');
            }
            finally {
                setLoading(false);
            }
        }, [tickersText, freq, range, benchmarkTicker, core, notify]);
        const handleSaveCase = useCallback((name, cashFlows = []) => {
            if (!(dataset === null || dataset === void 0 ? void 0 : dataset.ok))
                return;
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
            if (notify)
                notify({ type: 'success', title: 'Cartera guardada', message: `"${entry.name}" quedó guardada para monitoreo.` });
        }, [dataset, rawWeights, freq, range, capital, riskFreePct, benchmarkTicker, notify]);
        const handleDeleteCase = useCallback(id => {
            setSavedCases(prev => {
                const next = prev.filter(x => x.id !== id);
                saveSavedCases(next);
                return next;
            });
        }, []);
        const handleLoadCase = useCallback(async (sc) => {
            var _a, _b;
            if (!((_a = sc === null || sc === void 0 ? void 0 : sc.tickers) === null || _a === void 0 ? void 0 : _a.length))
                return;
            setPresetId('');
            setTickersText(sc.tickers.join(', '));
            setFreq(sc.freq || '1wk');
            setRange(sc.range || '3y');
            setCapital(sc.capital || 100000);
            setRiskFreePct((_b = sc.riskFreePct) !== null && _b !== void 0 ? _b : 4.5);
            setBenchmarkTicker(sc.benchmarkTicker || 'SPY');
            await loadPortfolioData(sc);
            if (notify)
                notify({ type: 'success', title: 'Caso cargado', message: `Se actualizó "${sc.name}" con precios vigentes.` });
        }, [loadPortfolioData, notify]);
        const handleExportCaseJson = useCallback((name, cashFlows = []) => {
            if (!(dataset === null || dataset === void 0 ? void 0 : dataset.ok))
                return;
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
            if (notify)
                notify({ type: 'success', title: 'Caso de estudio exportado', message: 'Comparte este archivo .json con la clase para replicar exactamente la práctica.' });
        }, [dataset, rawWeights, freq, range, capital, riskFreePct, benchmarkTicker, notify]);
        const handleImportCaseFile = useCallback(async (file) => {
            if (!file)
                return;
            const ec = evalCore();
            try {
                const text = await file.text();
                const parsed = ec.parseCaseStudyJson(text);
                if (!parsed.ok) {
                    if (notify)
                        notify({ type: 'error', title: 'Caso inválido', message: parsed.error });
                    return;
                }
                await handleLoadCase(parsed.caseStudy);
            }
            catch (err) {
                if (notify)
                    notify({ type: 'error', title: 'Error al importar', message: (err === null || err === void 0 ? void 0 : err.message) || 'No se pudo leer el archivo.' });
            }
        }, [handleLoadCase, notify]);
        // Respaldo de aula sin internet: carga una cartera multi-activo realista (3 años semanales, determinística).
        const loadOfflineDemo = useCallback(() => {
            const demo = core.buildOfflineDemoBundle(2026);
            if (!(demo === null || demo === void 0 ? void 0 : demo.ok))
                return;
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
            if (cc) {
                setBenchmarkData(cc.alignBenchmarkToDataset(demo.benchmarkParsed, demo.dataset));
            }
            if (notify) {
                notify({ type: 'info', title: 'Modo práctica offline activo', message: 'Se cargaron 3 años semanales de ejemplo (SPY, QQQ, EFA, TLT, GLD) sin depender de Yahoo Finance.' });
            }
        }, [core, notify]);
        const handlePrintReport = useCallback(() => {
            if (typeof window !== 'undefined' && typeof window.print === 'function')
                window.print();
        }, []);
        // Cambia el índice de mercado (benchmark) desde Tema IV/V descargando sólo ese símbolo.
        const handleChangeBenchmark = useCallback(async (nextBench) => {
            var _a;
            const sym = String(nextBench || 'SPY').trim().toUpperCase();
            setBenchmarkTicker(sym);
            if (!(dataset === null || dataset === void 0 ? void 0 : dataset.ok))
                return;
            const cc = capmCore();
            if (!cc)
                return;
            setBenchmarkLoading(true);
            try {
                const fDef = core.FREQUENCIES.find(f => f.id === dataset.tf) || core.FREQUENCIES[1];
                const resp = await fetch('/api/charts', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ symbols: [sym], interval: fDef.yahooInterval, range, compact: true }),
                });
                if (!resp.ok)
                    throw new Error(`HTTP ${resp.status}`);
                const json = await resp.json();
                const benchParsed = core.parseYahooChartPayload(sym, (_a = json === null || json === void 0 ? void 0 : json.results) === null || _a === void 0 ? void 0 : _a[sym]);
                setBenchmarkData(benchParsed.ok ? cc.alignBenchmarkToDataset(benchParsed, dataset) : { ok: false, error: benchParsed.error });
            }
            catch (err) {
                setBenchmarkData({ ok: false, error: (err === null || err === void 0 ? void 0 : err.message) || `Error cargando ${sym}` });
            }
            finally {
                setBenchmarkLoading(false);
            }
        }, [dataset, range, core]);
        const weightSum = useMemo(() => rawWeights.reduce((a, b) => a + (Number(b) || 0), 0), [rawWeights]);
        const riskResult = useMemo(() => {
            if (!(dataset === null || dataset === void 0 ? void 0 : dataset.ok))
                return null;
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
            var _a;
            if (!((_a = dataset === null || dataset === void 0 ? void 0 : dataset.assets) === null || _a === void 0 ? void 0 : _a.length))
                return;
            const eq = Number((100 / dataset.assets.length).toFixed(2));
            setRawWeights(dataset.assets.map(() => eq));
        };
        const normalizeRawWeights = () => {
            if (!rawWeights.length)
                return;
            const sum = rawWeights.reduce((a, b) => a + Math.max(0, Number(b) || 0), 0);
            if (sum <= 0) {
                setEqualWeights();
                return;
            }
            setRawWeights(rawWeights.map(w => Number(((Math.max(0, Number(w) || 0) / sum) * 100).toFixed(2))));
        };
        const updateWeight = (idx, value) => {
            const v = Math.max(0, Math.min(100, Number(value) || 0));
            setRawWeights(prev => prev.map((x, i) => (i === idx ? v : x)));
        };
        const handleExportCsv = () => {
            if (!(dataset === null || dataset === void 0 ? void 0 : dataset.ok) || !riskResult)
                return;
            const csv = core.exportTemas12Csv(dataset, riskResult);
            const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = `INTEC_LIF305_Temas1_2_${new Date().toISOString().slice(0, 10)}.csv`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 1000);
            if (notify)
                notify({ type: 'success', title: 'Reporte CSV descargado', message: 'Incluye estadísticas, contribución al riesgo, VaR/CVaR y matrices.' });
        };
        // Pares de mayor y menor correlación para comentario didáctico automático.
        const corrExtremes = useMemo(() => {
            if (!(dataset === null || dataset === void 0 ? void 0 : dataset.ok) || dataset.assets.length < 2)
                return null;
            let hi = null, lo = null;
            const n = dataset.assets.length;
            for (let i = 0; i < n; i++) {
                for (let j = i + 1; j < n; j++) {
                    const rho = dataset.corr[i][j];
                    const pair = { a: dataset.assets[i].ticker, b: dataset.assets[j].ticker, rho };
                    if (!hi || rho > hi.rho)
                        hi = pair;
                    if (!lo || rho < lo.rho)
                        lo = pair;
                }
            }
            return { hi, lo };
        }, [dataset]);
        const activeHorizonLabel = useMemo(() => {
            const found = freqDef.horizons.find(h => h.id === horizonPeriods);
            return found ? found.label : `${horizonPeriods} ${freqDef.shortLabel}`;
        }, [freqDef, horizonPeriods]);
        const currentUnit = UNITS.find(u => u.id === activeUnit) || UNITS[0];
        return (React.createElement("div", { className: "simple-mode intec-mode" },
            React.createElement("section", { className: "simple-hero intec-hero" },
                React.createElement("div", { className: "intec-hero-top" },
                    React.createElement("div", { className: "intec-course-pill" },
                        React.createElement("span", null, "INTEC"),
                        React.createElement("b", null, "LIF305"),
                        React.createElement("span", null, "Portafolios e Instrumentos de Inversi\u00F3n"),
                        isOfflineDemo && React.createElement("em", { className: "intec-offline-pill" }, "Offline Demo")),
                    (dataset === null || dataset === void 0 ? void 0 : dataset.ok) && (React.createElement("button", { type: "button", className: "intec-btn-ghost intec-no-print", onClick: handlePrintReport }, "Imprimir / Guardar PDF"))),
                React.createElement("h1", null, "Laboratorio de Portafolios"),
                React.createElement("p", null, "Pr\u00E1ctica interactiva alineada al programa de la asignatura: mide retorno, varianza, correlaci\u00F3n, frontera eficiente, CAPM, evaluaci\u00F3n ajustada por riesgo y monitoreo en el tiempo.")),
            React.createElement("nav", { className: "intec-unit-nav", "aria-label": "Unidades del programa LIF305" }, UNITS.map(u => (React.createElement("button", { key: u.id, type: "button", className: 'intec-unit-tab' + (activeUnit === u.id ? ' active' : '') + (u.ready ? '' : ' soon'), "aria-pressed": activeUnit === u.id, onClick: () => setActiveUnit(u.id) },
                React.createElement("span", { className: "intec-unit-badge" },
                    u.badge,
                    " ",
                    !u.ready && React.createElement("small", null, "Pr\u00F3ximo")),
                React.createElement("strong", null, u.title),
                React.createElement("em", null, u.weeks))))),
            activeUnit === 'u3' ? (React.createElement(Tema3Section, { dataset: dataset, loading: loading, capital: capital, riskFreePct: riskFreePct, setRiskFreePct: setRiskFreePct, rawWeights: rawWeights, onApplyWeights: (weights, label) => {
                    setRawWeights(weights.map(w => Number((Math.max(0, w) * 100).toFixed(2))));
                    if (notify)
                        notify({ type: 'success', title: 'Pesos aplicados a Mi Cartera', message: `Se copiaron los pesos de "${label}". Puedes revisar su VaR y contribución al riesgo en Temas I–II.` });
                }, onLoadDefault: () => loadPortfolioData(), onGoSetup: () => setActiveUnit('u12'), notify: notify })) : activeUnit === 'u4' ? (React.createElement(Tema4Section, { dataset: dataset, benchmarkTicker: benchmarkTicker, benchmarkData: benchmarkData, benchmarkLoading: benchmarkLoading, onChangeBenchmark: handleChangeBenchmark, loading: loading, riskFreePct: riskFreePct, setRiskFreePct: setRiskFreePct, rawWeights: rawWeights, freqShort: freqDef.shortLabel, onLoadDefault: () => loadPortfolioData(), onGoSetup: () => setActiveUnit('u12'), notify: notify })) : activeUnit === 'u5' ? (React.createElement(Tema5Section, { dataset: dataset, benchmarkTicker: benchmarkTicker, benchmarkData: benchmarkData, benchmarkLoading: benchmarkLoading, onChangeBenchmark: handleChangeBenchmark, loading: loading, capital: capital, riskFreePct: riskFreePct, setRiskFreePct: setRiskFreePct, rawWeights: rawWeights, freq: freq, range: range, savedCases: savedCases, onSaveCase: handleSaveCase, onDeleteCase: handleDeleteCase, onLoadCase: handleLoadCase, onExportCaseJson: handleExportCaseJson, onImportCaseFile: handleImportCaseFile, onLoadDefault: () => loadPortfolioData(), onGoSetup: () => setActiveUnit('u12'), notify: notify })) : (React.createElement(React.Fragment, null,
                React.createElement("section", { className: "simple-panel intec-setup", "aria-label": "Selecci\u00F3n de activos y par\u00E1metros" },
                    React.createElement("header", { className: "intec-panel-head" },
                        React.createElement("div", null,
                            React.createElement("span", { className: "intec-unit-tag" }, "Tema I \u00B7 Proceso de Inversi\u00F3n"),
                            React.createElement("h2", null, "1. Elige los instrumentos y el periodo de estudio")),
                        (dataset === null || dataset === void 0 ? void 0 : dataset.ok) && (React.createElement("button", { type: "button", className: "intec-btn-ghost", onClick: handleExportCsv }, "Exportar CSV (Excel)"))),
                    React.createElement("div", { className: "intec-presets", role: "group", "aria-label": "Canastas pedag\u00F3gicas" }, core.PRESETS.map(p => (React.createElement("button", { key: p.id, type: "button", className: "simple-card intec-preset-card", "aria-pressed": presetId === p.id, onClick: () => selectPreset(p) },
                        React.createElement("strong", null, p.name),
                        React.createElement("small", null, p.blurb),
                        React.createElement("code", null, p.tickers.join(' · ')))))),
                    React.createElement("div", { className: "intec-controls-grid" },
                        React.createElement("label", { className: "intec-field intec-field-wide" },
                            React.createElement("span", null, "S\u00EDmbolos (2 a 15 activos separados por coma o espacio)"),
                            React.createElement("input", { type: "text", value: tickersText, "aria-label": "S\u00EDmbolos del portafolio", placeholder: "Ej.: SPY, QQQ, EFA, TLT, GLD", onChange: e => { setPresetId(''); setTickersText(e.target.value); } }),
                            React.createElement("small", null,
                                parsedTickers.length,
                                " activo",
                                parsedTickers.length === 1 ? '' : 's',
                                " detectado",
                                parsedTickers.length === 1 ? '' : 's',
                                ": ",
                                parsedTickers.join(', ') || 'ninguno')),
                        React.createElement("div", { className: "intec-field" },
                            React.createElement("span", null, "Frecuencia de retornos"),
                            React.createElement("div", { className: "simple-switch intec-pill-group", role: "group", "aria-label": "Frecuencia de retornos" }, core.FREQUENCIES.map(f => (React.createElement("button", { key: f.id, type: "button", "aria-pressed": freq === f.id, onClick: () => handleFreqChange(f.id) }, f.label))))),
                        React.createElement("div", { className: "intec-field" },
                            React.createElement("span", null, "Horizonte hist\u00F3rico"),
                            React.createElement("div", { className: "simple-switch intec-pill-group", role: "group", "aria-label": "Horizonte hist\u00F3rico" }, core.RANGES.map(r => (React.createElement("button", { key: r.id, type: "button", "aria-pressed": range === r.id, onClick: () => setRange(r.id) }, r.label))))),
                        React.createElement("label", { className: "intec-field" },
                            React.createElement("span", null, "Capital de estudio ($)"),
                            React.createElement("input", { type: "number", min: "100", step: "1000", value: capital, "aria-label": "Capital de estudio", onChange: e => setCapital(Math.max(100, Number(e.target.value) || 0)) })),
                        React.createElement("label", { className: "intec-field" },
                            React.createElement("span", null, "Tasa libre de riesgo Rf (% anual)"),
                            React.createElement("input", { type: "number", min: "0", max: "30", step: "0.25", value: riskFreePct, "aria-label": "Tasa libre de riesgo anual", onChange: e => setRiskFreePct(Math.max(0, Math.min(30, Number(e.target.value) || 0))) }))),
                    React.createElement("div", { className: "intec-launch-row" },
                        React.createElement("button", { type: "button", className: "simple-play", disabled: loading || parsedTickers.length < 2, onClick: () => loadPortfolioData() }, loading ? 'Descargando series históricas…' : (dataset === null || dataset === void 0 ? void 0 : dataset.ok) ? 'Actualizar datos y recalcular' : 'Cargar datos y analizar cartera'),
                        React.createElement("button", { type: "button", className: "intec-btn-ghost", disabled: loading, onClick: loadOfflineDemo, title: "Carga una cartera multi-activo de ejemplo de 3 a\u00F1os sin conexi\u00F3n a Yahoo Finance (respaldo para clase)" }, "Datos de pr\u00E1ctica offline"),
                        (dataset === null || dataset === void 0 ? void 0 : dataset.ok) && (React.createElement("span", { className: "intec-dataset-meta" },
                            "Periodo alineado: ",
                            React.createElement("b", null, fmtDate(dataset.startTime)),
                            " a ",
                            React.createElement("b", null, fmtDate(dataset.endTime)),
                            " \u00B7 ",
                            React.createElement("b", null, dataset.obsCount),
                            " retornos (",
                            dataset.freqLabel.toLowerCase(),
                            ")",
                            isOfflineDemo ? ' · Datos de práctica offline' : ''))),
                    error && (React.createElement("div", { className: "intec-error", role: "alert" },
                        React.createElement("span", null, error),
                        React.createElement("button", { type: "button", className: "intec-btn-mini", style: { marginLeft: 10 }, onClick: loadOfflineDemo }, "Usar datos offline de respaldo")))),
                (dataset === null || dataset === void 0 ? void 0 : dataset.ok) && riskResult && (React.createElement(React.Fragment, null,
                    React.createElement("section", { className: "simple-panel", "aria-label": "Asignaci\u00F3n de pesos del portafolio" },
                        React.createElement("header", { className: "intec-panel-head" },
                            React.createElement("div", null,
                                React.createElement("span", { className: "intec-unit-tag" }, "Tema I \u00B7 Composici\u00F3n"),
                                React.createElement("h2", null, "2. Asigna los pesos de la cartera"),
                                React.createElement("p", { className: "intec-sub" }, "Ajusta cualquier peso para observar al instante su impacto en la volatilidad, la diversificaci\u00F3n y el VaR.")),
                            React.createElement("div", { className: "intec-weight-actions" },
                                React.createElement("span", { className: 'intec-sum-pill' + (Math.abs(weightSum - 100) > 0.2 ? ' warn' : '') },
                                    "Suma ingresada: ",
                                    fmtNum(weightSum, 1),
                                    " %"),
                                React.createElement("button", { type: "button", className: "intec-btn-ghost", onClick: setEqualWeights }, "Pesos iguales (1/N)"),
                                Math.abs(weightSum - 100) > 0.2 && (React.createElement("button", { type: "button", className: "intec-btn-ghost accent", onClick: normalizeRawWeights }, "Normalizar a 100 %")))),
                        React.createElement("div", { className: "intec-weights-grid" }, dataset.assets.map((a, i) => {
                            var _a;
                            const normW = riskResult.weights[i];
                            return (React.createElement("div", { key: a.ticker, className: "intec-weight-row" },
                                React.createElement("div", { className: "intec-weight-label" },
                                    React.createElement("i", { className: "intec-dot", style: { background: COLORS[i % COLORS.length] } }),
                                    React.createElement("div", null,
                                        React.createElement("strong", null, a.ticker),
                                        React.createElement("small", { title: a.name }, a.name !== a.ticker ? a.name : fmtMoney(a.lastPrice)))),
                                React.createElement("input", { type: "range", min: "0", max: "100", step: "1", "aria-label": `Peso de ${a.ticker}`, value: Math.round(rawWeights[i] || 0), onChange: e => updateWeight(i, e.target.value) }),
                                React.createElement("div", { className: "intec-weight-num" },
                                    React.createElement("input", { type: "number", min: "0", max: "100", step: "0.5", "aria-label": `Peso porcentual de ${a.ticker}`, value: (_a = rawWeights[i]) !== null && _a !== void 0 ? _a : 0, onChange: e => updateWeight(i, e.target.value) }),
                                    React.createElement("span", null, "%")),
                                React.createElement("span", { className: "intec-weight-amt", title: "Monto efectivo normalizado al 100 %" }, fmtMoney(normW * capital))));
                        }))),
                    React.createElement("section", { className: "simple-panel", "aria-label": "Tema I: Retorno y riesgo" },
                        React.createElement("header", { className: "intec-panel-head" },
                            React.createElement("div", null,
                                React.createElement("span", { className: "intec-unit-tag" }, "Tema I \u00B7 Retorno y Riesgo"),
                                React.createElement("h2", null, "3. Retorno, volatilidad y efecto diversificaci\u00F3n")),
                            React.createElement("button", { type: "button", className: "intec-btn-ghost", "aria-expanded": showFormulas1, onClick: () => setShowFormulas1(v => !v) }, showFormulas1 ? 'Ocultar fórmulas' : 'ⓘ Ver fórmulas')),
                        showFormulas1 && (React.createElement("div", { className: "intec-formulas" },
                            React.createElement("div", null,
                                React.createElement("b", null, "Retorno aritm\u00E9tico anualizado:"),
                                " \u03BC_anual = r\u0304 \u00B7 ppy (con ppy = ",
                                dataset.ppy,
                                " periodos/a\u00F1o)."),
                            React.createElement("div", null,
                                React.createElement("b", null, "CAGR (geom\u00E9trico):"),
                                " (\u220F(1 + r_t))^(ppy/T) \u2212 1. Mide el crecimiento compuesto real."),
                            React.createElement("div", null,
                                React.createElement("b", null, "Varianza y volatilidad de cartera:"),
                                " \u03C3_p\u00B2 = w\u1D40 \u03A3 w; \u03C3_p = \u221A(w\u1D40 \u03A3_anual w)."),
                            React.createElement("div", null,
                                React.createElement("b", null, "Ratio de diversificaci\u00F3n:"),
                                " DR = (\u2211 |w_i| \u03C3_i) / \u03C3_p. Cuando las correlaciones son menores que 1, DR > 1 y el riesgo del portafolio es menor que el promedio ponderado de sus activos."))),
                        React.createElement("div", { className: "intec-kpis" },
                            React.createElement("div", null,
                                React.createElement("small", null, "Retorno Anual (Arit.)"),
                                React.createElement("strong", { className: riskResult.stats.annReturnArith >= 0 ? 'up' : 'down' }, fmtPct(riskResult.stats.annReturnArith, 2, true)),
                                React.createElement("em", null,
                                    "CAGR compuesto: ",
                                    fmtPct(riskResult.stats.annReturnGeom, 2, true))),
                            React.createElement("div", null,
                                React.createElement("small", null, "Volatilidad Anual (\u03C3p)"),
                                React.createElement("strong", null, fmtPct(riskResult.stats.volAnn, 2)),
                                React.createElement("em", null,
                                    "Varianza anual: ",
                                    fmtNum(riskResult.stats.varAnn, 4))),
                            React.createElement("div", null,
                                React.createElement("small", null, "Ahorro por Diversificaci\u00F3n"),
                                React.createElement("strong", { className: "up" },
                                    "\u2212",
                                    fmtPct(riskResult.stats.riskReductionPct, 1)),
                                React.createElement("em", null,
                                    "DR: ",
                                    fmtNum(riskResult.stats.diversificationRatio, 2),
                                    "x (vs. ",
                                    fmtPct(riskResult.stats.weightedAvgVol, 1),
                                    " sin div.)")),
                            React.createElement("div", null,
                                React.createElement("small", null, "Ratio de Sharpe"),
                                React.createElement("strong", null, fmtNum(riskResult.stats.sharpe, 2)),
                                React.createElement("em", null,
                                    "Drawdown m\u00E1x.: \u2212",
                                    fmtPct(riskResult.stats.maxDrawdown, 1)))),
                        React.createElement("div", { className: "intec-subblock" },
                            React.createElement("div", { className: "intec-subblock-head" },
                                React.createElement("h3", null,
                                    "Evoluci\u00F3n comparada (Base 100 = ",
                                    fmtDate(dataset.startTime),
                                    ")"),
                                React.createElement("div", { className: "intec-chip-legend" },
                                    React.createElement("button", { type: "button", className: !focusTicker ? 'active' : '', onClick: () => setFocusTicker(null) },
                                        React.createElement("i", { style: { background: 'var(--text-0)' } }),
                                        "Portafolio (",
                                        fmtNum(riskResult.base100[riskResult.base100.length - 1], 1),
                                        ")"),
                                    dataset.assets.map((a, idx) => (React.createElement("button", { key: a.ticker, type: "button", className: focusTicker === a.ticker ? 'active' : '', onClick: () => setFocusTicker(cur => (cur === a.ticker ? null : a.ticker)) },
                                        React.createElement("i", { style: { background: COLORS[idx % COLORS.length] } }),
                                        a.ticker,
                                        " (",
                                        fmtNum(a.base100[a.base100.length - 1], 1),
                                        ")"))))),
                            React.createElement(Base100Chart, { dataset: dataset, portfolioBase100: riskResult.base100, focusTicker: focusTicker })),
                        React.createElement("div", { className: "intec-table-wrap" },
                            React.createElement("table", { className: "simple-table intec-table" },
                                React.createElement("thead", null,
                                    React.createElement("tr", null,
                                        React.createElement("th", null, "Activo"),
                                        React.createElement("th", null, "Peso"),
                                        React.createElement("th", null, "Precio"),
                                        React.createElement("th", { title: "Media aritm\u00E9tica por periodo" },
                                            "Ret. ",
                                            freqDef.shortLabel),
                                        React.createElement("th", { title: "Media aritm\u00E9tica anualizada" }, "Ret. anual"),
                                        React.createElement("th", { title: "Tasa de crecimiento anual compuesta" }, "CAGR"),
                                        React.createElement("th", { title: "Desviaci\u00F3n est\u00E1ndar anualizada" }, "Volatilidad"),
                                        React.createElement("th", { title: "Varianza anualizada" }, "Varianza"),
                                        React.createElement("th", { title: "Asimetr\u00EDa de los retornos (negativa = cola izquierda m\u00E1s larga)" }, "Asimetr\u00EDa"),
                                        React.createElement("th", { title: "Exceso de curtosis (>0 indica colas m\u00E1s pesadas que la Normal)" }, "Curtosis"),
                                        React.createElement("th", { title: "Correlaci\u00F3n media con el resto de activos" }, "Corr. media"),
                                        React.createElement("th", { title: "Porcentaje de la volatilidad total del portafolio explicado por este activo" }, "Aporte riesgo"))),
                                React.createElement("tbody", null,
                                    dataset.assets.map((a, i) => {
                                        const rc = riskResult.riskContributions[i];
                                        return (React.createElement("tr", { key: a.ticker, className: focusTicker === a.ticker ? 'sel' : '', onClick: () => setFocusTicker(cur => (cur === a.ticker ? null : a.ticker)) },
                                            React.createElement("td", { className: "tk" },
                                                React.createElement("i", { className: "intec-dot", style: { background: COLORS[i % COLORS.length] } }),
                                                React.createElement("b", null, a.ticker)),
                                            React.createElement("td", null, fmtPct(rc.weight, 1)),
                                            React.createElement("td", null, fmtNum(a.lastPrice, 2)),
                                            React.createElement("td", { className: a.stats.meanPeriod >= 0 ? 'up' : 'down' }, fmtPct(a.stats.meanPeriod, 2, true)),
                                            React.createElement("td", { className: a.stats.annReturnArith >= 0 ? 'up' : 'down' }, fmtPct(a.stats.annReturnArith, 2, true)),
                                            React.createElement("td", { className: a.stats.annReturnGeom >= 0 ? 'up' : 'down' }, fmtPct(a.stats.annReturnGeom, 2, true)),
                                            React.createElement("td", null, fmtPct(a.stats.volAnn, 2)),
                                            React.createElement("td", null, fmtNum(a.stats.varAnn, 4)),
                                            React.createElement("td", null, fmtNum(a.stats.skewness, 2)),
                                            React.createElement("td", null, fmtNum(a.stats.excessKurtosis, 2)),
                                            React.createElement("td", null, fmtNum(a.avgCorr, 2)),
                                            React.createElement("td", null,
                                                React.createElement("b", null, fmtPct(rc.pcr, 1)))));
                                    }),
                                    React.createElement("tr", { className: "intec-summary-row" },
                                        React.createElement("td", { className: "tk" },
                                            React.createElement("b", null, "PORTAFOLIO")),
                                        React.createElement("td", null, "100,0 %"),
                                        React.createElement("td", null, "\u2014"),
                                        React.createElement("td", { className: riskResult.stats.meanPeriod >= 0 ? 'up' : 'down' }, fmtPct(riskResult.stats.meanPeriod, 2, true)),
                                        React.createElement("td", { className: riskResult.stats.annReturnArith >= 0 ? 'up' : 'down' }, fmtPct(riskResult.stats.annReturnArith, 2, true)),
                                        React.createElement("td", { className: riskResult.stats.annReturnGeom >= 0 ? 'up' : 'down' }, fmtPct(riskResult.stats.annReturnGeom, 2, true)),
                                        React.createElement("td", null,
                                            React.createElement("b", null, fmtPct(riskResult.stats.volAnn, 2))),
                                        React.createElement("td", null, fmtNum(riskResult.stats.varAnn, 4)),
                                        React.createElement("td", null, fmtNum(riskResult.stats.skewness, 2)),
                                        React.createElement("td", null, fmtNum(riskResult.stats.excessKurtosis, 2)),
                                        React.createElement("td", null, fmtNum(dataset.avgCorr, 2)),
                                        React.createElement("td", null,
                                            React.createElement("b", null, "100,0 %"))))))),
                    React.createElement("section", { className: "simple-panel", "aria-label": "Tema II: Matrices y contribuci\u00F3n al riesgo" },
                        React.createElement("header", { className: "intec-panel-head" },
                            React.createElement("div", null,
                                React.createElement("span", { className: "intec-unit-tag" }, "Tema II \u00B7 Correlaci\u00F3n y Descomposici\u00F3n del Riesgo"),
                                React.createElement("h2", null, "4. Matrices de correlaci\u00F3n / covarianza y aporte al riesgo")),
                            React.createElement("div", { className: "simple-switch intec-pill-group", role: "group", "aria-label": "Tipo de matriz" },
                                React.createElement("button", { type: "button", "aria-pressed": matrixView === 'corr', onClick: () => setMatrixView('corr') }, "Correlaciones"),
                                React.createElement("button", { type: "button", "aria-pressed": matrixView === 'covAnn', onClick: () => setMatrixView('covAnn') }, "Covarianza anual"),
                                React.createElement("button", { type: "button", "aria-pressed": matrixView === 'covPeriod', onClick: () => setMatrixView('covPeriod') },
                                    "Covarianza (",
                                    freqDef.shortLabel,
                                    ")"))),
                        React.createElement("div", { className: "intec-two-col" },
                            React.createElement("div", { className: "intec-subblock" },
                                React.createElement("div", { className: "intec-table-wrap" },
                                    React.createElement("table", { className: "intec-matrix", "aria-label": "Matriz de correlaciones y covarianzas" },
                                        React.createElement("thead", null,
                                            React.createElement("tr", null,
                                                React.createElement("th", null),
                                                dataset.assets.map(a => React.createElement("th", { key: a.ticker }, a.ticker)))),
                                        React.createElement("tbody", null, dataset.assets.map((rowAsset, i) => (React.createElement("tr", { key: rowAsset.ticker },
                                            React.createElement("th", null, rowAsset.ticker),
                                            dataset.assets.map((colAsset, j) => {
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
                                                return (React.createElement("td", { key: colAsset.ticker, style: { background: bg }, className: isDiag ? 'diag' : '' }, label));
                                            }))))))),
                                corrExtremes && (React.createElement("p", { className: "intec-note" },
                                    "Correlaci\u00F3n promedio entre pares: ",
                                    React.createElement("b", null, fmtNum(dataset.avgCorr, 2)),
                                    ". Par m\u00E1s correlacionado: ",
                                    React.createElement("b", null,
                                        corrExtremes.hi.a,
                                        "/",
                                        corrExtremes.hi.b),
                                    " (",
                                    fmtNum(corrExtremes.hi.rho, 2),
                                    "). Mejor diversificador: ",
                                    React.createElement("b", null,
                                        corrExtremes.lo.a,
                                        "/",
                                        corrExtremes.lo.b),
                                    " (",
                                    fmtNum(corrExtremes.lo.rho, 2),
                                    ")."))),
                            React.createElement("div", { className: "intec-subblock" },
                                React.createElement("h3", null, "Peso en capital vs. Contribuci\u00F3n al riesgo (PCR)"),
                                React.createElement("p", { className: "intec-note" }, "Un activo con peso moderado pero alta volatilidad y correlaci\u00F3n positiva puede explicar la mayor parte del riesgo total."),
                                React.createElement("div", { className: "intec-rc-list" }, riskResult.riskContributions.map((rc, i) => {
                                    const wPct = Math.max(0, Math.min(100, rc.weight * 100));
                                    const rPct = Math.max(0, Math.min(100, rc.pcr * 100));
                                    return (React.createElement("div", { key: rc.ticker, className: "intec-rc-item" },
                                        React.createElement("div", { className: "intec-rc-head" },
                                            React.createElement("span", null,
                                                React.createElement("i", { className: "intec-dot", style: { background: COLORS[i % COLORS.length] } }),
                                                React.createElement("b", null, rc.ticker)),
                                            React.createElement("small", null,
                                                "Peso ",
                                                fmtPct(rc.weight, 1),
                                                " \u00B7 Riesgo ",
                                                React.createElement("b", null, fmtPct(rc.pcr, 1)),
                                                " (MCR ",
                                                fmtPct(rc.mcr, 1),
                                                ")")),
                                        React.createElement("div", { className: "intec-rc-bars" },
                                            React.createElement("div", { className: "intec-rc-track", title: `Peso en capital: ${fmtPct(rc.weight, 1)}` },
                                                React.createElement("span", { style: { width: `${wPct}%`, background: 'var(--text-3)' } })),
                                            React.createElement("div", { className: "intec-rc-track", title: `Contribución al riesgo: ${fmtPct(rc.pcr, 1)}` },
                                                React.createElement("span", { style: { width: `${rPct}%`, background: rc.pcr > rc.weight * 1.25 ? 'var(--red)' : COLORS[i % COLORS.length] } })))));
                                }))))),
                    React.createElement("section", { className: "simple-panel", "aria-label": "Tema II: Valor en Riesgo VaR y CVaR" },
                        React.createElement("header", { className: "intec-panel-head" },
                            React.createElement("div", null,
                                React.createElement("span", { className: "intec-unit-tag" }, "Tema II.9 \u00B7 Riesgo de Mercado"),
                                React.createElement("h2", null, "5. Valor en Riesgo (VaR) y Expected Shortfall (CVaR)")),
                            React.createElement("button", { type: "button", className: "intec-btn-ghost", "aria-expanded": showFormulas2, onClick: () => setShowFormulas2(v => !v) }, showFormulas2 ? 'Ocultar fórmulas' : 'ⓘ Ver fórmulas')),
                        showFormulas2 && (React.createElement("div", { className: "intec-formulas" },
                            React.createElement("div", null,
                                React.createElement("b", null, "VaR Param\u00E9trico (Normal):"),
                                " VaR_\u03B1 = \u2212(\u03BC\u00B7h \u2212 z_\u03B1 \u00B7 \u03C3\u00B7\u221Ah). Asume retornos normales; z_95% = 1,645 y z_99% = 2,326."),
                            React.createElement("div", null,
                                React.createElement("b", null, "VaR Hist\u00F3rico (No param\u00E9trico):"),
                                " cuantil emp\u00EDrico (1 \u2212 \u03B1) de los retornos observados del portafolio, sin asumir normalidad."),
                            React.createElement("div", null,
                                React.createElement("b", null, "VaR Monte Carlo:"),
                                " simula 10.000 escenarios multivariados correlacionados mediante descomposici\u00F3n de Cholesky (L\u00B7L\u1D40 = \u03A3)."),
                            React.createElement("div", null,
                                React.createElement("b", null, "CVaR (Expected Shortfall):"),
                                " p\u00E9rdida promedio condicional cuando la p\u00E9rdida excede el VaR. Captura el riesgo de colas pesadas."))),
                        React.createElement("div", { className: "intec-var-controls" },
                            React.createElement("div", { className: "intec-field" },
                                React.createElement("span", null, "Nivel de confianza (\u03B1)"),
                                React.createElement("div", { className: "simple-switch intec-pill-group", role: "group", "aria-label": "Nivel de confianza VaR" }, core.CONFIDENCE_LEVELS.map(c => (React.createElement("button", { key: c, type: "button", "aria-pressed": confidence === c, onClick: () => setConfidence(c) },
                                    Math.round(c * 100),
                                    " %"))))),
                            React.createElement("div", { className: "intec-field" },
                                React.createElement("span", null, "Horizonte de riesgo (h)"),
                                React.createElement("div", { className: "simple-switch intec-pill-group", role: "group", "aria-label": "Horizonte VaR" }, freqDef.horizons.map(h => (React.createElement("button", { key: h.id, type: "button", "aria-pressed": horizonPeriods === h.id, onClick: () => setHorizonPeriods(h.id) }, h.label))))),
                            React.createElement("label", { className: "intec-field intec-seed-field" },
                                React.createElement("span", null, "Semilla Monte Carlo"),
                                React.createElement("input", { type: "number", min: "1", max: "999999", value: mcSeed, "aria-label": "Semilla Monte Carlo", onChange: e => setMcSeed(Math.max(1, Math.round(Number(e.target.value) || 42))) }))),
                        React.createElement("div", { className: "intec-var-cards" },
                            React.createElement("article", { className: "intec-var-card" },
                                React.createElement("span", { className: "intec-var-tag amber" }, "M\u00E9todo 1 \u00B7 Param\u00E9trico (Normal)"),
                                React.createElement("strong", null,
                                    "\u2212",
                                    fmtMoney(riskResult.varAnalysis.parametric.varAmt)),
                                React.createElement("p", { className: "intec-var-pct" },
                                    "VaR ",
                                    Math.round(confidence * 100),
                                    " % (",
                                    activeHorizonLabel,
                                    "): ",
                                    React.createElement("b", null,
                                        "\u2212",
                                        fmtPct(riskResult.varAnalysis.parametric.varPct, 2))),
                                React.createElement("div", { className: "intec-var-es" },
                                    React.createElement("span", null, "CVaR / Expected Shortfall"),
                                    React.createElement("b", null,
                                        "\u2212",
                                        fmtMoney(riskResult.varAnalysis.parametric.cvarAmt),
                                        " (\u2212",
                                        fmtPct(riskResult.varAnalysis.parametric.cvarPct, 2),
                                        ")")),
                                React.createElement("small", null,
                                    "z = ",
                                    fmtNum(riskResult.varAnalysis.parametric.zScore, 3),
                                    " \u00B7 \u03C3_h = ",
                                    fmtPct(riskResult.varAnalysis.parametric.horizonVol, 2))),
                            React.createElement("article", { className: "intec-var-card" },
                                React.createElement("span", { className: "intec-var-tag red" }, "M\u00E9todo 2 \u00B7 Hist\u00F3rico (Emp\u00EDrico)"),
                                React.createElement("strong", null,
                                    "\u2212",
                                    fmtMoney(riskResult.varAnalysis.historical.varAmt)),
                                React.createElement("p", { className: "intec-var-pct" },
                                    "VaR ",
                                    Math.round(confidence * 100),
                                    " % (",
                                    activeHorizonLabel,
                                    "): ",
                                    React.createElement("b", null,
                                        "\u2212",
                                        fmtPct(riskResult.varAnalysis.historical.varPct, 2))),
                                React.createElement("div", { className: "intec-var-es" },
                                    React.createElement("span", null, "CVaR / Expected Shortfall"),
                                    React.createElement("b", null,
                                        "\u2212",
                                        fmtMoney(riskResult.varAnalysis.historical.cvarAmt),
                                        " (\u2212",
                                        fmtPct(riskResult.varAnalysis.historical.cvarPct, 2),
                                        ")")),
                                React.createElement("small", null,
                                    riskResult.varAnalysis.historical.sampleCount,
                                    " observaciones \u00B7 ",
                                    riskResult.varAnalysis.historical.tailCount,
                                    " en la cola",
                                    riskResult.varAnalysis.historical.scaledBySqrtH ? ' (escalado por √h)' : '')),
                            React.createElement("article", { className: "intec-var-card" },
                                React.createElement("span", { className: "intec-var-tag accent" }, "M\u00E9todo 3 \u00B7 Monte Carlo (Cholesky)"),
                                React.createElement("strong", null,
                                    "\u2212",
                                    fmtMoney(riskResult.varAnalysis.monteCarlo.varAmt)),
                                React.createElement("p", { className: "intec-var-pct" },
                                    "VaR ",
                                    Math.round(confidence * 100),
                                    " % (",
                                    activeHorizonLabel,
                                    "): ",
                                    React.createElement("b", null,
                                        "\u2212",
                                        fmtPct(riskResult.varAnalysis.monteCarlo.varPct, 2))),
                                React.createElement("div", { className: "intec-var-es" },
                                    React.createElement("span", null, "CVaR / Expected Shortfall"),
                                    React.createElement("b", null,
                                        "\u2212",
                                        fmtMoney(riskResult.varAnalysis.monteCarlo.cvarAmt),
                                        " (\u2212",
                                        fmtPct(riskResult.varAnalysis.monteCarlo.cvarPct, 2),
                                        ")")),
                                React.createElement("small", null,
                                    riskResult.varAnalysis.monteCarlo.sims.toLocaleString('es-ES'),
                                    " escenarios \u00B7 semilla ",
                                    riskResult.varAnalysis.monteCarlo.seed))),
                        React.createElement("div", { className: "intec-interpretation" },
                            React.createElement("b", null, "Lectura en clase:"),
                            " Con un ",
                            React.createElement("b", null,
                                Math.round(confidence * 100),
                                " %"),
                            " de confianza sobre un capital de ",
                            React.createElement("b", null, fmtMoney(capital)),
                            ", la p\u00E9rdida hist\u00F3rica m\u00E1xima esperada en ",
                            React.createElement("b", null, activeHorizonLabel),
                            " no superar\u00EDa ",
                            React.createElement("b", null, fmtMoney(riskResult.varAnalysis.historical.varAmt)),
                            " (",
                            fmtPct(riskResult.varAnalysis.historical.varPct, 2),
                            "). En el peor ",
                            React.createElement("b", null,
                                Math.round((1 - confidence) * 100),
                                " %"),
                            " de los casos, la p\u00E9rdida promedio observada (CVaR) fue de ",
                            React.createElement("b", null, fmtMoney(riskResult.varAnalysis.historical.cvarAmt)),
                            " (",
                            fmtPct(riskResult.varAnalysis.historical.cvarPct, 2),
                            ")."),
                        React.createElement(VarHistogramChart, { varAnalysis: riskResult.varAnalysis, horizonLabel: activeHorizonLabel }))))))));
    }
    window.StockScannerUI.IntecMode = IntecMode;
})();
