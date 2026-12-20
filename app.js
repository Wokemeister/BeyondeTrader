// Beyonde Trader Pro - Split Technical & Fundamental Analysis + One-Click Auto Fetch (v8)

const DEFAULT_SYMS = ['VOLV-B.ST', 'AAPL', 'NVDA', 'ERIC-B.ST'];

const state = {
  lang: 'en',
  chartMode: 'candles',
  showBB: true,
  showBtMarkers: true,
  activeSymbol: 'VOLV-B.ST',
  watchlist: JSON.parse(localStorage.getItem('bt_watchlist') || 'null') || Object.fromEntries(
    DEFAULT_SYMS.map(s => [s, Engine.generateDemoData(s)])
  ),
  fundamentals: JSON.parse(localStorage.getItem('bt_fundamentals') || 'null') || Object.fromEntries(
    DEFAULT_SYMS.map(s => [s, Engine.generateDefaultFundamentals(s)])
  ),
  journal: JSON.parse(localStorage.getItem('bt_journal') || '[]'),
  alertCfg: JSON.parse(localStorage.getItem('bt_alert') || 'null') || {
    enabled: false, type: 'rsi_lt', val: 35
  },
  dataBadge: { sym: 'VOLV-B.ST', label: 'Startdata', isLive: false },
  statusMsg: ''
};

function saveStorage() {
  try {
    localStorage.setItem('bt_watchlist', JSON.stringify(state.watchlist));
    localStorage.setItem('bt_fundamentals', JSON.stringify(state.fundamentals));
    localStorage.setItem('bt_journal', JSON.stringify(state.journal));
    localStorage.setItem('bt_alert', JSON.stringify(state.alertCfg));
    localStorage.setItem('bt_lang', state.lang);
  } catch (e) {}
}

function setStatus(msg) {
  state.statusMsg = msg;
  const el = document.getElementById('statusText');
  if (el) el.textContent = msg;
}

function updateDataBadge() {
  const badge = document.getElementById('dataSourceBadge');
  if (!badge) return;
  badge.textContent = `${state.dataBadge.sym} • ${state.dataBadge.label}`;
  badge.className = 'badge ' + (state.dataBadge.isLive ? 'badge-live' : 'badge-sim');
}

function refreshSymbolSelect() {
  const sel = document.getElementById('symbolSelect');
  const keys = Object.keys(state.watchlist);
  if (!keys.length) return;
  if (!state.watchlist[state.activeSymbol]) state.activeSymbol = keys[0];
  sel.innerHTML = keys
    .map(s => `<option value="${s}" ${s === state.activeSymbol ? 'selected' : ''}>${s}</option>`)
    .join('');
}

async function runAutoFetch(targetSym) {
  const rawInput = (targetSym || document.getElementById('tickerInput').value || state.activeSymbol).trim();
  if (!rawInput) return;
  const inputSym = Engine.resolveTickerQuery(rawInput);
  document.getElementById('tickerInput').value = inputSym;

  setStatus(state.lang === 'sv'
    ? `Söker och hämtar data för ${inputSym}...`
    : `Searching and fetching data for ${inputSym}...`);

  const res = await Engine.autoFetchStock(inputSym);
  const lastFetchedPrice = res.rows && res.rows.length ? res.rows[res.rows.length - 1].close : 100;
  state.watchlist[inputSym] = res.rows;
  state.fundamentals[inputSym] = Engine.enrichFundamentalsWithModels(inputSym, res.fund, lastFetchedPrice, res.rows);
  state.activeSymbol = inputSym;
  state.dataBadge = {
    sym: inputSym,
    label: res.fund.source || (res.isLive ? 'Live Kurser' : 'Simulerad'),
    isLive: !!res.isLive
  };
  saveStorage();
  refreshSymbolSelect();
  updateDataBadge();
  renderAll();

  if (res.isLive) {
    setStatus(state.lang === 'sv'
      ? `Klart! Live-kurser hämtade för ${inputSym} (${res.rows.length} dagar). Nyckeltal är estimerade tills du sparar rapportdata.`
      : `Done! Live prices loaded for ${inputSym} (${res.rows.length} days). Fundamentals are estimated until saved.`);
  } else {
    setStatus(state.lang === 'sv'
      ? `Fallback aktiverad för ${inputSym} (${res.rows.length} simulerade dagar). Live-källa svarade inte just nu.`
      : `Fallback active for ${inputSym} (${res.rows.length} simulated days). Live source did not respond.`);
  }
}

// --- TECHNICAL ANALYSIS RENDERERS ---
function renderTechnical() {
  const rows = state.watchlist[state.activeSymbol];
  if (!rows || !rows.length) return;
  const closes = rows.map(r => r.close);
  const last = closes[closes.length - 1];
  const prev = closes[closes.length - 2] ?? last;
  const chg = ((last - prev) / prev) * 100;
  const r = Engine.rsi(closes, 14);
  const lastRsi = r[r.length - 1];
  const sma200 = Engine.sma(closes, 200);
  const s200 = sma200[sma200.length - 1];
  const atrArr = Engine.atr(rows, 14);
  const lastAtr = atrArr[atrArr.length - 1];
  const bb = Engine.bollinger(closes, 20, 2);
  const lastUpper = bb.upper[bb.upper.length - 1];
  const lastLower = bb.lower[bb.lower.length - 1];

  document.getElementById('kpiPrice').textContent = last.toFixed(2);
  const kChg = document.getElementById('kpiChange');
  kChg.textContent = (chg >= 0 ? '+' : '') + chg.toFixed(2) + '%';
  kChg.className = 'kpi-value ' + (chg >= 0 ? 'pos' : 'neg');

  const kRsi = document.getElementById('kpiRsi');
  kRsi.textContent = lastRsi !== null ? lastRsi.toFixed(1) : '–';
  kRsi.className = 'kpi-value ' + (lastRsi < 35 ? 'pos' : lastRsi > 68 ? 'neg' : '');

  const kTrend = document.getElementById('kpiTrend');
  if (s200 !== null) {
    kTrend.textContent = last >= s200 ? 'BULL (>SMA200)' : 'BEAR (<SMA200)';
    kTrend.className = 'kpi-value ' + (last >= s200 ? 'pos' : 'neg');
  } else kTrend.textContent = '–';

  document.getElementById('kpiAtr').textContent = lastAtr !== null ? lastAtr.toFixed(2) : '–';
  document.getElementById('kpiBb').textContent = (lastLower !== null && lastUpper !== null)
    ? `${lastLower.toFixed(1)} – ${lastUpper.toFixed(1)}` : '–';

  const extras = Engine.calcTechnicalExtras(rows);
  if (document.getElementById('kpiVwap')) document.getElementById('kpiVwap').textContent = extras.vwap !== null ? extras.vwap.toFixed(2) : '–';
  if (document.getElementById('kpiRvol')) {
    const rvEl = document.getElementById('kpiRvol');
    rvEl.textContent = extras.rvol.toFixed(2) + 'x';
    rvEl.className = 'kpi-value ' + (extras.rvol >= 1.3 ? 'pos' : extras.rvol < 0.7 ? 'warn' : '');
  }
  if (document.getElementById('kpiObv')) document.getElementById('kpiObv').textContent = Number(extras.obvLast).toLocaleString('sv-SE');
  if (document.getElementById('kpiSupport')) document.getElementById('kpiSupport').textContent = extras.support !== null ? extras.support.toFixed(2) : '–';
  if (document.getElementById('kpiResist')) document.getElementById('kpiResist').textContent = extras.resistance !== null ? extras.resistance.toFixed(2) : '–';
  if (document.getElementById('kpi52w')) document.getElementById('kpi52w').textContent = (extras.low52w !== null && extras.high52w !== null) ? `${extras.low52w.toFixed(1)} – ${extras.high52w.toFixed(1)}` : '–';

  const stratA = document.getElementById('stratA')?.value || 'sma_cross';
  const btMarkers = state.showBtMarkers ? Engine.backtest(rows, stratA, 100000).trades : [];
  Charts.drawPriceChart(document.getElementById('priceCanvas'), rows, state.chartMode, state.showBB, btMarkers);

  renderWatchlistSub();
  renderBacktestSub();
}

function renderWatchlistSub() {
  const search = (document.getElementById('wlSearch')?.value || '').trim().toUpperCase();
  const sigFilter = document.getElementById('wlSigFilter')?.value || 'ALL';

  document.getElementById('alertEnabled').checked = !!state.alertCfg.enabled;
  document.getElementById('alertType').value = state.alertCfg.type || 'rsi_lt';
  document.getElementById('alertVal').value = state.alertCfg.val ?? 35;

  const keys = Object.keys(state.watchlist);
  const items = Engine.scanWatchlist(state.watchlist, state.fundamentals, state.alertCfg).filter(it => {
    const matchName = !search || it.symbol.toUpperCase().includes(search);
    const matchSig = sigFilter === 'ALL' || it.signal === sigFilter;
    return matchName && matchSig;
  });

  document.getElementById('watchlistBody').innerHTML = items.map(it => {
    const badge = it.signal === 'BUY' ? 'badge-buy' : it.signal === 'SELL' ? 'badge-sell' : 'badge-hold';
    const alertTag = it.alertHit ? ' <span class="badge badge-alert">LARM</span>' : '';
    const removeBtn = keys.length > 1
      ? `<button class="btn btn-sm btn-danger" onclick="removeSymbol('${it.symbol}')">✕</button>`
      : '';
    return `<tr>
      <td><strong>${it.symbol}</strong>${alertTag}</td>
      <td>${it.price.toFixed(2)}</td>
      <td class="${it.chgPct >= 0 ? 'pos' : 'neg'}">${it.chgPct >= 0 ? '+' : ''}${it.chgPct.toFixed(2)}%</td>
      <td>${it.rsi !== null ? it.rsi.toFixed(1) : '–'}</td>
      <td class="${it.aboveSma200 ? 'pos' : 'neg'}">${it.aboveSma200 === null ? '–' : (it.aboveSma200 ? 'Över' : 'Under')}</td>
      <td><span class="badge ${badge}">${it.signal}</span></td>
      <td style="display:flex;gap:6px;justify-content:flex-end;">
        <button class="btn btn-sm" onclick="selectSymbol('${it.symbol}')">Analysera</button>
        ${removeBtn}
      </td>
    </tr>`;
  }).join('');

  const { syms, matrix } = Engine.correlationMatrix(state.watchlist);
  const tbl = document.getElementById('corrTable');
  let html = '<thead><tr><th></th>' + syms.map(s => `<th>${s}</th>`).join('') + '</tr></thead><tbody>';
  syms.forEach(a => {
    html += `<tr><th>${a}</th>` + syms.map(b => {
      const v = matrix[a][b];
      const bg = v >= 0
        ? `rgba(0, 229, 160, ${Math.min(0.65, Math.abs(v) * 0.65)})`
        : `rgba(255, 77, 109, ${Math.min(0.65, Math.abs(v) * 0.65)})`;
      return `<td class="corr-cell" style="background:${bg}">${v.toFixed(2)}</td>`;
    }).join('') + '</tr>';
  });
  html += '</tbody>';
  tbl.innerHTML = html;
}

window.removeSymbol = (sym) => {
  if (!state.watchlist[sym] || Object.keys(state.watchlist).length <= 1) return;
  delete state.watchlist[sym];
  delete state.fundamentals[sym];
  if (state.activeSymbol === sym) {
    state.activeSymbol = Object.keys(state.watchlist)[0];
  }
  saveStorage();
  refreshSymbolSelect();
  renderAll();
  setStatus(`Tog bort ${sym} från bevakningslistan.`);
};

function renderBacktestSub() {
  const rows = state.watchlist[state.activeSymbol];
  if (!rows || !rows.length) return;
  const stratA = document.getElementById('stratA').value;
  const stratB = document.getElementById('stratB').value;
  const capital = parseFloat(document.getElementById('btCapital').value) || 100000;
  const splitRatio = parseFloat(document.getElementById('btSplit').value) || 1.0;
  const btOpts = {
    feePct: parseFloat(document.getElementById('btFee')?.value) || 0,
    slipPct: parseFloat(document.getElementById('btSlip')?.value) || 0,
    stopLossPct: parseFloat(document.getElementById('btSl')?.value) || 0,
    takeProfitPct: parseFloat(document.getElementById('btTp')?.value) || 0
  };

  const customRule = {
    entryMode: document.getElementById('cEntryMode').value || 'rsi',
    rsiBuy: parseFloat(document.getElementById('cRsiBuy').value) || 35,
    rsiSell: parseFloat(document.getElementById('cRsiSell').value) || 68,
    smaPeriod: parseInt(document.getElementById('cSma').value, 10) || 200,
    useSma: document.getElementById('cUseSma').checked
  };

  const resA = Engine.backtest(rows, stratA, capital, customRule, splitRatio, btOpts);
  const resB = Engine.backtest(rows, stratB, capital, customRule, splitRatio, btOpts);

  document.getElementById('btRetA').textContent = (resA.totalReturn >= 0 ? '+' : '') + resA.totalReturn.toFixed(2) + '%';
  document.getElementById('btRetA').className = 'kpi-value ' + (resA.totalReturn >= 0 ? 'pos' : 'neg');
  document.getElementById('btDdA').textContent = resA.maxDD.toFixed(2) + '%';
  document.getElementById('btWinA').textContent = resA.winRate.toFixed(1) + '%';
  document.getElementById('btRetB').textContent = (resB.totalReturn >= 0 ? '+' : '') + resB.totalReturn.toFixed(2) + '%';
  document.getElementById('btRetB').className = 'kpi-value ' + (resB.totalReturn >= 0 ? 'pos' : 'neg');

  document.getElementById('mSharpe').textContent = resA.sharpe.toFixed(2);
  document.getElementById('mSortino').textContent = resA.sortino.toFixed(2);
  document.getElementById('mCalmar').textContent = resA.calmar.toFixed(2);
  document.getElementById('mStreak').textContent = `${resA.maxWinStreak}W / ${resA.maxLossStreak}L`;
  document.getElementById('mAvgR').textContent = (resA.avgR >= 0 ? '+' : '') + resA.avgR.toFixed(2) + 'R';
  document.getElementById('mTrades').textContent = String(resA.tradeCount);

  Charts.drawLineSeries(document.getElementById('equityCanvas'), [
    { label: `A: ${stratA}`, data: resA.equity, color: '#00e5a0', width: 2.2 },
    { label: `B: ${stratB}`, data: resB.equity, color: '#38bdf8', width: 2 }
  ]);
  Charts.drawLineSeries(document.getElementById('ddCanvas'), [
    { label: 'Drawdown A (%)', data: resA.drawdown, color: '#ff4d6d', width: 1.8 }
  ]);

  const hm = Engine.monthlyHeatmap(resA.equity);
  const years = Object.keys(hm).sort();
  const months = ['Jan','Feb','Mar','Apr','Maj','Jun','Jul','Aug','Sep','Okt','Nov','Dec'];
  let hHtml = '<thead><tr><th>År</th>' + months.map(m => `<th>${m}</th>`).join('') + '</tr></thead><tbody>';
  years.forEach(y => {
    hHtml += `<tr><th>${y}</th>`;
    for (let m = 1; m <= 12; m++) {
      const v = hm[y][m];
      if (v === undefined) {
        hHtml += '<td>–</td>';
      } else {
        const bg = v >= 0
          ? `rgba(0, 229, 160, ${Math.min(0.7, Math.abs(v) / 14 + 0.12)})`
          : `rgba(255, 77, 109, ${Math.min(0.7, Math.abs(v) / 14 + 0.12)})`;
        hHtml += `<td class="hm-cell" style="background:${bg}">${v >= 0 ? '+' : ''}${v.toFixed(1)}%</td>`;
      }
    }
    hHtml += '</tr>';
  });
  hHtml += '</tbody>';
  document.getElementById('heatmapTable').innerHTML = hHtml;
}

// --- FUNDAMENTAL ANALYSIS RENDERERS ---
const FSCORE_ITEMS = [
  ['roaPos', '1. Positivt ROA (>0)'],
  ['ocfPos', '2. Positivt kassaflöde'],
  ['roaImprove', '3. Högre ROA/ROIC'],
  ['accrual', '4. Kassaflöde > Vinst'],
  ['ltDebtDec', '5. Lägre skuldsättning'],
  ['currRatioInc', '6. Stark likviditet'],
  ['noNewShares', '7. Ingen utspädning'],
  ['gmImprove', '8. Högre bruttomarginal'],
  ['atImprove', '9. Högre omsättning/tillväxt']
];

function renderGrahamAndFScore(f, lastPrice) {
  const gEpsEl = document.getElementById('grahamEps');
  const gBvpsEl = document.getElementById('grahamBvps');
  const gValEl = document.getElementById('grahamValue');
  const gStatEl = document.getElementById('grahamStatus');
  if (!gEpsEl || !gBvpsEl || !gValEl) return;

  if (document.activeElement !== gEpsEl && document.activeElement !== gBvpsEl) {
    const derivedEps = f.eps ?? (f.pe > 0 ? +(lastPrice / f.pe).toFixed(2) : 10);
    const derivedBvps = f.bvps ?? (f.pb > 0 ? +(lastPrice / f.pb).toFixed(2) : 50);
    gEpsEl.value = derivedEps;
    gBvpsEl.value = derivedBvps;
  }

  const epsVal = parseFloat(gEpsEl.value);
  const bvpsVal = parseFloat(gBvpsEl.value);
  const gRes = Engine.calcGrahamNumber(epsVal, bvpsVal);

  if (gRes.valid) {
    gValEl.textContent = gRes.graham.toFixed(2);
    const diff = lastPrice > 0 ? ((gRes.graham - lastPrice) / lastPrice) * 100 : 0;
    gValEl.className = 'kpi-value ' + (diff >= 0 ? 'pos' : 'warn');
    if (gStatEl) {
      gStatEl.textContent = `Kurs: ${lastPrice.toFixed(2)} • Graham Number: ${gRes.graham.toFixed(2)} (${diff >= 0 ? '+' : ''}${diff.toFixed(1)}% mot kurs)`;
    }
  } else {
    gValEl.textContent = '–';
    gValEl.className = 'kpi-value';
    if (gStatEl) gStatEl.textContent = 'Ange positiva värden för EPS och BVPS för att beräkna Graham Number.';
  }

  const crit = f.fscoreCriteria || Engine.buildDefaultFScoreCriteria(f);
  f.fscoreCriteria = crit;
  const fsRes = Engine.calcPiotroskiFScore(crit);
  const badgeEl = document.getElementById('fscoreBadge');
  if (badgeEl) {
    badgeEl.textContent = `${fsRes.score} / ${fsRes.max}`;
    badgeEl.className = 'kpi-value ' + (fsRes.score >= 7 ? 'pos' : fsRes.score >= 4 ? 'warn' : 'neg');
  }

  const box = document.getElementById('fscoreChecks');
  if (box) {
    box.innerHTML = FSCORE_ITEMS.map(([key, label]) => {
      const checked = fsRes.details[key] ? 'checked' : '';
      return `<label class="checklist-item" style="margin-bottom:0;cursor:pointer;gap:6px;justify-content:flex-start;">
        <input type="checkbox" class="fscore-cb" data-fkey="${key}" ${checked} />
        <span style="font-size:0.78rem;">${label}</span>
      </label>`;
    }).join('');

    box.querySelectorAll('.fscore-cb').forEach(cb => {
      cb.addEventListener('change', () => {
        const k = cb.dataset.fkey;
        const curF = state.fundamentals[state.activeSymbol];
        if (!curF) return;
        curF.fscoreCriteria = {
          ...(curF.fscoreCriteria || Engine.buildDefaultFScoreCriteria(curF)),
          [k]: cb.checked
        };
        saveStorage();
        const updated = Engine.enrichFundamentalsWithModels(state.activeSymbol, curF, lastPrice, state.watchlist[state.activeSymbol] || []);
        state.fundamentals[state.activeSymbol] = updated;
        renderGrahamAndFScore(updated, lastPrice);
        renderPhilosophies(updated);
      });
    });
  }
}

function renderPhilosophies(enrichedFund) {
  const grid = document.getElementById('philosophiesGrid');
  if (!grid || !enrichedFund || !enrichedFund.philosophies) return;
  const list = Object.values(enrichedFund.philosophies);
  grid.innerHTML = list.map(item => {
    const cls = item.score >= 70 ? 'pos' : item.score >= 45 ? 'warn' : 'neg';
    return `<div class="kpi">
      <div class="kpi-label">${item.title}</div>
      <div class="kpi-value ${cls}" style="font-size:1.15rem;margin:4px 0;">${item.score} / 100</div>
      <div style="font-size:0.82rem;color:var(--muted);">${item.summary}</div>
    </div>`;
  }).join('');
}

function renderFundamental() {
  const rows = state.watchlist[state.activeSymbol] || [];
  const lastPrice = rows.length ? rows[rows.length - 1].close : 150;
  const rawF = state.fundamentals[state.activeSymbol] || Engine.generateDefaultFundamentals(state.activeSymbol, lastPrice);
  const f = Engine.enrichFundamentalsWithModels(state.activeSymbol, rawF, lastPrice, rows);
  state.fundamentals[state.activeSymbol] = f;

  const glennRes = Engine.calcGlennSandstromScore(f);
  if (document.getElementById('glennScoreBadge')) {
    const gEl = document.getElementById('glennScoreBadge');
    gEl.textContent = `${glennRes.score} / 100`;
    gEl.className = 'kpi-value ' + (glennRes.score >= 70 ? 'pos' : glennRes.score >= 45 ? 'warn' : 'neg');
  }
  if (document.getElementById('glennScoreMeta')) {
    const estTag = f.isEstimatedFund ? ' • Nyckeltal är estimerade (redigera nedan för exakta rapportvärden)' : ` • Källa: ${f.source || 'Egen data'}`;
    document.getElementById('glennScoreMeta').textContent =
      `Medelvärde över ${glennRes.count} delanalyser för ${state.activeSymbol}${estTag}.`;
  }
  const gCls = glennRes.score >= 70 ? 'pos' : glennRes.score >= 45 ? 'warn' : 'neg';
  if (document.getElementById('glennPhilAvgBadge')) {
    const bEl = document.getElementById('glennPhilAvgBadge');
    bEl.textContent = `Glenn Sandström Score: ${glennRes.score} / 100`;
    bEl.className = 'kpi-value ' + gCls;
  }
  if (document.getElementById('glennPhilAvgValue')) {
    const vEl = document.getElementById('glennPhilAvgValue');
    vEl.textContent = `${glennRes.score} / 100`;
    vEl.className = 'kpi-value ' + gCls;
  }
  if (document.getElementById('glennPhilAvgSub')) {
    document.getElementById('glennPhilAvgSub').textContent =
      `Medelvärde av ${glennRes.count} delanalyser (Graham, Piotroski, Buffett, Greenblatt, Lynch, Utdelning, FCF, Trend & Fundamentalpoäng) för ${state.activeSymbol}.`;
  }
  renderGrahamAndFScore(f, lastPrice);
  renderPhilosophies(f);

  document.getElementById('fundCompanyHeader').textContent =
    `${f.name || state.activeSymbol} (${state.activeSymbol}) – ${f.sector || 'Bolagsanalys'}`;

  document.getElementById('fPe').textContent = f.pe.toFixed(1) + 'x';
  document.getElementById('fPb').textContent = f.pb.toFixed(1) + 'x';
  document.getElementById('fRoe').textContent = f.roe.toFixed(1) + '%';
  document.getElementById('fRoic').textContent = f.roic.toFixed(1) + '%';
  document.getElementById('fDe').textContent = f.debtEquity.toFixed(2);
  document.getElementById('fDiv').textContent = f.divYield.toFixed(1) + '%';
  if (document.getElementById('fEvEbitda')) document.getElementById('fEvEbitda').textContent = (f.evEbitda ?? 12).toFixed(1) + 'x';
  if (document.getElementById('fPayout')) document.getElementById('fPayout').textContent = (f.payoutRatio ?? 35).toFixed(1) + '%';
  if (document.getElementById('fFcfConv')) document.getElementById('fFcfConv').textContent = (f.fcfConversion ?? 95) + '%';
  if (document.getElementById('fFcfYield')) document.getElementById('fFcfYield').textContent = (f.fcfYield ?? 4.5).toFixed(1) + '%';
  if (document.getElementById('philAvgBadge') && f.philosophies) {
    const vals = Object.values(f.philosophies);
    const avg = vals.length ? Math.round(vals.reduce((a, b) => a + b.score, 0) / vals.length) : 0;
    document.getElementById('philAvgBadge').textContent = `Snitt filosofi: ${avg} / 100`;
  }

  const score = Engine.calcFundamentalScore(f);
  const sEl = document.getElementById('fScore');
  sEl.textContent = `${score} / 100`;
  sEl.className = 'kpi-value ' + (score >= 70 ? 'pos' : score >= 45 ? 'warn' : 'neg');

  const activeInput = document.activeElement;
  const isEditingFundInput = activeInput && activeInput.closest('#fundEditForm');
  if (!isEditingFundInput) {
    document.getElementById('inPe').value = f.pe;
    document.getElementById('inPb').value = f.pb;
    document.getElementById('inRoe').value = f.roe;
    document.getElementById('inRoic').value = f.roic;
    document.getElementById('inDe').value = f.debtEquity;
    document.getElementById('inDiv').value = f.divYield;
    document.getElementById('inEpsGrowth').value = f.epsGrowth;
    if (document.getElementById('inNetMargin')) document.getElementById('inNetMargin').value = f.netMargin ?? 10;
    if (document.getElementById('inFcfYield')) document.getElementById('inFcfYield').value = f.fcfYield ?? 4.5;
  }

  const dcfEpsEl = document.getElementById('dcfEps');
  if (document.activeElement !== dcfEpsEl) {
    const estEps = f.eps ?? (f.pe > 0 ? +(lastPrice / f.pe).toFixed(2) : +(lastPrice * 0.06).toFixed(2));
    dcfEpsEl.value = estEps;
  }
  const epsForDcf = parseFloat(dcfEpsEl.value) || 0;
  const dcfGrowth = parseFloat(document.getElementById('dcfGrowth').value) || 0;
  const dcfDisc = parseFloat(document.getElementById('dcfDisc').value) || 9.5;
  const dcfTerm = parseFloat(document.getElementById('dcfTerm').value) || 2.5;

  const intrinsic = Engine.calcIntrinsicDCF(epsForDcf, dcfGrowth, dcfDisc, dcfTerm, 5);
  const diffPct = lastPrice > 0 ? ((intrinsic - lastPrice) / lastPrice) * 100 : 0;

  document.getElementById('dcfIntrinsic').textContent = intrinsic.toFixed(2);
  const mEl = document.getElementById('dcfMargin');
  mEl.textContent = (diffPct >= 0 ? '+' : '') + diffPct.toFixed(1) + '%';
  mEl.className = 'kpi-value ' + (diffPct >= 0 ? 'pos' : 'neg');

  const bearVal = Engine.calcIntrinsicDCF(epsForDcf, Math.max(-5, dcfGrowth - 4), dcfDisc + 1.5, Math.max(0.5, dcfTerm - 0.5), 5);
  const bullVal = Engine.calcIntrinsicDCF(epsForDcf, dcfGrowth + 4, Math.max(5.5, dcfDisc - 1.0), dcfTerm + 0.5, 5);
  if (document.getElementById('dcfScenarios')) {
    document.getElementById('dcfScenarios').innerHTML = `
      <tr><td>Björnfall (-4% tillväxt, +1.5% krav)</td><td><strong>${bearVal.toFixed(2)}</strong></td><td class="${bearVal >= lastPrice ? 'pos' : 'neg'}">${(((bearVal - lastPrice) / Math.max(lastPrice, 1)) * 100).toFixed(1)}%</td></tr>
      <tr><td>Basfall (vald modell)</td><td><strong>${intrinsic.toFixed(2)}</strong></td><td class="${intrinsic >= lastPrice ? 'pos' : 'neg'}">${(((intrinsic - lastPrice) / Math.max(lastPrice, 1)) * 100).toFixed(1)}%</td></tr>
      <tr><td>Tjurfall (+4% tillväxt, -1.0% krav)</td><td><strong>${bullVal.toFixed(2)}</strong></td><td class="${bullVal >= lastPrice ? 'pos' : 'neg'}">${(((bullVal - lastPrice) / Math.max(lastPrice, 1)) * 100).toFixed(1)}%</td></tr>
    `;
  }

  Charts.drawBarCompare(document.getElementById('dcfCanvas'), [
    { label: 'Aktuell Kurs', value: lastPrice, color: '#38bdf8' },
    { label: 'DCF Motiverat', value: intrinsic, color: diffPct >= 0 ? '#00e5a0' : '#f59e0b' }
  ]);

  const checks = [
    { label: 'Lönsamhet (ROE ≥ 15%)', ok: f.roe >= 15, val: f.roe.toFixed(1) + '%' },
    { label: 'Kapitalavkastning (ROIC ≥ 12%)', ok: f.roic >= 12, val: f.roic.toFixed(1) + '%' },
    { label: 'Balansräkning (Skuld/Eget kapital ≤ 1.0)', ok: f.debtEquity <= 1.0, val: f.debtEquity.toFixed(2) },
    { label: 'Värdering (P/E < 25)', ok: f.pe > 0 && f.pe < 25, val: f.pe.toFixed(1) + 'x' },
    { label: 'Vinsttillväxt (EPS ≥ 6%)', ok: f.epsGrowth >= 6, val: f.epsGrowth.toFixed(1) + '%' }
  ];
  document.getElementById('fundChecklist').innerHTML = checks.map(c => `
    <div class="checklist-item">
      <span>${c.label}</span>
      <span class="${c.ok ? 'pos' : 'neg'}" style="font-weight:700;">${c.ok ? '✓' : '✕'} ${c.val}</span>
    </div>
  `).join('');

  const rowsAll = Object.keys(state.watchlist).map(sym => {
    const rArr = state.watchlist[sym];
    const p = rArr && rArr.length ? rArr[rArr.length - 1].close : 100;
    const rawItem = state.fundamentals[sym] || Engine.generateDefaultFundamentals(sym, p);
    const enriched = Engine.enrichFundamentalsWithModels(sym, rawItem, p, rArr || []);
    const glenn = Engine.calcGlennSandstromScore(enriched);
    return { sym, p, ...enriched, sc: Engine.calcFundamentalScore(enriched), glennScore: glenn.score };
  });

  document.getElementById('fundScreenerBody').innerHTML = rowsAll.map(item => `
    <tr>
      <td><strong>${item.sym}</strong></td>
      <td>${item.p.toFixed(2)}</td>
      <td>${item.pe.toFixed(1)}x</td>
      <td>${item.pb.toFixed(1)}x</td>
      <td class="${item.roe >= 15 ? 'pos' : ''}">${item.roe.toFixed(1)}%</td>
      <td class="${item.debtEquity <= 1.0 ? 'pos' : 'neg'}">${item.debtEquity.toFixed(2)}</td>
      <td>${item.divYield.toFixed(1)}%</td>
      <td><span class="badge ${item.sc >= 70 ? 'badge-buy' : item.sc >= 45 ? 'badge-hold' : 'badge-sell'}">${item.sc}/100</span></td>
      <td><span class="badge ${item.glennScore >= 70 ? 'badge-buy' : item.glennScore >= 45 ? 'badge-hold' : 'badge-sell'}">${item.glennScore}/100</span></td>
      <td style="display:flex;gap:6px;justify-content:flex-end;">
        <button class="btn btn-sm" onclick="selectSymbolFund('${item.sym}')">Välj</button>
        ${rowsAll.length > 1 ? `<button class="btn btn-sm btn-danger" onclick="removeSymbol('${item.sym}')" title="Ta bort ${item.sym}">✕</button>` : ''}
      </td>
    </tr>
  `).join('');
}

window.selectSymbol = (sym) => {
  state.activeSymbol = sym;
  refreshSymbolSelect();
  renderAll();
  switchMainTab('technical');
};

window.selectSymbolFund = (sym) => {
  state.activeSymbol = sym;
  refreshSymbolSelect();
  renderAll();
};

// --- JOURNAL, RISK & BACKUP ---
function renderJournal() {
  const tbody = document.getElementById('journalBody');
  let closedCount = 0, wins = 0, totalPnl = 0;
  let eq = 100000;
  const eqCurve = [{ date: 'Start', value: eq }];

  tbody.innerHTML = state.journal.map((j, idx) => {
    const isOpen = j.status === 'OPEN' || j.exit == null || !isFinite(Number(j.exit));
    const curRows = state.watchlist[j.symbol];
    const markPrice = curRows && curRows.length ? curRows[curRows.length - 1].close : j.entry;
    const effectiveExit = isOpen ? markPrice : Number(j.exit);
    const pnl = (effectiveExit - j.entry) * j.qty;

    if (!isOpen) {
      closedCount++;
      totalPnl += pnl;
      if (pnl > 0) wins++;
      eq += pnl;
      eqCurve.push({ date: j.date, value: eq });
    }

    const statusBadge = isOpen
      ? `<span class="badge badge-hold">ÖPPEN (Mark ${effectiveExit.toFixed(2)})</span>`
      : `<span class="badge badge-buy">STÄNGD</span>`;

    const closeBtn = isOpen
      ? `<button class="btn btn-sm" onclick="closeTrade(${idx}, ${effectiveExit})">Stäng</button>`
      : '';

    return `<tr>
      <td>${j.date}</td>
      <td><strong>${j.symbol}</strong> ${statusBadge}</td>
      <td>${j.qty}</td>
      <td>${Number(j.entry).toFixed(2)}</td>
      <td>${isOpen ? '–' : Number(j.exit).toFixed(2)}</td>
      <td class="${pnl >= 0 ? 'pos' : 'neg'}">${pnl >= 0 ? '+' : ''}${pnl.toFixed(0)} kr${isOpen ? ' (o-real)' : ''}</td>
      <td>${j.note || ''}</td>
      <td style="display:flex;gap:6px;justify-content:flex-end;">
        ${closeBtn}
        <button class="btn btn-sm btn-danger" onclick="delTrade(${idx})">✕</button>
      </td>
    </tr>`;
  }).join('');

  document.getElementById('jCount').textContent = state.journal.length;
  document.getElementById('jWinRate').textContent = closedCount > 0
    ? ((wins / closedCount) * 100).toFixed(1) + '%' : '0%';
  const pEl = document.getElementById('jPnl');
  pEl.textContent = (totalPnl >= 0 ? '+' : '') + totalPnl.toFixed(0) + ' kr';
  pEl.className = 'kpi-value ' + (totalPnl >= 0 ? 'pos' : 'neg');

  Charts.drawLineSeries(document.getElementById('journalCanvas'), [
    { label: 'Realiserad Equity', data: eqCurve, color: '#00e5a0', width: 2.2 }
  ]);
}

window.closeTrade = (idx, exitPrice) => {
  const tr = state.journal[idx];
  if (!tr) return;
  const inputVal = prompt(`Ange stängningskurs för ${tr.symbol}:`, Number(exitPrice).toFixed(2));
  if (inputVal === null) return;
  const parsed = parseFloat(inputVal);
  if (!isFinite(parsed) || parsed <= 0) return;
  state.journal[idx] = { ...tr, exit: parsed, status: 'CLOSED' };
  saveStorage();
  renderJournal();
};

window.delTrade = (idx) => {
  state.journal.splice(idx, 1);
  saveStorage();
  renderJournal();
};

function calcPositionSize() {
  const cap = parseFloat(document.getElementById('rsCap').value) || 0;
  const riskPct = parseFloat(document.getElementById('rsRisk').value) || 1;
  const entry = parseFloat(document.getElementById('rsEntry').value) || 0;
  const stop = parseFloat(document.getElementById('rsStop').value) || 0;
  const diff = Math.abs(entry - stop);
  const riskKr = cap * (riskPct / 100);
  const qty = diff > 0 ? Math.floor(riskKr / diff) : 0;
  document.getElementById('rsOut').textContent =
    `${qty} st (Risk: ${riskKr.toFixed(0)} kr · Värde: ${(qty * entry).toFixed(0)} kr)`;
}

function downloadFile(filename, content, mime) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type: mime }));
  a.download = filename;
  a.click();
}

function switchMainTab(tabName) {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tabName));
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.id === 'tab-' + tabName));
  renderAll();
}

let compareSym = 'AAPL';

async function triggerCompareFetch() {
  const raw = (document.getElementById('cmpSymbolInput')?.value || 'AAPL').trim();
  if (!raw) return;
  const sym = Engine.resolveTickerQuery(raw);
  compareSym = sym;
  document.getElementById('cmpSymbolInput').value = sym;
  if (!state.watchlist[sym]) {
    setStatus(`Hämtar jämförelsedata för ${sym}...`);
    const res = await Engine.autoFetchStock(sym);
    state.watchlist[sym] = res.rows;
    state.fundamentals[sym] = Engine.enrichFundamentalsWithModels(sym, res.fund, res.rows.at(-1)?.close || 100, res.rows);
    saveStorage();
    refreshSymbolSelect();
    setStatus(`Jämför ${state.activeSymbol} mot ${sym}.`);
  }
  renderCompareAndDividend();
}

function renderCompareAndDividend() {
  const symA = state.activeSymbol;
  const rowsA = state.watchlist[symA] || [];
  const symB = compareSym === symA ? (Object.keys(state.watchlist).find(k => k !== symA) || 'AAPL') : compareSym;
  const rowsB = state.watchlist[symB] || Engine.generateDemoData(symB);
  const fA = state.fundamentals[symA] || Engine.generateDefaultFundamentals(symA, rowsA.at(-1)?.close || 100);
  const fB = state.fundamentals[symB] || Engine.generateDefaultFundamentals(symB, rowsB.at(-1)?.close || 100);

  const sliceA = rowsA.slice(-252);
  const sliceB = rowsB.slice(-252);
  const baseA = sliceA[0]?.close || 1;
  const baseB = sliceB[0]?.close || 1;
  const normA = sliceA.map(r => ({ date: r.date, value: +((r.close / baseA) * 100).toFixed(2) }));
  const normB = sliceB.map(r => ({ date: r.date, value: +((r.close / baseB) * 100).toFixed(2) }));

  const perfA = normA.length ? normA.at(-1).value - 100 : 0;
  const perfB = normB.length ? normB.at(-1).value - 100 : 0;

  const pAEl = document.getElementById('cmpPerfA');
  const pBEl = document.getElementById('cmpPerfB');
  if (pAEl) {
    pAEl.textContent = (perfA >= 0 ? '+' : '') + perfA.toFixed(1) + '%';
    pAEl.className = 'kpi-value ' + (perfA >= 0 ? 'pos' : 'neg');
  }
  if (pBEl) {
    pBEl.textContent = (perfB >= 0 ? '+' : '') + perfB.toFixed(1) + '%';
    pBEl.className = 'kpi-value ' + (perfB >= 0 ? 'pos' : 'neg');
  }

  document.getElementById('cmpHeadA').textContent = symA;
  document.getElementById('cmpHeadB').textContent = symB;
  document.getElementById('cmpTableBody').innerHTML = `
    <tr><td>Kurs</td><td>${(rowsA.at(-1)?.close || 0).toFixed(2)}</td><td>${(rowsB.at(-1)?.close || 0).toFixed(2)}</td></tr>
    <tr><td>P/E-tal</td><td>${fA.pe.toFixed(1)}x</td><td>${fB.pe.toFixed(1)}x</td></tr>
    <tr><td>ROE</td><td>${fA.roe.toFixed(1)}%</td><td>${fB.roe.toFixed(1)}%</td></tr>
    <tr><td>ROIC</td><td>${fA.roic.toFixed(1)}%</td><td>${fB.roic.toFixed(1)}%</td></tr>
    <tr><td>Direktavkastning</td><td>${fA.divYield.toFixed(1)}%</td><td>${fB.divYield.toFixed(1)}%</td></tr>
    <tr><td>Fundamentalpoäng</td><td>${Engine.calcFundamentalScore(fA)}/100</td><td>${Engine.calcFundamentalScore(fB)}/100</td></tr>
  `;

  Charts.drawLineSeries(document.getElementById('compareCanvas'), [
    { label: `${symA} (Index 100)`, data: normA, color: '#00e5a0', width: 2.2 },
    { label: `${symB} (Index 100)`, data: normB, color: '#38bdf8', width: 2 }
  ]);

  const cap = parseFloat(document.getElementById('divCapital')?.value) || 100000;
  const yld = parseFloat(document.getElementById('divYieldIn')?.value) || fA.divYield || 4.0;
  const grw = parseFloat(document.getElementById('divGrowthIn')?.value) || 6.0;
  const drip = !!document.getElementById('divDrip')?.checked;

  const proj = Engine.calcDividendProjection(cap, yld, grw, drip, 10);
  if (proj.length) {
    document.getElementById('divYear1').textContent = proj[0].value.toFixed(0) + ' kr';
    document.getElementById('divYear10').textContent = proj.at(-1).value.toFixed(0) + ' kr';
    Charts.drawLineSeries(document.getElementById('divCanvas'), [
      { label: 'Årlig Utdelning (kr)', data: proj, color: '#00e5a0', width: 2.2 }
    ]);
  }
}

const UI_STRINGS = {
  en: {
    autoFetchBtn: '⚡ Search & Fetch All Data',
    csvIn: 'CSV In',
    csvOut: 'CSV Out',
    langToggle: '🌐 SV',
    tabTech: '📈 Technical Analysis',
    tabFund: '📊 Fundamental Analysis',
    tabTools: '🧰 Journal, Risk & Backup',
    subChart: 'Chart & Indicators',
    subWatch: 'Watchlist, Alerts & Correlation',
    subBt: 'Backtest A/B, OOS & Heatmap',
    subCmp: '1-on-1 & Dividends',
    kpiPrice: 'Last Price',
    kpiChange: 'Daily Change',
    kpiTrend: 'Trend vs SMA200',
    chartTitle: 'Technical Price Chart (SMA20, Bollinger Bands & Buy/Sell Markers)',
    btnLine: 'Line',
    btnCandles: 'Candlesticks + Volume',
    tickerPh: 'Search stock / ticker (e.g. AAPL, VOLV-B.ST)',
    statusReady: 'Enter a stock or ticker and click "⚡ Search & Fetch All Data" – no keys or login required.',
    footer: 'Beyonde Trader Pro • Technical & Fundamental Analysis • No API Keys or Login • For analysis & education only, not financial advice.'
  },
  sv: {
    autoFetchBtn: '⚡ Sök & Hämta All Data',
    csvIn: 'CSV In',
    csvOut: 'CSV Ut',
    langToggle: '🌐 EN',
    tabTech: '📈 Teknisk Analys',
    tabFund: '📊 Fundamental Analys',
    tabTools: '🧰 Journal, Risk & Backup',
    subChart: 'Graf & Indikatorer',
    subWatch: 'Watchlist, Larm & Korrelation',
    subBt: 'Backtest A/B, OOS & Heatmap',
    subCmp: '1-mot-1 & Utdelning',
    kpiPrice: 'Senaste Pris',
    kpiChange: 'Daglig Förändring',
    kpiTrend: 'Trend vs SMA200',
    chartTitle: 'Teknisk Prisgraf (SMA20, Bollinger Bands & Köp/Sälj-markörer)',
    btnLine: 'Linje',
    btnCandles: 'Candlesticks + Volym',
    tickerPh: 'Sök aktie / ticker (t.ex. AAPL, VOLV-B.ST)',
    statusReady: 'Skriv en aktie eller ticker och klicka på "⚡ Sök & Hämta All Data" – helt utan API-nycklar eller inloggning.',
    footer: 'Beyonde Trader Pro • Teknisk & Fundamental Analys • Inga API-nycklar eller inloggningar • Endast analys & utbildning, ej finansiell rådgivning.'
  }
};

function applyLanguageUI(forceStatusReset = false) {
  const t = UI_STRINGS[state.lang] || UI_STRINGS.en;
  document.documentElement.lang = state.lang;
  const setText = (sel, val) => {
    const el = document.querySelector(sel);
    if (el) el.textContent = val;
  };
  setText('#autoFetchBtn', t.autoFetchBtn);
  setText('.file-label span', t.csvIn);
  setText('#exportCsvBtn', t.csvOut);
  setText('#langToggleBtn', t.langToggle);
  setText('.tab-btn[data-tab="technical"]', t.tabTech);
  setText('.tab-btn[data-tab="fundamental"]', t.tabFund);
  setText('.tab-btn[data-tab="tools"]', t.tabTools);
  setText('.subtab-btn[data-sub="tech-chart"]', t.subChart);
  setText('.subtab-btn[data-sub="tech-watchlist"]', t.subWatch);
  setText('.subtab-btn[data-sub="tech-backtest"]', t.subBt);
  setText('.subtab-btn[data-sub="tech-compare"]', t.subCmp);
  const kpiLabels = document.querySelectorAll('#tech-chart .grid-6 .kpi-label');
  if (kpiLabels[0]) kpiLabels[0].textContent = t.kpiPrice;
  if (kpiLabels[1]) kpiLabels[1].textContent = t.kpiChange;
  if (kpiLabels[3]) kpiLabels[3].textContent = t.kpiTrend;
  setText('#tech-chart .card-title', t.chartTitle);
  setText('#btnLine', t.btnLine);
  setText('#btnCandles', t.btnCandles);
  setText('.footer-note', t.footer);
  const inp = document.getElementById('tickerInput');
  if (inp) inp.placeholder = t.tickerPh;

  if (forceStatusReset || !state.statusMsg) {
    setStatus(t.statusReady);
  } else {
    const el = document.getElementById('statusText');
    if (el) el.textContent = state.statusMsg;
  }
}

function renderAll() {
  applyLanguageUI(false);
  renderTechnical();
  renderFundamental();
  renderCompareAndDividend();
  renderJournal();
  calcPositionSize();
}

function init() {
  state.lang = 'en';
  try { localStorage.setItem('bt_lang', 'en'); } catch (e) {}
  refreshSymbolSelect();
  updateDataBadge();
  applyLanguageUI(true);
  renderAll();

  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => switchMainTab(btn.dataset.tab));
  });

  document.querySelectorAll('.subtab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const group = btn.dataset.group;
      const target = btn.dataset.sub;
      document.querySelectorAll(`.subtab-btn[data-group="${group}"]`).forEach(b => b.classList.remove('active'));
      document.querySelectorAll(`.subpanel[data-group="${group}"]`).forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(target).classList.add('active');
      renderAll();
    });
  });

  document.getElementById('autoFetchBtn').addEventListener('click', () => {
    runAutoFetch(document.getElementById('tickerInput').value || state.activeSymbol);
  });

  document.getElementById('tickerInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      runAutoFetch(e.target.value);
    }
  });

  document.getElementById('symbolSelect').addEventListener('change', (e) => {
    state.activeSymbol = e.target.value;
    state.dataBadge = { sym: state.activeSymbol, label: 'Aktiv', isLive: false };
    updateDataBadge();
    renderAll();
  });

  document.getElementById('resetWatchlistBtn')?.addEventListener('click', () => {
    state.watchlist = Object.fromEntries(DEFAULT_SYMS.map(s => [s, Engine.generateDemoData(s)]));
    state.fundamentals = Object.fromEntries(DEFAULT_SYMS.map(s => [s, Engine.generateDefaultFundamentals(s)]));
    state.activeSymbol = DEFAULT_SYMS[0];
    saveStorage();
    refreshSymbolSelect();
    renderAll();
    setStatus('Bevakningslistan återställdes till standardaktier.');
  });

  document.getElementById('csvInput').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const rows = Engine.parseCSV(reader.result);
      if (rows.length) {
        const sym = file.name.replace(/\.csv$/i, '').toUpperCase();
        state.watchlist[sym] = rows;
        state.fundamentals[sym] = Engine.generateDefaultFundamentals(sym, rows[rows.length - 1].close);
        state.activeSymbol = sym;
        saveStorage();
        refreshSymbolSelect();
        renderAll();
        setStatus(`CSV importerad: ${sym} (${rows.length} rader).`);
      }
    };
    reader.readAsText(file);
  });

  document.getElementById('exportCsvBtn').addEventListener('click', () => {
    const rows = state.watchlist[state.activeSymbol] || [];
    const csv = 'date,open,high,low,close,volume\n' +
      rows.map(r => `${r.date},${r.open},${r.high},${r.low},${r.close},${r.volume}`).join('\n');
    downloadFile(`${state.activeSymbol}.csv`, csv, 'text/csv');
  });

  document.getElementById('btnLine').addEventListener('click', () => { state.chartMode = 'line'; renderTechnical(); });
  document.getElementById('btnCandles').addEventListener('click', () => { state.chartMode = 'candles'; renderTechnical(); });
  document.getElementById('btnBB').addEventListener('click', () => { state.showBB = !state.showBB; renderTechnical(); });
  document.getElementById('btnMarkers')?.addEventListener('click', () => { state.showBtMarkers = !state.showBtMarkers; renderTechnical(); });

  ['wlSearch', 'wlSigFilter'].forEach(id => {
    document.getElementById(id).addEventListener('input', renderWatchlistSub);
    document.getElementById(id).addEventListener('change', renderWatchlistSub);
  });

  ['alertEnabled', 'alertType', 'alertVal'].forEach(id => {
    document.getElementById(id).addEventListener('change', () => {
      state.alertCfg = {
        enabled: document.getElementById('alertEnabled').checked,
        type: document.getElementById('alertType').value,
        val: parseFloat(document.getElementById('alertVal').value) || 35
      };
      saveStorage();
      renderWatchlistSub();
    });
  });

  ['stratA', 'stratB', 'btCapital', 'btSplit', 'btFee', 'btSlip', 'btSl', 'btTp', 'cEntryMode', 'cRsiBuy', 'cRsiSell', 'cSma', 'cUseSma'].forEach(id => {
    document.getElementById(id)?.addEventListener('change', () => {
      renderBacktestSub();
      renderTechnical();
    });
    document.getElementById(id)?.addEventListener('input', () => {
      renderBacktestSub();
    });
  });

  document.getElementById('saveFundBtn').addEventListener('click', () => {
    const cur = state.fundamentals[state.activeSymbol] || Engine.generateDefaultFundamentals(state.activeSymbol);
    state.fundamentals[state.activeSymbol] = {
      ...cur,
      pe: parseFloat(document.getElementById('inPe').value) || cur.pe,
      pb: parseFloat(document.getElementById('inPb').value) || cur.pb,
      roe: parseFloat(document.getElementById('inRoe').value) ?? cur.roe,
      roic: parseFloat(document.getElementById('inRoic').value) ?? cur.roic,
      debtEquity: parseFloat(document.getElementById('inDe').value) ?? cur.debtEquity,
      divYield: parseFloat(document.getElementById('inDiv').value) ?? cur.divYield,
      epsGrowth: parseFloat(document.getElementById('inEpsGrowth').value) ?? cur.epsGrowth,
      netMargin: parseFloat(document.getElementById('inNetMargin')?.value) ?? cur.netMargin,
      fcfYield: parseFloat(document.getElementById('inFcfYield')?.value) ?? cur.fcfYield,
      source: 'Egen rapportdata',
      isEstimatedFund: false
    };
    saveStorage();
    renderFundamental();
    setStatus(`Fundamentaldata sparad för ${state.activeSymbol}.`);
  });

  ['grahamEps', 'grahamBvps'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', () => {
      const curF = state.fundamentals[state.activeSymbol];
      if (!curF) return;
      curF.eps = parseFloat(document.getElementById('grahamEps').value);
      curF.bvps = parseFloat(document.getElementById('grahamBvps').value);
      saveStorage();
      const rows = state.watchlist[state.activeSymbol] || [];
      const lp = rows.length ? rows[rows.length - 1].close : 100;
      state.fundamentals[state.activeSymbol] = Engine.enrichFundamentalsWithModels(state.activeSymbol, curF, lp, rows);
      renderFundamental();
    });
  });

  document.getElementById('qaAddAnalyzeBtn')?.addEventListener('click', () => {
    const rawSym = (document.getElementById('qaTicker')?.value || '').trim().toUpperCase();
    if (!rawSym) return;
    const sym = Engine.resolveTickerQuery(rawSym);
    const customPrice = parseFloat(document.getElementById('qaPrice')?.value);
    const customEps = parseFloat(document.getElementById('qaEps')?.value);
    const customBvps = parseFloat(document.getElementById('qaBvps')?.value);
    const customName = (document.getElementById('qaName')?.value || '').trim();
    const customSector = (document.getElementById('qaSector')?.value || '').trim();

    let rows = state.watchlist[sym] || Engine.generateDemoData(sym);
    if (isFinite(customPrice) && customPrice > 0) {
      const cloned = rows.map(r => ({ ...r }));
      const prevLast = cloned[cloned.length - 1].close || customPrice;
      const ratio = customPrice / prevLast;
      cloned[cloned.length - 1] = {
        ...cloned[cloned.length - 1],
        close: +customPrice.toFixed(2),
        high: +Math.max(cloned[cloned.length - 1].high * ratio, customPrice).toFixed(2),
        low: +Math.min(cloned[cloned.length - 1].low * ratio, customPrice).toFixed(2)
      };
      rows = cloned;
    }

    const lp = rows[rows.length - 1].close;
    const baseFund = state.fundamentals[sym] || Engine.generateDefaultFundamentals(sym, lp);
    const peVal = (isFinite(customEps) && customEps > 0) ? +(lp / customEps).toFixed(1) : baseFund.pe;
    const pbVal = (isFinite(customBvps) && customBvps > 0) ? +(lp / customBvps).toFixed(1) : baseFund.pb;

    state.watchlist[sym] = rows;
    state.fundamentals[sym] = {
      ...baseFund,
      name: customName || baseFund.name || sym,
      sector: customSector || baseFund.sector || 'Bolagsanalys',
      price: lp,
      pe: peVal,
      pb: pbVal,
      eps: isFinite(customEps) && customEps > 0 ? customEps : undefined,
      bvps: isFinite(customBvps) && customBvps > 0 ? customBvps : undefined,
      source: 'Egen inmatning',
      isEstimatedFund: false
    };
    state.activeSymbol = sym;
    state.dataBadge = { sym, label: 'Egen analys', isLive: false };
    saveStorage();
    refreshSymbolSelect();
    updateDataBadge();
    renderAll();
    setStatus(`Lade in och analyserade ${sym}.`);
  });

  ['dcfEps', 'dcfGrowth', 'dcfDisc', 'dcfTerm'].forEach(id => {
    document.getElementById(id).addEventListener('input', renderFundamental);
  });

  document.getElementById('addTradeBtn').addEventListener('click', () => {
    const entry = parseFloat(document.getElementById('jEntry').value);
    const exitRaw = document.getElementById('jExit').value;
    const exit = exitRaw === '' ? null : parseFloat(exitRaw);
    const qty = parseFloat(document.getElementById('jQty').value);
    const sym = document.getElementById('jSym').value.trim().toUpperCase() || state.activeSymbol;
    if (!isFinite(entry) || !isFinite(qty) || qty <= 0) return;
    const isOpen = exit === null || !isFinite(exit);
    state.journal.push({
      date: new Date().toISOString().slice(0, 10),
      symbol: sym,
      qty,
      entry,
      exit: isOpen ? null : exit,
      status: isOpen ? 'OPEN' : 'CLOSED',
      note: document.getElementById('jNote').value.trim()
    });
    saveStorage();
    renderJournal();
  });

  document.getElementById('exportJournalCsvBtn').addEventListener('click', () => {
    const csv = 'date,symbol,status,qty,entry,exit,pnl,note\n' +
      state.journal.map(j => {
        const isOpen = j.status === 'OPEN' || j.exit == null;
        const pnl = isOpen ? '' : (((Number(j.exit) - j.entry) * j.qty).toFixed(2));
        return `${j.date},${j.symbol},${isOpen ? 'OPEN' : 'CLOSED'},${j.qty},${j.entry},${isOpen ? '' : j.exit},${pnl},"${(j.note || '').replace(/"/g, '""')}"`;
      }).join('\n');
    downloadFile('beyonde-journal.csv', csv, 'text/csv');
  });

  document.getElementById('exportJsonBtn').addEventListener('click', () => {
    const payload = JSON.stringify({
      watchlist: state.watchlist,
      fundamentals: state.fundamentals,
      journal: state.journal,
      alertCfg: state.alertCfg
    }, null, 2);
    downloadFile('beyonde-trader-backup.json', payload, 'application/json');
  });

  document.getElementById('importJsonInput').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        if (data.watchlist) state.watchlist = data.watchlist;
        if (data.fundamentals) state.fundamentals = data.fundamentals;
        if (Array.isArray(data.journal)) state.journal = data.journal;
        if (data.alertCfg) state.alertCfg = data.alertCfg;
        saveStorage();
        refreshSymbolSelect();
        renderAll();
        setStatus('JSON-backup återställd.');
      } catch (err) {
        setStatus('Fel vid JSON-import: ' + err.message);
      }
    };
    reader.readAsText(file);
  });

  ['rsCap', 'rsRisk', 'rsEntry', 'rsStop'].forEach(id => {
    document.getElementById(id).addEventListener('input', calcPositionSize);
  });

  document.getElementById('runCompareBtn')?.addEventListener('click', triggerCompareFetch);
  document.getElementById('cmpSymbolInput')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') triggerCompareFetch();
  });
  ['divCapital', 'divYieldIn', 'divGrowthIn', 'divDrip'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', renderCompareAndDividend);
    document.getElementById(id)?.addEventListener('change', renderCompareAndDividend);
  });

  document.getElementById('langToggleBtn')?.addEventListener('click', () => {
    state.lang = state.lang === 'en' ? 'sv' : 'en';
    saveStorage();
    applyLanguageUI(true);
    renderAll();
  });

  window.addEventListener('resize', renderAll);

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').then((reg) => {
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        if (!nw) return;
        nw.addEventListener('statechange', () => {
          if (nw.state === 'installed' && navigator.serviceWorker.controller) {
            const bar = document.getElementById('swUpdateBar');
            if (bar) bar.style.display = 'flex';
          }
        });
      });
    }).catch(() => {});
  }

  document.getElementById('reloadSwBtn')?.addEventListener('click', () => {
    window.location.reload();
  });
}

document.addEventListener('DOMContentLoaded', init);




// --- Utökad Global Bevakningslista i Fundamental Screener (obegränsat antal aktier, alla länder, ingen e-post) ---
(function initFundWatchlistEnhancements() {
  const emailRegex = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;

  function purgeEmailsIfAny() {
    if (typeof state === 'undefined' || !state) return;
    let changed = false;
    ['watchlist', 'fundamentals'].forEach((bucket) => {
      if (state[bucket]) {
        Object.keys(state[bucket]).forEach((k) => {
          if (emailRegex.test(k)) {
            delete state[bucket][k];
            changed = true;
          }
        });
      }
    });
    if (changed && typeof saveStorage === 'function') saveStorage();
  }

  function updateFundCountBadge() {
    const badge = document.getElementById('fundWlCountBadge');
    if (!badge || typeof state === 'undefined' || !state.watchlist) return;
    const count = Object.keys(state.watchlist).length;
    badge.textContent = `${count} ${count === 1 ? 'aktie' : 'aktier'}`;
  }

  function addStockToWatchlist(rawSym) {
    const cleaned = String(rawSym || '').trim();
    if (!cleaned || emailRegex.test(cleaned)) return;
    if (typeof state === 'undefined' || !state.watchlist) return;

    const sym = (typeof Engine !== 'undefined' && typeof Engine.resolveTickerQuery === 'function')
      ? Engine.resolveTickerQuery(cleaned)
      : cleaned.toUpperCase();

    if (!state.watchlist[sym]) {
      const rows = (typeof Engine !== 'undefined' && typeof Engine.generateDemoData === 'function')
        ? Engine.generateDemoData(sym)
        : [];
      state.watchlist[sym] = rows;
      const lastP = rows.length ? rows[rows.length - 1].close : 100;
      if (typeof Engine !== 'undefined' && typeof Engine.generateDefaultFundamentals === 'function') {
        const baseF = Engine.generateDefaultFundamentals(sym, lastP);
        state.fundamentals[sym] = (typeof Engine.enrichFundamentalsWithModels === 'function')
          ? Engine.enrichFundamentalsWithModels(sym, baseF, lastP, rows)
          : baseF;
      }
      if (typeof saveStorage === 'function') saveStorage();
      if (typeof refreshSymbolSelect === 'function') refreshSymbolSelect();
      if (typeof setStatus === 'function') setStatus(`Lade till ${sym} i bevakningslistan.`);
    }
    if (typeof renderFundamental === 'function') renderFundamental();
    if (typeof renderWatchlistSub === 'function') renderWatchlistSub();
    updateFundCountBadge();
  }

  purgeEmailsIfAny();

  const addBtn = document.getElementById('fundWlAddBtn');
  const addInput = document.getElementById('fundWlTickerInput');
  const countrySelect = document.getElementById('fundWlCountrySelect');

  if (countrySelect && addInput) {
    countrySelect.addEventListener('change', () => {
      if (countrySelect.value) {
        addInput.value = countrySelect.value;
        addInput.focus();
      }
    });
  }

  if (addBtn && addInput) {
    addBtn.addEventListener('click', () => {
      const chosen = addInput.value.trim() || (countrySelect ? countrySelect.value : '');
      if (chosen) {
        addStockToWatchlist(chosen);
        addInput.value = '';
        if (countrySelect) countrySelect.value = '';
      }
    });
    addInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const chosen = addInput.value.trim() || (countrySelect ? countrySelect.value : '');
        if (chosen) {
          addStockToWatchlist(chosen);
          addInput.value = '';
          if (countrySelect) countrySelect.value = '';
        }
      }
    });
  }

  const prevRenderAll = typeof window.renderAll === 'function' ? window.renderAll : null;
  if (prevRenderAll) {
    window.renderAll = function wrappedRenderAll() {
      prevRenderAll();
      updateFundCountBadge();
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', updateFundCountBadge);
  } else {
    updateFundCountBadge();
  }
})();
