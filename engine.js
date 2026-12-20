// Beyonde Trader Pro - Technical + Fundamental + All Philosophies + Auto-Fetch Engine (v8)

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

  function seedFromSymbol(symbol) {
    let seed = 0;
    const s = (symbol || 'TICK').toUpperCase();
    for (let i = 0; i < s.length; i++) seed += s.charCodeAt(i) * (i * 19 + 13);
    return Math.abs(seed) || 1337;
  }

  function generateDemoData(symbol, days = 420) {
    let seed = seedFromSymbol(symbol);
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    const data = [];
    let price = 65 + (seed % 280);
    const now = new Date();
    const start = new Date(now.getTime() - days * 1.45 * 86400000);
    let d = new Date(start);
    while (data.length < days) {
      if (d.getDay() !== 0 && d.getDay() !== 6) {
        const drift = 0.0005;
        const vol = 0.017 + rand() * 0.012;
        const chg = drift + (rand() - 0.49) * vol * 2;
        const open = price;
        const close = Math.max(5, open * (1 + chg));
        const high = Math.max(open, close) * (1 + rand() * 0.012);
        const low = Math.min(open, close) * (1 - rand() * 0.012);
        const volume = Math.round(250000 + rand() * 1900000);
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

  function generateDefaultFundamentals(symbol, lastPrice = 150) {
    const s = (symbol || 'TICK').toUpperCase();
    const presets = {
      'VOLV-B.ST': { name: 'Volvo AB Ser. B', sector: 'Industri / Fordon', pe: 11.4, pb: 2.6, ps: 1.05, roe: 22.8, roic: 15.4, grossMargin: 24.5, netMargin: 9.8, debtEquity: 0.62, divYield: 5.4, epsGrowth: 8.2, fcfYield: 7.1 },
      'AAPL': { name: 'Apple Inc.', sector: 'Teknik / Konsument', pe: 29.5, pb: 44.0, ps: 8.1, roe: 147.0, roic: 48.0, grossMargin: 46.2, netMargin: 26.4, debtEquity: 1.45, divYield: 0.5, epsGrowth: 10.5, fcfYield: 3.6 },
      'NVDA': { name: 'NVIDIA Corp.', sector: 'Halvledare / AI', pe: 42.0, pb: 32.5, ps: 22.0, roe: 78.0, roic: 56.0, grossMargin: 74.5, netMargin: 52.0, debtEquity: 0.41, divYield: 0.1, epsGrowth: 38.0, fcfYield: 2.9 },
      'ERIC-B.ST': { name: 'Ericsson Ser. B', sector: 'Telekom / Nätverk', pe: 16.2, pb: 2.1, ps: 1.1, roe: 12.5, roic: 9.8, grossMargin: 43.0, netMargin: 7.4, debtEquity: 0.34, divYield: 3.1, epsGrowth: 6.4, fcfYield: 6.2 }
    };
    if (presets[s]) return { ...presets[s], price: lastPrice, source: 'Profil (Estimat)', isEstimatedFund: true };

    let seed = seedFromSymbol(s);
    const r = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    return {
      name: s,
      sector: 'Bolagsanalys',
      price: lastPrice,
      pe: +(10 + r() * 26).toFixed(1),
      pb: +(1.2 + r() * 8.5).toFixed(1),
      ps: +(0.8 + r() * 9.0).toFixed(1),
      roe: +(6 + r() * 24).toFixed(1),
      roic: +(5 + r() * 19).toFixed(1),
      grossMargin: +(20 + r() * 45).toFixed(1),
      netMargin: +(4 + r() * 20).toFixed(1),
      debtEquity: +(0.15 + r() * 1.4).toFixed(2),
      divYield: +(0.2 + r() * 5.2).toFixed(1),
      epsGrowth: +(-2 + r() * 24).toFixed(1),
      fcfYield: +(1.5 + r() * 7.5).toFixed(1),
      source: 'Estimat',
      isEstimatedFund: true
    };
  }

  async function fetchJsonWithTimeout(url, timeoutMs = 5500) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchViaProxies(targetUrl) {
    const proxies = [
      (u) => `https://api.allorigins.win/raw?url=${encodeURIComponent(u)}`,
      (u) => `https://corsproxy.io/?url=${encodeURIComponent(u)}`,
      (u) => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(u)}`
    ];
    let lastErr = null;
    for (const makeUrl of proxies) {
      try {
        return await fetchJsonWithTimeout(makeUrl(targetUrl), 5500);
      } catch (e) {
        lastErr = e;
      }
    }
    throw lastErr || new Error('Alla öppna proxy-källor svarade inte');
  }

  async function fetchLiveYahoo(symbol) {
    const clean = symbol.trim().toUpperCase();
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(clean)}?range=2y&interval=1d`;
    const json = await fetchViaProxies(url);
    const result = json?.chart?.result?.[0];
    if (!result || !result.timestamp) throw new Error('Ingen prisdata i svaret');
    const q = result.indicators?.quote?.[0];
    if (!q || !Array.isArray(q.close)) throw new Error('Saknar stängningskurser');
    const meta = result.meta || {};
    const rows = [];
    for (let i = 0; i < result.timestamp.length; i++) {
      if (q.close[i] == null || !isFinite(q.close[i])) continue;
      rows.push({
        date: new Date(result.timestamp[i] * 1000).toISOString().slice(0, 10),
        open: +(q.open?.[i] ?? q.close[i]).toFixed(2),
        high: +(q.high?.[i] ?? q.close[i]).toFixed(2),
        low: +(q.low?.[i] ?? q.close[i]).toFixed(2),
        close: +q.close[i].toFixed(2),
        volume: q.volume?.[i] ?? 0
      });
    }
    if (rows.length < 20) throw new Error('För få historiska datapunkter');

    const lastClose = rows[rows.length - 1].close;
    const base = generateDefaultFundamentals(clean, lastClose);
    const fund = {
      ...base,
      name: meta.shortName || meta.longName || base.name,
      price: isFinite(meta.regularMarketPrice) ? meta.regularMarketPrice : lastClose,
      source: 'Live Kurser + Est. Nyckeltal',
      isEstimatedFund: true
    };
    return { rows, fund, isLive: true };
  }

  const NAME_TO_TICKER = {
    'APPLE': 'AAPL',
    'MICROSOFT': 'MSFT',
    'NVIDIA': 'NVDA',
    'TESLA': 'TSLA',
    'AMAZON': 'AMZN',
    'ALPHABET': 'GOOGL',
    'GOOGLE': 'GOOGL',
    'VOLVO': 'VOLV-B.ST',
    'ERICSSON': 'ERIC-B.ST',
    'HM': 'HM-B.ST',
    'H&M': 'HM-B.ST',
    'ATLAS COPCO': 'ATCO-A.ST',
    'INVESTOR': 'INVE-B.ST',
    'SAAB': 'SAAB-B.ST'
  };

  function resolveTickerQuery(query) {
    const q = (query || '').trim().toUpperCase();
    if (NAME_TO_TICKER[q]) return NAME_TO_TICKER[q];
    for (const [k, v] of Object.entries(NAME_TO_TICKER)) {
      if (q.includes(k) && !q.includes('.')) return v;
    }
    return q.replace(/\s+/g, '');
  }

  async function autoFetchStock(query) {
    const clean = resolveTickerQuery(query);
    try {
      return await fetchLiveYahoo(clean);
    } catch (err) {
      const rows = generateDemoData(clean);
      const last = rows[rows.length - 1].close;
      return {
        rows,
        fund: { ...generateDefaultFundamentals(clean, last), source: 'Simulerad (Fallback)', isEstimatedFund: true },
        isLive: false,
        error: err.message
      };
    }
  }

  function calcGrahamNumber(eps, bvps) {
    const e = Number(eps);
    const b = Number(bvps);
    if (!isFinite(e) || !isFinite(b) || e <= 0 || b <= 0) {
      return { graham: 0, valid: false };
    }
    const graham = Math.sqrt(22.5 * e * b);
    return { graham: +graham.toFixed(2), valid: isFinite(graham) };
  }

  function buildDefaultFScoreCriteria(f) {
    const roe = Number(f.roe ?? 12);
    const roic = Number(f.roic ?? 10);
    const de = Number(f.debtEquity ?? 0.8);
    const growth = Number(f.epsGrowth ?? 5);
    const netM = Number(f.netMargin ?? 8);
    return {
      roaPos: roe > 0,
      ocfPos: netM > 0 || roe > 5,
      roaImprove: roic >= 10,
      accrual: netM >= 6,
      ltDebtDec: de <= 1.2,
      currRatioInc: de <= 1.5,
      noNewShares: true,
      gmImprove: (f.grossMargin ?? 25) >= 25,
      atImprove: growth >= 3
    };
  }

  function calcPiotroskiFScore(criteria) {
    const keys = [
      'roaPos', 'ocfPos', 'roaImprove', 'accrual',
      'ltDebtDec', 'currRatioInc', 'noNewShares', 'gmImprove', 'atImprove'
    ];
    let score = 0;
    const details = {};
    for (const k of keys) {
      const ok = Boolean(criteria && criteria[k]);
      details[k] = ok;
      if (ok) score += 1;
    }
    return { score, max: 9, details };
  }

  function enrichFundamentalsWithModels(symbol, fund, lastPrice, rows = []) {
    const p = Number(lastPrice || fund.price || 100);
    const pe = Number(fund.pe > 0 ? fund.pe : 18);
    const pb = Number(fund.pb > 0 ? fund.pb : 2.5);
    const roe = Number(fund.roe ?? 14);
    const roic = Number(fund.roic ?? 12);
    const de = Number(fund.debtEquity ?? 0.7);
    const divYield = Number(fund.divYield ?? 2.0);
    const epsGrowth = Number(fund.epsGrowth ?? 8.0);
    const grossMargin = Number(fund.grossMargin ?? 30.0);
    const netMargin = Number(fund.netMargin ?? 10.0);
    const fcfYield = Number(fund.fcfYield ?? 4.5);

    const eps = (isFinite(Number(fund.eps)) && Number(fund.eps) > 0)
      ? +Number(fund.eps).toFixed(2)
      : (pe > 0 ? +(p / pe).toFixed(2) : +(p * 0.05).toFixed(2));

    const bvps = (isFinite(Number(fund.bvps)) && Number(fund.bvps) > 0)
      ? +Number(fund.bvps).toFixed(2)
      : (pb > 0 ? +(p / pb).toFixed(2) : +(p * 0.4).toFixed(2));

    const grahamRes = calcGrahamNumber(eps, bvps);
    const fscoreCriteria = fund.fscoreCriteria || buildDefaultFScoreCriteria({
      ...fund, roe, roic, debtEquity: de, epsGrowth, grossMargin, netMargin
    });
    const fscoreRes = calcPiotroskiFScore(fscoreCriteria);

    const earningsYield = pe > 0 ? +(100 / pe).toFixed(1) : 0;
    const magicScore = Math.max(0, Math.min(100, Math.round(roic * 2.2 + earningsYield * 2.0)));

    let buffetScore = 40;
    if (roe >= 15) buffetScore += 18; else if (roe >= 10) buffetScore += 10;
    if (roic >= 12) buffetScore += 18; else if (roic >= 8) buffetScore += 9;
    if (de <= 0.8) buffetScore += 12; else if (de <= 1.3) buffetScore += 6;
    if (netMargin >= 12) buffetScore += 12; else if (netMargin >= 7) buffetScore += 6;
    buffetScore = Math.max(0, Math.min(100, buffetScore));

    const pegApprox = epsGrowth > 0 ? +(pe / epsGrowth).toFixed(2) : 99;
    let lynchScore = 45;
    if (pegApprox > 0 && pegApprox <= 1.2) lynchScore += 25;
    else if (pegApprox <= 1.8) lynchScore += 14;
    if (epsGrowth >= 8 && epsGrowth <= 28) lynchScore += 15;
    if (de <= 1.0) lynchScore += 15;
    lynchScore = Math.max(0, Math.min(100, lynchScore));

    let divScore = 35;
    if (divYield >= 4.0) divScore += 25; else if (divYield >= 2.0) divScore += 15; else if (divYield >= 0.8) divScore += 8;
    if (epsGrowth >= 5) divScore += 20; else if (epsGrowth >= 0) divScore += 10;
    if (de <= 1.0) divScore += 20; else if (de <= 1.6) divScore += 10;
    divScore = Math.max(0, Math.min(100, divScore));

    let fcfScore = 40;
    if (fcfYield >= 6.0) fcfScore += 25; else if (fcfYield >= 3.5) fcfScore += 15; else if (fcfYield >= 1.5) fcfScore += 8;
    if (netMargin >= 12) fcfScore += 20; else if (netMargin >= 6) fcfScore += 10;
    if (grossMargin >= 35) fcfScore += 15;
    fcfScore = Math.max(0, Math.min(100, fcfScore));

    let trendScore = 50;
    let trendLabel = 'Neutral trend';
    if (Array.isArray(rows) && rows.length >= 20) {
      const closes = rows.map(r => r.close);
      const s200Arr = sma(closes, Math.min(200, closes.length));
      const s200 = s200Arr[s200Arr.length - 1];
      const rArr = rsi(closes, 14);
      const lastRsi = rArr[rArr.length - 1] ?? 50;
      const above200 = s200 !== null ? p >= s200 : true;
      trendScore = (above200 ? 65 : 30) + (lastRsi >= 45 && lastRsi <= 70 ? 20 : 5);
      trendScore = Math.max(0, Math.min(100, trendScore));
      trendLabel = `${above200 ? 'Över SMA200' : 'Under SMA200'} • RSI ${lastRsi.toFixed(1)}`;
    }

    const refPrice = (isFinite(Number(fund.price)) && Number(fund.price) > 0 && Math.abs(Number(fund.price) - p) / Math.max(p, 1) > 0.4)
      ? Number(fund.price)
      : (p > 0 ? p : Number(fund.price) || 0);
    const grahamMarginPct = (grahamRes.valid && refPrice > 0)
      ? +(((grahamRes.graham - refPrice) / refPrice) * 100).toFixed(1)
      : null;
    const grahamScore = grahamMarginPct === null
      ? 50
      : grahamMarginPct >= 0
        ? Math.max(50, Math.min(100, Math.round(50 + 50 * (1 - Math.exp(-grahamMarginPct / 45)))))
        : Math.max(0, Math.min(49, Math.round(50 + grahamMarginPct)));

    return {
      ...fund,
      price: p,
      pe,
      pb,
      roe,
      roic,
      debtEquity: de,
      divYield,
      epsGrowth,
      grossMargin,
      netMargin,
      fcfYield,
      eps,
      bvps,
      grahamNumber: grahamRes.valid ? grahamRes.graham : null,
      grahamMarginPct,
      fscoreCriteria,
      fscore: fscoreRes.score,
      evEbitda: +(Math.max(4.5, pe * 0.72 + de * 2.1)).toFixed(1),
      payoutRatio: Math.min(95, Math.max(0, +(divYield * (pe / 100) * 100).toFixed(1))),
      fcfConversion: +(Math.min(160, Math.max(35, fcfYield * 18 + netMargin * 1.4))).toFixed(0),
      philosophies: {
        graham: {
          title: 'Benjamin Graham (Value & Margin of Safety)',
          score: grahamScore,
          summary: grahamRes.valid
            ? `Graham Number: ${grahamRes.graham.toFixed(2)} vs kurs ${refPrice.toFixed(2)} (${grahamMarginPct >= 0 ? '+' : ''}${grahamMarginPct}%)`
            : 'Saknar positiv EPS/BVPS för Graham Number'
        },
        piotroski: {
          title: 'Joseph Piotroski (F-Score 0–9)',
          score: Math.round((fscoreRes.score / 9) * 100),
          summary: `F-Score: ${fscoreRes.score} / 9 kriterier uppfyllda`
        },
        buffett: {
          title: 'Warren Buffett (Vallgrav & Kvalitet)',
          score: buffetScore,
          summary: `ROIC ${roic.toFixed(1)}%, ROE ${roe.toFixed(1)}%, D/E ${de.toFixed(2)}`
        },
        greenblatt: {
          title: 'Joel Greenblatt (Magic Formula)',
          score: magicScore,
          summary: `ROIC ${roic.toFixed(1)}% & Earnings Yield ~${earningsYield.toFixed(1)}%`
        },
        lynch: {
          title: 'Peter Lynch (GARP / Tillväxt till rimligt pris)',
          score: lynchScore,
          summary: `EPS-tillväxt ${epsGrowth.toFixed(1)}% (PEG ~${pegApprox <= 20 ? pegApprox.toFixed(2) : '–'})`
        },
        dividend: {
          title: 'Utdelning & Tillväxt (Dividend Growth)',
          score: divScore,
          summary: `Direktavk. ${divYield.toFixed(1)}%, EPS-tillv. ${epsGrowth.toFixed(1)}%, D/E ${de.toFixed(2)}`
        },
        fcf: {
          title: 'Kassaflöde & FCF Yield',
          score: fcfScore,
          summary: `FCF Yield ${fcfYield.toFixed(1)}%, Nettomarginal ${netMargin.toFixed(1)}%`
        },
        momentum: {
          title: 'Trend & Momentum',
          score: trendScore,
          summary: trendLabel
        }
      }
    };
  }

  function calcIntrinsicDCF(eps, growthPct, discountPct, terminalPct, years = 5) {
    let pv = 0;
    let curEps = Number(eps) || 0;
    const g = (Number(growthPct) || 0) / 100;
    const r = Math.max(0.02, (Number(discountPct) || 9.5) / 100);
    const t = (Number(terminalPct) || 2.5) / 100;
    for (let y = 1; y <= years; y++) {
      curEps = curEps * (1 + g);
      pv += curEps / Math.pow(1 + r, y);
    }
    const denom = Math.max(0.015, r - t);
    const terminalVal = (curEps * (1 + t)) / denom;
    const pvTerminal = terminalVal / Math.pow(1 + r, years);
    return pv + pvTerminal;
  }

  function calcFundamentalScore(f) {
    let score = 50;
    if (f.pe > 0 && f.pe < 18) score += 10; else if (f.pe > 35) score -= 8;
    if (f.roe >= 15) score += 12; else if (f.roe < 8) score -= 8;
    if (f.roic >= 12) score += 10;
    if (f.netMargin >= 12) score += 8;
    if (f.debtEquity <= 0.8) score += 10; else if (f.debtEquity > 1.8) score -= 10;
    if (f.fcfYield >= 4) score += 8;
    if (f.epsGrowth >= 8) score += 8;
    return Math.max(0, Math.min(100, Math.round(score)));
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

    const years = Math.max(0.1, equity.length / 252);
    const cagrPct = (Math.pow(Math.max(0.01, equity[equity.length - 1].value / initialCapital), 1 / years) - 1) * 100;
    const calmar = maxDDPct > 0 ? cagrPct / maxDDPct : 0;

    let curWin = 0, curLoss = 0, maxWinStreak = 0, maxLossStreak = 0;
    for (const t of sells) {
      if (t.pnlPct > 0) {
        curWin++; curLoss = 0;
        if (curWin > maxWinStreak) maxWinStreak = curWin;
      } else {
        curLoss++; curWin = 0;
        if (curLoss > maxLossStreak) maxLossStreak = curLoss;
      }
    }
    const avgR = sells.length ? sells.reduce((acc, t) => acc + (t.pnlPct / 2.0), 0) / sells.length : 0;
    return { sharpe, sortino, calmar, maxWinStreak, maxLossStreak, avgR };
  }

  function backtest(rows, strategy, initialCapital = 100000, customRule = null, splitRatio = 1.0, opts = {}) {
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

    const feePct = Math.max(0, Number(opts.feePct) || 0) / 100;
    const slipPct = Math.max(0, Number(opts.slipPct) || 0) / 100;
    const slPct = Math.max(0, Number(opts.stopLossPct) || 0);
    const tpPct = Math.max(0, Number(opts.takeProfitPct) || 0);

    let cash = initialCapital, shares = 0, entryPrice = 0, peak = initialCapital, maxDD = 0;
    const equity = [], drawdown = [], trades = [];

    for (let i = 0; i < subRows.length; i++) {
      let sig = evalSignalAt(closes, eFast, eSlow, sma20, sma50, smaFilter, r, m, strategy, i, customRule);
      if (shares > 0 && entryPrice > 0) {
        const curMovePct = ((closes[i] - entryPrice) / entryPrice) * 100;
        if ((slPct > 0 && curMovePct <= -slPct) || (tpPct > 0 && curMovePct >= tpPct)) {
          sig = 'SELL';
        }
      }

      if (sig === 'BUY' && shares === 0 && cash > 0) {
        const fillPrice = closes[i] * (1 + slipPct);
        const netCash = cash * (1 - feePct);
        shares = netCash / fillPrice;
        entryPrice = fillPrice;
        cash = 0;
        trades.push({ date: subRows[i].date, side: 'BUY', price: +fillPrice.toFixed(2), pnlPct: 0 });
      } else if (sig === 'SELL' && shares > 0) {
        const fillPrice = closes[i] * (1 - slipPct);
        const grossValue = shares * fillPrice;
        const value = grossValue * (1 - feePct);
        const pnlPct = ((fillPrice - entryPrice) / entryPrice) * 100 - feePct * 200;
        cash = value;
        shares = 0;
        entryPrice = 0;
        trades.push({ date: subRows[i].date, side: 'SELL', price: +fillPrice.toFixed(2), pnlPct });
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
      equity, drawdown, trades, totalReturn, maxDD, winRate,
      tradeCount: sells.length, finalValue: equity[equity.length - 1].value, ...metrics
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

  function scanWatchlist(watchlistMap, fundMap, alertCfg) {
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

      const f = fundMap[symbol] || generateDefaultFundamentals(symbol, last);
      const fScore = calcFundamentalScore(f);

      let alertHit = false;
      if (alertCfg && alertCfg.enabled) {
        if (alertCfg.type === 'rsi_lt' && lastRsi !== null && lastRsi < alertCfg.val) alertHit = true;
        if (alertCfg.type === 'rsi_gt' && lastRsi !== null && lastRsi > alertCfg.val) alertHit = true;
        if (alertCfg.type === 'above_sma200' && s200 !== null && last > s200) alertHit = true;
        if (alertCfg.type === 'below_sma200' && s200 !== null && last < s200) alertHit = true;
      }

      return {
        symbol, price: last, chgPct: chg, rsi: lastRsi,
        aboveSma200: s200 !== null ? last >= s200 : null,
        signal: finalSig, pe: f.pe, roe: f.roe, fScore, alertHit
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

  function calcDividendProjection(capital, yieldPct, growthPct, drip = true, years = 10) {
    const out = [];
    let sharesValue = Math.max(0, capital);
    let curYield = Math.max(0, yieldPct) / 100;
    const g = growthPct / 100;
    for (let y = 1; y <= years; y++) {
      if (y > 1) curYield = curYield * (1 + g);
      const payout = sharesValue * curYield;
      if (drip) sharesValue += payout;
      out.push({
        date: `År ${y}`,
        value: +payout.toFixed(2),
        portfolioValue: +sharesValue.toFixed(2)
      });
    }
    return out;
  }

  function calcTechnicalExtras(rows) {
    if (!Array.isArray(rows) || !rows.length) {
      return {
        vwap: null, obvLast: 0, rvol: 1.0,
        support: null, resistance: null, high52w: null, low52w: null
      };
    }
    const closes = rows.map(r => r.close);
    const vols = rows.map(r => Number(r.volume) || 0);

    const win = rows.slice(-60);
    let pvSum = 0, vSum = 0;
    for (const r of win) {
      const typical = (r.high + r.low + r.close) / 3;
      const vol = Number(r.volume) || 0;
      pvSum += typical * vol;
      vSum += vol;
    }
    const vwap = vSum > 0 ? +(pvSum / vSum).toFixed(2) : +(closes[closes.length - 1]).toFixed(2);

    let obv = 0;
    for (let i = 1; i < closes.length; i++) {
      if (closes[i] > closes[i - 1]) obv += vols[i];
      else if (closes[i] < closes[i - 1]) obv -= vols[i];
    }

    const lastVol = vols[vols.length - 1] || 0;
    const prev20 = vols.slice(-21, -1);
    const avg20 = prev20.length ? prev20.reduce((a, b) => a + b, 0) / prev20.length : lastVol;
    const rvol = avg20 > 0 ? +(lastVol / avg20).toFixed(2) : 1.0;

    const yr = rows.slice(-252);
    const high52w = +Math.max(...yr.map(r => r.high)).toFixed(2);
    const low52w = +Math.min(...yr.map(r => r.low)).toFixed(2);
    const recent20 = rows.slice(-20);
    const support = +Math.min(...recent20.map(r => r.low)).toFixed(2);
    const resistance = +Math.max(...recent20.map(r => r.high)).toFixed(2);

    return { vwap, obvLast: Math.round(obv), rvol, support, resistance, high52w, low52w };
  }

  function calcGlennSandstromScore(enrichedFund) {
    if (!enrichedFund) return { score: 50, count: 0 };
    const scores = [];
    if (enrichedFund.philosophies && typeof enrichedFund.philosophies === 'object') {
      for (const p of Object.values(enrichedFund.philosophies)) {
        if (typeof p.score === 'number' && isFinite(p.score)) {
          scores.push(p.score);
        }
      }
    }
    if (typeof enrichedFund.fscore === 'number' && isFinite(enrichedFund.fscore)) {
      scores.push(Math.round((enrichedFund.fscore / 9) * 100));
    }
    const baseFundScore = calcFundamentalScore(enrichedFund);
    if (typeof baseFundScore === 'number' && isFinite(baseFundScore)) {
      scores.push(baseFundScore);
    }
    const avg = scores.length
      ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
      : 50;
    return {
      score: Math.max(0, Math.min(100, avg)),
      count: scores.length
    };
  }

  return {
    sma, ema, rsi, macd, bollinger, atr, calcTechnicalExtras, calcGlennSandstromScore,
    calcGrahamNumber, buildDefaultFScoreCriteria, calcPiotroskiFScore, enrichFundamentalsWithModels,
    generateDemoData, generateDefaultFundamentals, resolveTickerQuery, autoFetchStock, parseCSV,
    calcIntrinsicDCF, calcFundamentalScore, calcDividendProjection,
    backtest, monthlyHeatmap, scanWatchlist, correlationMatrix
  };
})();
