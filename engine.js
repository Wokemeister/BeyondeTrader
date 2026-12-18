// Beyonde Trader Pro - Complete Indicators, Risk Metrics, Backtest, Alerts & Data Engine

const Engine = (() => {
  function sma(values, period) {
    const out = new Array(values.length).fill(null);
    let sum = 0;
    for (let i = 0; i < values.length; i++) {
      sum += values[i];
      if (i >= period) sum -= values[i - period];
      if (i >= period - 1) out[i] = sum / period;
    }
    return out;
  }

  function ema(values, period) {
    const out = new Array(values.length).fill(null);
    const k = 2 / (period + 1);
    let prev = null;
    for (let i = 0; i < values.length; i++) {
      if (i === period - 1) {
        let sum = 0;
        for (let j = 0; j < period; j++) sum += values[j];
        prev = sum / period;
        out[i] = prev;
      } else if (i >= period && prev !== null) {
        prev = values[i] * k + prev * (1 - k);
        out[i] = prev;
      }
    }
    return out;
  }

  function rsi(values, period = 14) {
    const out = new Array(values.length).fill(null);
    if (values.length <= period) return out;
    let gains = 0, losses = 0;
    for (let i = 1; i <= period; i++) {
      const diff = values[i] - values[i - 1];
      if (diff >= 0) gains += diff; else losses -= diff;
    }
    let avgGain = gains / period;
    let avgLoss = losses / period;
    out[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
    for (let i = period + 1; i < values.length; i++) {
      const diff = values[i] - values[i - 1];
      avgGain = (avgGain * (period - 1) + Math.max(diff, 0)) / period;
      avgLoss = (avgLoss * (period - 1) + Math.max(-diff, 0)) / period;
      out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
    }
    return out;
  }

  function macd(values, fast = 12, slow = 26, signal = 9) {
    const eFast = ema(values, fast);
    const eSlow = ema(values, slow);
    const line = values.map((_, i) => (eFast[i] !== null && eSlow[i] !== null) ? eFast[i] - eSlow[i] : null);
    const validStart = line.findIndex((v) => v !== null);
    const sig = new Array(values.length).fill(null);
    if (validStart !== -1) {
      const sub = line.slice(validStart);
      const subSig = ema(sub, signal);
      for (let i = 0; i < subSig.length; i++) sig[validStart + i] = subSig[i];
    }
    const hist = line.map((v, i) => (v !== null && sig[i] !== null) ? v - sig[i] : null);
    return { line, signal: sig, hist };
  }

  function bollinger(values, period = 20, mult = 2) {
    const mid = sma(values, period);
    const upper = new Array(values.length).fill(null);
    const lower = new Array(values.length).fill(null);
    for (let i = period - 1; i < values.length; i++) {
      let sq = 0;
      for (let j = i - period + 1; j <= i; j++) {
        sq += (values[j] - mid[i]) ** 2;
      }
      const sd = Math.sqrt(sq / period);
      upper[i] = mid[i] + mult * sd;
      lower[i] = mid[i] - mult * sd;
    }
    return { mid, upper, lower };
  }

  function atr(rows, period = 14) {
    const out = new Array(rows.length).fill(null);
    if (rows.length < 2) return out;
    const trs = [rows[0].high - rows[0].low];
    for (let i = 1; i < rows.length; i++) {
      const tr = Math.max(
        rows[i].high - rows[i].low,
        Math.abs(rows[i].high - rows[i - 1].close),
        Math.abs(rows[i].low - rows[i - 1].close)
      );
      trs.push(tr);
    }
    let sum = 0;
    for (let i = 0; i < trs.length; i++) {
      sum += trs[i];
      if (i >= period) sum -= trs[i - period];
      if (i >= period - 1) out[i] = sum / period;
    }
    return out;
  }

  function generateDemoData(symbol, days = 420) {
    let seed = 0;
    for (let i = 0; i < symbol.length; i++) seed += symbol.charCodeAt(i) * (i + 17);
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    const data = [];
    let price = 80 + (seed % 260);
    const now = new Date();
    const start = new Date(now.getTime() - days * 1.45 * 86400000);
    let d = new Date(start);
    while (data.length < days) {
      if (d.getDay() !== 0 && d.getDay() !== 6) {
        const drift = 0.00045;
        const vol = 0.018 + (rand() * 0.012);
        const chg = drift + (rand() - 0.49) * vol * 2;
        const open = price;
        const close = Math.max(5, open * (1 + chg));
        const high = Math.max(open, close) * (1 + rand() * 0.012);
        const low = Math.min(open, close) * (1 - rand() * 0.012);
        const volume = Math.round(250000 + rand() * 1800000);
        data.push({
          date: d.toISOString().slice(0, 10),
          open: +open.toFixed(2),
          high: +high.toFixed(2),
          low: +low.toFixed(2),
          close: +close.toFixed(2),
          volume
        });
        price = close;
      }
      d = new Date(d.getTime() + 86400000);
    }
    return data;
  }

  async function fetchLiveYahoo(symbol) {
    const clean = symbol.trim().toUpperCase();
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(clean)}?range=2y&interval=1d`;
    const proxyUrl = `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`;
    const res = await fetch(proxyUrl);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const json = await res.json();
    const result = json?.chart?.result?.[0];
    if (!result || !result.timestamp) throw new Error('No data');
    const q = result.indicators.quote[0];
    const rows = [];
    for (let i = 0; i < result.timestamp.length; i++) {
      if (q.close[i] == null) continue;
      rows.push({
        date: new Date(result.timestamp[i] * 1000).toISOString().slice(0, 10),
        open: +(q.open[i] ?? q.close[i]).toFixed(2),
        high: +(q.high[i] ?? q.close[i]).toFixed(2),
        low: +(q.low[i] ?? q.close[i]).toFixed(2),
        close: +q.close[i].toFixed(2),
        volume: q.volume[i] ?? 0
      });
    }
    if (rows.length < 30) throw new Error('Insufficient rows');
    return rows;
  }

  async function fetchLiveAlphaVantage(symbol, apiKey) {
    const clean = symbol.trim().toUpperCase();
    const url = `https://www.alphavantage.co/query?function=TIME_SERIES_DAILY&symbol=${encodeURIComponent(clean)}&outputsize=compact&apikey=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const json = await res.json();
    const series = json['Time Series (Daily)'];
    if (!series) throw new Error(json['Note'] || json['Information'] || 'AV error');
    const rows = Object.keys(series).sort().map(date => {
      const b = series[date];
      return {
        date,
        open: parseFloat(b['1. open']),
        high: parseFloat(b['2. high']),
        low: parseFloat(b['3. low']),
        close: parseFloat(b['4. close']),
        volume: parseFloat(b['5. volume']) || 0
      };
    });
    if (rows.length < 20) throw new Error('Too few bars');
    return rows;
  }

  function parseCSV(text) {
    const lines = text.trim().split(/\r?\n/);
    if (lines.length < 2) return [];
    const headers = lines[0].toLowerCase().split(/[,;]/).map(s => s.trim());
    const idx = (names) => headers.findIndex(h => names.includes(h));
    const iDate = idx(['date', 'datum', 'time']);
    const iOpen = idx(['open', 'öppning']);
    const iHigh = idx(['high', 'högsta']);
    const iLow = idx(['low', 'lägsta']);
    const iClose = idx(['close', 'stängning', 'adj close', 'price']);
    const iVol = idx(['volume', 'volym']);
    const rows = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(/[,;]/).map(s => s.trim());
      const close = parseFloat(cols[iClose >= 0 ? iClose : 1]);
      if (!isFinite(close)) continue;
      rows.push({
        date: cols[iDate >= 0 ? iDate : 0] || String(i),
        open: isFinite(parseFloat(cols[iOpen])) ? parseFloat(cols[iOpen]) : close,
        high: isFinite(parseFloat(cols[iHigh])) ? parseFloat(cols[iHigh]) : close,
        low: isFinite(parseFloat(cols[iLow])) ? parseFloat(cols[iLow]) : close,
        close,
        volume: isFinite(parseFloat(cols[iVol])) ? parseFloat(cols[iVol]) : 0
      });
    }
    return rows;
  }

  function evalSignalAt(closes, eFast, eSlow, sma20, sma50, smaFilter, r, m, strategy, i, customRule) {
    if (i <= 0) return 'HOLD';
    if (strategy === 'sma_cross') {
      if (sma20[i] !== null && sma50[i] !== null && sma20[i - 1] !== null && sma50[i - 1] !== null) {
        if (sma20[i - 1] <= sma50[i - 1] && sma20[i] > sma50[i]) return 'BUY';
        if (sma20[i - 1] >= sma50[i - 1] && sma20[i] < sma50[i]) return 'SELL';
      }
      return 'HOLD';
    }
    if (strategy === 'rsi_mean') {
      if (r[i] !== null) {
        if (r[i] < 32) return 'BUY';
        if (r[i] > 68) return 'SELL';
      }
      return 'HOLD';
    }
    if (strategy === 'macd_trend') {
      if (m.line[i] !== null && m.signal[i] !== null && m.line[i - 1] !== null && m.signal[i - 1] !== null) {
        if (m.line[i - 1] <= m.signal[i - 1] && m.line[i] > m.signal[i]) return 'BUY';
        if (m.line[i - 1] >= m.signal[i - 1] && m.line[i] < m.signal[i]) return 'SELL';
      }
      return 'HOLD';
    }
    if (strategy === 'buy_hold') {
      return i === 1 ? 'BUY' : 'HOLD';
    }
    if (strategy === 'custom' && customRule) {
      const mode = customRule.entryMode || 'rsi';
      let buyTrigger = false;
      if (mode === 'rsi') {
        buyTrigger = (r[i] !== null && r[i] < customRule.rsiBuy);
      } else if (mode === 'macd') {
        buyTrigger = (m.line[i] !== null && m.signal[i] !== null && m.line[i - 1] !== null && m.signal[i - 1] !== null &&
                      m.line[i - 1] <= m.signal[i - 1] && m.line[i] > m.signal[i]);
      } else if (mode === 'ema_cross') {
        buyTrigger = (eFast[i] !== null && eSlow[i] !== null && eFast[i - 1] !== null && eSlow[i - 1] !== null &&
                      eFast[i - 1] <= eSlow[i - 1] && eFast[i] > eSlow[i]);
      }
      const filterOk = !customRule.useSma || (smaFilter[i] !== null && closes[i] > smaFilter[i]);
      const sellTrigger = (r[i] !== null && r[i] > customRule.rsiSell) ||
                          (mode === 'ema_cross' && eFast[i] !== null && eSlow[i] !== null && eFast[i - 1] !== null && eSlow[i - 1] !== null &&
                           eFast[i - 1] >= eSlow[i - 1] && eFast[i] < eSlow[i]);
      if (buyTrigger && filterOk) return 'BUY';
      if (sellTrigger) return 'SELL';
      return 'HOLD';
    }
    return 'HOLD';
  }

  function computeRiskMetrics(equity, sells, initialCapital) {
    const rets = [];
    for (let i = 1; i < equity.length; i++) {
      const prev = equity[i - 1].value;
      if (prev > 0) rets.push((equity[i].value - prev) / prev);
    }
    const n = rets.length || 1;
    const mean = rets.reduce((a, b) => a + b, 0) / n;
    const variance = rets.reduce((a, b) => a + (b - mean) ** 2, 0) / n;
    const std = Math.sqrt(variance);
    const sharpe = std > 0 ? (mean / std) * Math.sqrt(252) : 0;

    const downRets = rets.filter(x => x < 0);
    const downDev = downRets.length
      ? Math.sqrt(downRets.reduce((a, b) => a + b * b, 0) / downRets.length)
      : 0;
    const sortino = downDev > 0 ? (mean / downDev) * Math.sqrt(252) : 0;

    let peak = initialCapital;
    let maxDDPct = 0;
    for (const pt of equity) {
      if (pt.value > peak) peak = pt.value;
      const dd = peak > 0 ? ((peak - pt.value) / peak) * 100 : 0;
      if (dd > maxDDPct) maxDDPct = dd;
    }

    const totalRetPct = ((equity[equity.length - 1].value - initialCapital) / initialCapital) * 100;
    const years = Math.max(0.1, equity.length / 252);
    const cagrPct = (Math.pow(Math.max(0.01, equity[equity.length - 1].value / initialCapital), 1 / years) - 1) * 100;
    const calmar = maxDDPct > 0 ? cagrPct / maxDDPct : 0;

    let curWin = 0, curLoss = 0, maxWinStreak = 0, maxLossStreak = 0;
    for (const t of sells) {
      if (t.pnlPct > 0) {
        curWin++;
        curLoss = 0;
        if (curWin > maxWinStreak) maxWinStreak = curWin;
      } else {
        curLoss++;
        curWin = 0;
        if (curLoss > maxLossStreak) maxLossStreak = curLoss;
      }
    }

    // Average R-multiple assuming 2% notional risk unit per trade
    const avgR = sells.length
      ? sells.reduce((acc, t) => acc + (t.pnlPct / 2.0), 0) / sells.length
      : 0;

    return { sharpe, sortino, calmar, maxWinStreak, maxLossStreak, avgR };
  }

  function backtest(rows, strategy, initialCapital = 100000, customRule = null, splitRatio = 1.0) {
    const endIdx = Math.max(10, Math.floor(rows.length * splitRatio));
    const subRows = rows.slice(0, endIdx);
    const closes = subRows.map(r => r.close);
    const eFast = ema(closes, 12);
    const eSlow = ema(closes, 26);
    const sma20 = sma(closes, 20);
    const sma50 = sma(closes, 50);
    const smaFilter = sma(closes, customRule?.smaPeriod || 200);
    const r = rsi(closes, 14);
    const m = macd(closes);

    let cash = initialCapital;
    let shares = 0;
    let entryPrice = 0;
    let peak = initialCapital;
    let maxDD = 0;
    const equity = [];
    const drawdown = [];
    const trades = [];

    for (let i = 0; i < subRows.length; i++) {
      const sig = evalSignalAt(closes, eFast, eSlow, sma20, sma50, smaFilter, r, m, strategy, i, customRule);

      if (sig === 'BUY' && shares === 0) {
        shares = cash / closes[i];
        entryPrice = closes[i];
        cash = 0;
        trades.push({ date: subRows[i].date, side: 'BUY', price: closes[i], pnlPct: 0 });
      } else if (sig === 'SELL' && shares > 0) {
        const value = shares * closes[i];
        const pnlPct = ((closes[i] - entryPrice) / entryPrice) * 100;
        cash = value;
        shares = 0;
        trades.push({ date: subRows[i].date, side: 'SELL', price: closes[i], pnlPct });
      }

      const eq = cash + shares * closes[i];
      if (eq > peak) peak = eq;
      const dd = peak > 0 ? ((eq - peak) / peak) * 100 : 0;
      if (dd < maxDD) maxDD = dd;

      equity.push({ date: subRows[i].date, value: eq });
      drawdown.push({ date: subRows[i].date, value: dd });
    }

    const sells = trades.filter(t => t.side === 'SELL');
    const wins = sells.filter(t => t.pnlPct > 0).length;
    const totalReturn = ((equity[equity.length - 1].value - initialCapital) / initialCapital) * 100;
    const winRate = sells.length ? (wins / sells.length) * 100 : 0;
    const metrics = computeRiskMetrics(equity, sells, initialCapital);

    return {
      equity,
      drawdown,
      trades,
      totalReturn,
      maxDD,
      winRate,
      tradeCount: sells.length,
      finalValue: equity[equity.length - 1].value,
      ...metrics
    };
  }

  function monthlyHeatmap(equity) {
    const byYM = {};
    for (const pt of equity) {
      const ym = pt.date.slice(0, 7);
      if (!byYM[ym]) byYM[ym] = { first: pt.value, last: pt.value };
      byYM[ym].last = pt.value;
    }
    const years = {};
    Object.keys(byYM).sort().forEach(ym => {
      const [y, m] = ym.split('-');
      const ret = ((byYM[ym].last - byYM[ym].first) / byYM[ym].first) * 100;
      if (!years[y]) years[y] = {};
      years[y][parseInt(m, 10)] = ret;
    });
    return years;
  }

  function scanWatchlist(watchlistMap, alertCfg) {
    return Object.entries(watchlistMap).map(([symbol, rows]) => {
      const closes = rows.map(r => r.close);
      const last = closes[closes.length - 1];
      const prev = closes[closes.length - 2] ?? last;
      const chg = prev ? ((last - prev) / prev) * 100 : 0;
      const r = rsi(closes, 14);
      const sma200 = sma(closes, 200);
      const s200 = sma200[sma200.length - 1];
      const lastRsi = r[r.length - 1];
      const sigRsi = evalSignalAt(closes, null, null, null, null, null, r, null, 'rsi_mean', closes.length - 1, null);
      const sigSma = evalSignalAt(closes, null, null, sma(closes, 20), sma(closes, 50), null, r, null, 'sma_cross', closes.length - 1, null);
      const finalSig = sigRsi !== 'HOLD' ? sigRsi : sigSma;

      let alertHit = false;
      if (alertCfg && alertCfg.enabled) {
        if (alertCfg.type === 'rsi_lt' && lastRsi !== null && lastRsi < alertCfg.val) alertHit = true;
        if (alertCfg.type === 'rsi_gt' && lastRsi !== null && lastRsi > alertCfg.val) alertHit = true;
        if (alertCfg.type === 'above_sma200' && s200 !== null && last > s200) alertHit = true;
        if (alertCfg.type === 'below_sma200' && s200 !== null && last < s200) alertHit = true;
      }

      return {
        symbol,
        price: last,
        chgPct: chg,
        rsi: lastRsi,
        aboveSma200: s200 !== null ? last >= s200 : null,
        signal: finalSig,
        alertHit
      };
    });
  }

  function correlationMatrix(watchlistMap) {
    const syms = Object.keys(watchlistMap);
    const rets = {};
    syms.forEach(s => {
      const c = watchlistMap[s].map(r => r.close);
      const arr = [];
      for (let i = 1; i < c.length; i++) arr.push((c[i] - c[i - 1]) / c[i - 1]);
      rets[s] = arr.slice(-120);
    });
    const matrix = {};
    syms.forEach(a => {
      matrix[a] = {};
      syms.forEach(b => {
        const x = rets[a], y = rets[b];
        const n = Math.min(x.length, y.length);
        if (n < 5) { matrix[a][b] = 0; return; }
        let sx = 0, sy = 0;
        for (let i = 0; i < n; i++) { sx += x[i]; sy += y[i]; }
        const mx = sx / n, my = sy / n;
        let num = 0, dx = 0, dy = 0;
        for (let i = 0; i < n; i++) {
          num += (x[i] - mx) * (y[i] - my);
          dx += (x[i] - mx) ** 2;
          dy += (y[i] - my) ** 2;
        }
        matrix[a][b] = (dx && dy) ? num / Math.sqrt(dx * dy) : 0;
      });
    });
    return { syms, matrix };
  }

  return {
    sma, ema, rsi, macd, bollinger, atr,
    generateDemoData, fetchLiveYahoo, fetchLiveAlphaVantage, parseCSV,
    backtest, monthlyHeatmap, scanWatchlist, correlationMatrix
  };
})();
