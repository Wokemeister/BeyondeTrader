// Beyonde Trader Pro - Complete UI Controller

const I18N = {
  sv: {
    tab_overview: 'Översikt & Grafer',
    tab_watchlist: 'Watchlist, Larm & Signaler',
    tab_backtest: 'Backtest A/B, OOS & Heatmap',
    tab_journal: 'Handelsjournal, Risk & Backup',
    fetch_live: 'Hämta Live',
    import_csv: 'Importera CSV',
    export_csv: 'Exportera CSV',
    price_chart: 'Prisgraf (SMA20, Bollinger & Signaler)',
    mode_line: 'Linje',
    mode_candles: 'Candlesticks + Volym',
    toggle_bb: 'Bollinger Bands',
    watchlist_title: 'Bevakningslista – Filter, Larm & Dagens Signaler',
    corr_title: 'Korrelationsmatris (120 dagar)',
    bt_title: 'Strategijämförelse (Strategi A vs Strategi B)',
    heatmap_title: 'Månatlig Avkastnings-heatmap (Strategi A)',
    custom_builder: 'Custom Strategy Builder (utan kod)',
    journal_title: 'Egen Handelsjournal',
    risk_title: 'Position Sizing-kalkylator',
    backup_title: 'Backup & Återställning (JSON / CSV)'
  },
  en: {
    tab_overview: 'Overview & Charts',
    tab_watchlist: 'Watchlist, Alerts & Signals',
    tab_backtest: 'Backtest A/B, OOS & Heatmap',
    tab_journal: 'Trade Journal, Risk & Backup',
    fetch_live: 'Fetch Live',
    import_csv: 'Import CSV',
    export_csv: 'Export CSV',
    price_chart: 'Price Chart (SMA20, Bollinger & Markers)',
    mode_line: 'Line',
    mode_candles: 'Candlesticks + Volume',
    toggle_bb: 'Bollinger Bands',
    watchlist_title: 'Watchlist – Filter, Alerts & Today’s Signals',
    corr_title: 'Correlation Matrix (120 days)',
    bt_title: 'Strategy Comparison (Strategy A vs Strategy B)',
    heatmap_title: 'Monthly Returns Heatmap (Strategy A)',
    custom_builder: 'Custom Strategy Builder (No-code)',
    journal_title: 'Personal Trade Journal',
    risk_title: 'Position Sizing Calculator',
    backup_title: 'Backup & Restore (JSON / CSV)'
  }
};

const state = {
  lang: localStorage.getItem('bt_lang') || 'sv',
  chartMode: 'candles',
  showBB: true,
  activeSymbol: 'VOLV-B.ST',
  watchlist: JSON.parse(localStorage.getItem('bt_watchlist') || 'null') || {
    'VOLV-B.ST': Engine.generateDemoData('VOLV-B.ST'),
    'AAPL': Engine.generateDemoData('AAPL'),
    'NVDA': Engine.generateDemoData('NVDA'),
    'ERIC-B.ST': Engine.generateDemoData('ERIC-B.ST')
  },
  journal: JSON.parse(localStorage.getItem('bt_journal') || '[]'),
  alertCfg: JSON.parse(localStorage.getItem('bt_alert') || 'null') || {
    enabled: false,
    type: 'rsi_lt',
    val: 35
  }
};

function saveStorage() {
  try {
    localStorage.setItem('bt_watchlist', JSON.stringify(state.watchlist));
    localStorage.setItem('bt_journal', JSON.stringify(state.journal));
    localStorage.setItem('bt_alert', JSON.stringify(state.alertCfg));
    localStorage.setItem('bt_lang', state.lang);
  } catch (e) {}
}

function applyLang() {
  const dict = I18N[state.lang];
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    if (dict[key]) el.textContent = dict[key];
  });
  document.getElementById('langBtn').textContent = state.lang === 'sv' ? 'EN' : 'SV';
}

function setStatus(msg) {
  const el = document.getElementById('statusBar');
  if (el) el.textContent = msg;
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

function renderOverview() {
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
  } else {
    kTrend.textContent = '–';
  }

  document.getElementById('kpiAtr').textContent = lastAtr !== null ? lastAtr.toFixed(2) : '–';
  document.getElementById('kpiBb').textContent = (lastLower !== null && lastUpper !== null)
    ? `${lastLower.toFixed(1)} – ${lastUpper.toFixed(1)}` : '–';

  const stratA = document.getElementById('stratA')?.value || 'sma_cross';
  const btRes = Engine.backtest(rows, stratA, 100000);
  Charts.drawPriceChart(document.getElementById('priceCanvas'), rows, state.chartMode, state.showBB, btRes.trades);
}

function renderWatchlist() {
  const search = (document.getElementById('wlSearch')?.value || '').trim().toUpperCase();
  const sigFilter = document.getElementById('wlSigFilter')?.value || 'ALL';

  document.getElementById('alertEnabled').checked = !!state.alertCfg.enabled;
  document.getElementById('alertType').value = state.alertCfg.type || 'rsi_lt';
  document.getElementById('alertVal').value = state.alertCfg.val ?? 35;

  const items = Engine.scanWatchlist(state.watchlist, state.alertCfg).filter(it => {
    const matchName = !search || it.symbol.toUpperCase().includes(search);
    const matchSig = sigFilter === 'ALL' || it.signal === sigFilter;
    return matchName && matchSig;
  });

  const tbody = document.getElementById('watchlistBody');
  tbody.innerHTML = items.map(it => {
    const badge = it.signal === 'BUY' ? 'badge-buy' : it.signal === 'SELL' ? 'badge-sell' : 'badge-hold';
    const alertTag = it.alertHit ? ' <span class="badge badge-alert">LARM</span>' : '';
    return `<tr>
      <td><strong>${it.symbol}</strong>${alertTag}</td>
      <td>${it.price.toFixed(2)}</td>
      <td class="${it.chgPct >= 0 ? 'pos' : 'neg'}">${it.chgPct >= 0 ? '+' : ''}${it.chgPct.toFixed(2)}%</td>
      <td>${it.rsi !== null ? it.rsi.toFixed(1) : '–'}</td>
      <td class="${it.aboveSma200 ? 'pos' : 'neg'}">${it.aboveSma200 === null ? '–' : (it.aboveSma200 ? 'Över' : 'Under')}</td>
      <td><span class="badge ${badge}">${it.signal}</span></td>
      <td><button class="btn btn-sm" onclick="selectSymbol('${it.symbol}')">Visa</button></td>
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

window.selectSymbol = (sym) => {
  state.activeSymbol = sym;
  refreshSymbolSelect();
  renderAll();
  document.querySelector('[data-tab="overview"]').click();
};

function renderBacktest() {
  const rows = state.watchlist[state.activeSymbol];
  if (!rows || !rows.length) return;
  const stratA = document.getElementById('stratA').value;
  const stratB = document.getElementById('stratB').value;
  const capital = parseFloat(document.getElementById('btCapital').value) || 100000;
  const splitRatio = parseFloat(document.getElementById('btSplit').value) || 1.0;

  const customRule = {
    entryMode: document.getElementById('cEntryMode').value || 'rsi',
    rsiBuy: parseFloat(document.getElementById('cRsiBuy').value) || 35,
    rsiSell: parseFloat(document.getElementById('cRsiSell').value) || 68,
    smaPeriod: parseInt(document.getElementById('cSma').value, 10) || 200,
    useSma: document.getElementById('cUseSma').checked
  };

  const resA = Engine.backtest(rows, stratA, capital, customRule, splitRatio);
  const resB = Engine.backtest(rows, stratB, capital, customRule, splitRatio);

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

function renderJournal() {
  const tbody = document.getElementById('journalBody');
  let wins = 0, totalPnl = 0;
  let eq = 100000;
  const eqCurve = [{ date: 'Start', value: eq }];

  tbody.innerHTML = state.journal.map((j, idx) => {
    const pnl = (j.exit - j.entry) * j.qty;
    totalPnl += pnl;
    if (pnl > 0) wins++;
    eq += pnl;
    eqCurve.push({ date: j.date, value: eq });
    return `<tr>
      <td>${j.date}</td>
      <td><strong>${j.symbol}</strong></td>
      <td>${j.qty}</td>
      <td>${j.entry.toFixed(2)}</td>
      <td>${j.exit.toFixed(2)}</td>
      <td class="${pnl >= 0 ? 'pos' : 'neg'}">${pnl >= 0 ? '+' : ''}${pnl.toFixed(0)} kr</td>
      <td>${j.note || ''}</td>
      <td><button class="btn btn-sm btn-danger" onclick="delTrade(${idx})">✕</button></td>
    </tr>`;
  }).join('');

  document.getElementById('jCount').textContent = state.journal.length;
  document.getElementById('jWinRate').textContent = state.journal.length
    ? ((wins / state.journal.length) * 100).toFixed(1) + '%' : '0%';
  const pEl = document.getElementById('jPnl');
  pEl.textContent = (totalPnl >= 0 ? '+' : '') + totalPnl.toFixed(0) + ' kr';
  pEl.className = 'kpi-value ' + (totalPnl >= 0 ? 'pos' : 'neg');

  Charts.drawLineSeries(document.getElementById('journalCanvas'), [
    { label: 'Journal Equity', data: eqCurve, color: '#00e5a0', width: 2.2 }
  ]);
}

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

function renderAll() {
  renderOverview();
  renderWatchlist();
  renderBacktest();
  renderJournal();
  calcPositionSize();
}

function init() {
  applyLang();
  refreshSymbolSelect();
  renderAll();

  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById('tab-' + btn.dataset.tab).classList.add('active');
      renderAll();
    });
  });

  document.getElementById('langBtn').addEventListener('click', () => {
    state.lang = state.lang === 'sv' ? 'en' : 'sv';
    saveStorage();
    applyLang();
  });

  document.getElementById('btnLine').addEventListener('click', () => { state.chartMode = 'line'; renderOverview(); });
  document.getElementById('btnCandles').addEventListener('click', () => { state.chartMode = 'candles'; renderOverview(); });
  document.getElementById('btnBB').addEventListener('click', () => { state.showBB = !state.showBB; renderOverview(); });

  document.getElementById('symbolSelect').addEventListener('change', (e) => {
    state.activeSymbol = e.target.value;
    renderAll();
  });

  document.getElementById('fetchBtn').addEventListener('click', async () => {
    const sym = document.getElementById('tickerInput').value.trim().toUpperCase();
    const avKey = document.getElementById('avKeyInput').value.trim();
    if (!sym) return;
    setStatus(`Hämtar data för ${sym}...`);
    try {
      const rows = avKey
        ? await Engine.fetchLiveAlphaVantage(sym, avKey)
        : await Engine.fetchLiveYahoo(sym);
      state.watchlist[sym] = rows;
      state.activeSymbol = sym;
      saveStorage();
      refreshSymbolSelect();
      renderAll();
      setStatus(`Live-data laddad för ${sym} (${rows.length} dagar).`);
    } catch (err) {
      state.watchlist[sym] = Engine.generateDemoData(sym);
      state.activeSymbol = sym;
      saveStorage();
      refreshSymbolSelect();
      renderAll();
      setStatus(`Live-API ej nåbart (${err.message}). Laddade simulerad data för ${sym}.`);
    }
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

  // Watchlist search & alert config
  ['wlSearch', 'wlSigFilter'].forEach(id => {
    document.getElementById(id).addEventListener('input', renderWatchlist);
    document.getElementById(id).addEventListener('change', renderWatchlist);
  });

  ['alertEnabled', 'alertType', 'alertVal'].forEach(id => {
    document.getElementById(id).addEventListener('change', () => {
      state.alertCfg = {
        enabled: document.getElementById('alertEnabled').checked,
        type: document.getElementById('alertType').value,
        val: parseFloat(document.getElementById('alertVal').value) || 35
      };
      saveStorage();
      renderWatchlist();
    });
  });

  // Backtest triggers
  ['stratA', 'stratB', 'btCapital', 'btSplit', 'cEntryMode', 'cRsiBuy', 'cRsiSell', 'cSma', 'cUseSma'].forEach(id => {
    document.getElementById(id).addEventListener('change', () => {
      renderBacktest();
      renderOverview();
    });
  });

  // Journal add & exports
  document.getElementById('addTradeBtn').addEventListener('click', () => {
    const entry = parseFloat(document.getElementById('jEntry').value);
    const exit = parseFloat(document.getElementById('jExit').value);
    const qty = parseFloat(document.getElementById('jQty').value);
    const sym = document.getElementById('jSym').value.trim().toUpperCase() || state.activeSymbol;
    if (!isFinite(entry) || !isFinite(exit) || !isFinite(qty)) return;
    state.journal.push({
      date: new Date().toISOString().slice(0, 10),
      symbol: sym, qty, entry, exit,
      note: document.getElementById('jNote').value.trim()
    });
    saveStorage();
    renderJournal();
  });

  document.getElementById('exportJournalCsvBtn').addEventListener('click', () => {
    const csv = 'date,symbol,qty,entry,exit,pnl,note\n' +
      state.journal.map(j => {
        const pnl = ((j.exit - j.entry) * j.qty).toFixed(2);
        return `${j.date},${j.symbol},${j.qty},${j.entry},${j.exit},${pnl},"${(j.note || '').replace(/"/g, '""')}"`;
      }).join('\n');
    downloadFile('beyonde-journal.csv', csv, 'text/csv');
  });

  document.getElementById('exportJsonBtn').addEventListener('click', () => {
    const payload = JSON.stringify({
      watchlist: state.watchlist,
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

  window.addEventListener('resize', renderAll);

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

document.addEventListener('DOMContentLoaded', init);
