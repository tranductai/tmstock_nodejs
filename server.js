// server.js — lấy giá cổ phiếu từ DChart của VNDIRECT

const express = require('express');
const cors = require('cors');

const app = express();
// Cho phép frontend Netlify và máy dev truy cập
app.use(cors({
  origin: ['https://tmstock.netlify.app', 'http://localhost:4005']
}));

const PORT = process.env.PORT || 3000;
const DCHART_URL = 'https://dchart-api.vndirect.com.vn/dchart/history';

// --- Lấy giá phiên gần nhất của một mã ---
async function fetchHistory(symbol) {
  const now = Math.floor(Date.now() / 1000);
  const from = now - 30 * 86400; // 30 ngày, để luôn có phiên trước kể cả sau cuối tuần hoặc nghỉ Tết
  const url = `${DCHART_URL}?symbol=${encodeURIComponent(symbol)}&resolution=D&from=${from}&to=${now}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  if (json.s !== 'ok' || !json.t?.length) return null;
  const i = json.t.length - 1;
  return {
    code: symbol,
    close: json.c[i],
    reference: json.c[i - 1] ?? json.o[i],
    open: json.o[i],
    high: json.h[i],
    low: json.l[i],
    volume: json.v[i],
    date: new Date(json.t[i] * 1000).toISOString()
  };
}

// --- REST endpoint ---
app.get('/api/stocks', async (req, res) => {
  const symbols = String(req.query.symbols || '')
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);

  const results = {};
  let failed = 0;
  await Promise.all(symbols.map(async (s) => {
    try {
      const data = await fetchHistory(s);
      if (data) results[s] = data;
    } catch (err) {
      failed++;
      console.error(`[DChart] ${s}:`, err.message);
    }
  }));

  // Lỗi toàn bộ thì báo lỗi, để frontend hiện thông báo thay vì danh sách trống
  if (failed > 0 && failed === symbols.length) {
    return res.status(502).json({ error: 'Không lấy được giá từ VNDIRECT' });
  }
  res.json({ data: results });
});

app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
