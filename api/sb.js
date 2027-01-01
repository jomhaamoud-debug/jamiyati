export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  const u = new URL(req.url, 'http://localhost');
  const p = u.searchParams.get('path') || '';
  u.searchParams.delete('path');
  const qs = u.searchParams.toString();
  const rawPath = '/' + p + (qs ? '?' + qs : '');

  const host = ['xpnhbwebdrscxlrgav', '.supabase.co'].join('');
  const targetUrl = `https://${host}${rawPath}`;

  const headers = { ...req.headers };
  delete headers.host;
  delete headers['content-length'];

  const fetchOptions = {
    method: req.method,
    headers,
  };

  if (req.method !== 'GET' && req.method !== 'HEAD' && req.body) {
    fetchOptions.body = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
  }

  const response = await fetch(targetUrl, fetchOptions);
  const text = await response.text();
  res.status(response.status).send(text);
}
