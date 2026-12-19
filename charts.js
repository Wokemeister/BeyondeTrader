// Beyonde Trader Pro - Canvas Charts (Price/Candles/BB/EMA/Markers, MACD, Equity A/B, Drawdown, DCF Comparison)

const Charts = (() => {
  function prepCanvas(canvas) {
    const rect = canvas.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(300, Math.floor(rect.width * dpr));
    canvas.height = Math.max(120, Math.floor(rect.height * dpr));
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w: rect.width, h: rect.height };
  }

  function drawGrid(ctx, pad, w, h, minV, maxV, steps = 5) {
    ctx.strokeStyle = 'rgba(147, 166, 200, 0.14)';
    ctx.fillStyle = '#9cb0d4';
    ctx.font = '11px Inter, sans-serif';
    ctx.lineWidth = 1;
    const plotH = h - pad.top - pad.bottom;
    for (let i = 0; i <= steps; i++) {
      const y = pad.top + (plotH / steps) * i;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(w - pad.right, y);
      ctx.stroke();
      const val = maxV - ((maxV - minV) / steps) * i;
      ctx.fillText(val.toFixed(1), 6, y + 4);
    }
  }

  function drawPriceChart(canvas, rows, mode = 'line', showBB = true, markers = [], showEMA = false) {
    if (!canvas || !rows.length) return;
    const { ctx, w, h } = prepCanvas(canvas);
    ctx.clearRect(0, 0, w, h);

    const view = rows.slice(-120);
    const pad = { top: 20, right: 16, bottom: 26, left: 58 };
    const volH = mode === 'candles' ? 52 : 0;
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom - volH;

    const closes = view.map(r => r.close);
    const bb = Engine.bollinger(closes, 20, 2);

    let minV = Infinity, maxV = -Infinity, maxVol = 1;
    view.forEach((r, idx) => {
      minV = Math.min(minV, mode === 'candles' ? r.low : r.close);
      maxV = Math.max(maxV, mode === 'candles' ? r.high : r.close);
      if (showBB && bb.lower[idx] !== null) minV = Math.min(minV, bb.lower[idx]);
      if (showBB && bb.upper[idx] !== null) maxV = Math.max(maxV, bb.upper[idx]);
      if (r.volume > maxVol) maxVol = r.volume;
    });
    const margin = (maxV - minV) * 0.08 || 1;
    minV -= margin; maxV += margin;

    const xOf = (i) => pad.left + (i / Math.max(1, view.length - 1)) * plotW;
    const yOf = (v) => pad.top + (1 - (v - minV) / (maxV - minV)) * plotH;

    drawGrid(ctx, { ...pad, bottom: pad.bottom + volH }, w, h, minV, maxV, 5);

    if (showBB) {
      ctx.save();
      ctx.strokeStyle = 'rgba(168, 85, 247, 0.55)';
      ctx.lineWidth = 1.1;
      ctx.setLineDash([3, 3]);
      ['upper', 'lower'].forEach(bandKey => {
        ctx.beginPath();
        let started = false;
        bb[bandKey].forEach((val, i) => {
          if (val === null) return;
          const px = xOf(i), py = yOf(val);
          if (!started) { ctx.moveTo(px, py); started = true; } else ctx.lineTo(px, py);
        });
        ctx.stroke();
      });
      ctx.restore();
    }

    if (mode === 'line') {
      const grad = ctx.createLinearGradient(0, pad.top, 0, pad.top + plotH);
      grad.addColorStop(0, 'rgba(0, 229, 160, 0.28)');
      grad.addColorStop(1, 'rgba(0, 229, 160, 0.0)');
      ctx.beginPath();
      view.forEach((r, i) => {
        const x = xOf(i), y = yOf(r.close);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = '#00e5a0';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.lineTo(xOf(view.length - 1), pad.top + plotH);
      ctx.lineTo(xOf(0), pad.top + plotH);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
    } else {
      const step = plotW / view.length;
      const cw = Math.max(2, step * 0.62);
      const volTop = pad.top + plotH + 6;
      view.forEach((r, i) => {
        const x = pad.left + i * step + step * 0.5;
        const up = r.close >= r.open;
        const color = up ? '#00e5a0' : '#ff4d6d';

        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, yOf(r.high));
        ctx.lineTo(x, yOf(r.low));
        ctx.stroke();

        const yOpen = yOf(r.open), yClose = yOf(r.close);
        ctx.fillStyle = color;
        ctx.fillRect(x - cw / 2, Math.min(yOpen, yClose), cw, Math.max(1.5, Math.abs(yClose - yOpen)));

        const bh = (r.volume / maxVol) * (volH - 6);
        ctx.fillStyle = up ? 'rgba(0, 229, 160, 0.35)' : 'rgba(255, 77, 109, 0.35)';
        ctx.fillRect(x - cw / 2, volTop + (volH - 6 - bh), cw, bh);
      });
    }

    const sma20 = Engine.sma(closes, 20);
    ctx.beginPath();
    let started = false;
    sma20.forEach((v, i) => {
      if (v === null) return;
      const x = xOf(i), y = yOf(v);
      if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.setLineDash([]);

    if (showEMA) {
      const ema20 = Engine.ema(closes, 20);
      const ema50 = Engine.ema(closes, 50);
      [[ema20, '#f59e0b'], [ema50, '#a855f7']].forEach(([arr, color]) => {
        ctx.beginPath();
        let st = false;
        arr.forEach((v, i) => {
          if (v === null) return;
          const x = xOf(i), y = yOf(v);
          if (!st) { ctx.moveTo(x, y); st = true; } else ctx.lineTo(x, y);
        });
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      });
    }

    if (Array.isArray(markers)) {
      markers.forEach(m => {
        const localIdx = view.findIndex(r => r.date === m.date);
        if (localIdx === -1) return;
        const mx = xOf(localIdx);
        const my = yOf(m.price);
        ctx.beginPath();
        if (m.side === 'BUY') {
          ctx.fillStyle = '#00e5a0';
          ctx.moveTo(mx, my + 4); ctx.lineTo(mx - 5, my + 13); ctx.lineTo(mx + 5, my + 13);
        } else {
          ctx.fillStyle = '#ff4d6d';
          ctx.moveTo(mx, my - 4); ctx.lineTo(mx - 5, my - 13); ctx.lineTo(mx + 5, my - 13);
        }
        ctx.closePath();
        ctx.fill();
      });
    }

    ctx.fillStyle = '#9cb0d4';
    ctx.font = '10px Inter, sans-serif';
    [0, Math.floor(view.length / 2), view.length - 1].forEach(idx => {
      if (!view[idx]) return;
      ctx.fillText(view[idx].date, Math.min(w - 72, Math.max(pad.left, xOf(idx) - 24)), h - 8);
    });
  }

  function drawMacdChart(canvas, rows) {
    if (!canvas || !rows.length) return;
    const { ctx, w, h } = prepCanvas(canvas);
    ctx.clearRect(0, 0, w, h);

    const view = rows.slice(-120);
    const closes = view.map(r => r.close);
    const m = Engine.macd(closes, 12, 26, 9);
    const pad = { top: 20, right: 16, bottom: 20, left: 58 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;

    let minV = 0, maxV = 0;
    for (let i = 0; i < view.length; i++) {
      [m.line[i], m.signal[i], m.hist[i]].forEach(v => {
        if (v !== null) {
          minV = Math.min(minV, v);
          maxV = Math.max(maxV, v);
        }
      });
    }
    const margin = (maxV - minV) * 0.12 || 1;
    minV -= margin; maxV += margin;

    drawGrid(ctx, pad, w, h, minV, maxV, 3);
    const xOf = (i) => pad.left + (i / Math.max(1, view.length - 1)) * plotW;
    const yOf = (v) => pad.top + (1 - (v - minV) / (maxV - minV)) * plotH;
    const yZero = yOf(0);

    const step = plotW / Math.max(1, view.length);
    const bw = Math.max(1.5, step * 0.55);
    m.hist.forEach((v, i) => {
      if (v === null) return;
      const x = xOf(i);
      const y = yOf(v);
      ctx.fillStyle = v >= 0 ? 'rgba(0, 229, 160, 0.45)' : 'rgba(255, 77, 109, 0.45)';
      ctx.fillRect(x - bw / 2, Math.min(y, yZero), bw, Math.max(1, Math.abs(y - yZero)));
    });

    [[m.line, '#38bdf8', 'MACD'], [m.signal, '#f59e0b', 'Signal']].forEach(([arr, color]) => {
      ctx.beginPath();
      let started = false;
      arr.forEach((v, i) => {
        if (v === null) return;
        const x = xOf(i), y = yOf(v);
        if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    });

    ctx.font = '11px Inter, sans-serif';
    ctx.fillStyle = '#38bdf8';
    ctx.fillText('MACD (12,26)', pad.left + 6, 13);
    ctx.fillStyle = '#f59e0b';
    ctx.fillText('Signal (9)', pad.left + 96, 13);
  }

  function drawLineSeries(canvas, seriesList) {
    if (!canvas || !seriesList.length || !seriesList[0].data.length) return;
    const { ctx, w, h } = prepCanvas(canvas);
    ctx.clearRect(0, 0, w, h);

    const pad = { top: 22, right: 16, bottom: 26, left: 66 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;

    let minV = Infinity, maxV = -Infinity, maxLen = 0;
    seriesList.forEach(s => {
      maxLen = Math.max(maxLen, s.data.length);
      s.data.forEach(pt => {
        minV = Math.min(minV, pt.value);
        maxV = Math.max(maxV, pt.value);
      });
    });
    const margin = (maxV - minV) * 0.08 || 1;
    minV -= margin; maxV += margin;

    drawGrid(ctx, pad, w, h, minV, maxV, 4);

    const xOf = (i) => pad.left + (i / Math.max(1, maxLen - 1)) * plotW;
    const yOf = (v) => pad.top + (1 - (v - minV) / (maxV - minV)) * plotH;

    seriesList.forEach(s => {
      ctx.beginPath();
      s.data.forEach((pt, i) => {
        const x = xOf(i), y = yOf(pt.value);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width || 2;
      ctx.stroke();
    });

    let lx = pad.left + 8;
    ctx.font = '11px Inter, sans-serif';
    seriesList.forEach(s => {
      ctx.fillStyle = s.color;
      ctx.fillRect(lx, 7, 12, 3);
      ctx.fillStyle = '#f1f6ff';
      ctx.fillText(s.label, lx + 16, 12);
      lx += ctx.measureText(s.label).width + 32;
    });
  }

  function drawBarCompare(canvas, items) {
    if (!canvas || !items.length) return;
    const { ctx, w, h } = prepCanvas(canvas);
    ctx.clearRect(0, 0, w, h);

    const pad = { top: 24, right: 20, bottom: 32, left: 56 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;
    const maxVal = Math.max(10, ...items.map(x => x.value)) * 1.15;

    drawGrid(ctx, pad, w, h, 0, maxVal, 4);

    const slotW = plotW / items.length;
    const barW = Math.min(72, slotW * 0.48);

    items.forEach((item, idx) => {
      const cx = pad.left + idx * slotW + slotW / 2;
      const bh = Math.max(2, (item.value / maxVal) * plotH);
      const y = pad.top + plotH - bh;
      ctx.fillStyle = item.color || '#00e5a0';
      ctx.fillRect(cx - barW / 2, y, barW, bh);

      ctx.fillStyle = '#f1f6ff';
      ctx.font = 'bold 11px Inter, sans-serif';
      ctx.fillText(item.value.toFixed(1), cx - 16, y - 6);

      ctx.fillStyle = '#9cb0d4';
      ctx.font = '11px Inter, sans-serif';
      ctx.fillText(item.label, cx - 26, h - 10);
    });
  }

  return { drawPriceChart, drawMacdChart, drawLineSeries, drawBarCompare };
})();
