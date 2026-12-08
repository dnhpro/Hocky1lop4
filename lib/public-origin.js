function trustedOrigin(value) {
 if (!value?.trim()) return null;
 try {
  const url = new URL(value.trim());
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) return null;
  if (url.username || url.password || url.pathname !== '/' || url.search || url.hash) return null;
  return url.origin;
 } catch {
  return null;
 }
}

export function publicOrigin(headers, env = process.env) {
 const configured = trustedOrigin(env.PUBLIC_URL);
 if (configured) return configured;

 const deployment = env.VERCEL_ENV === 'preview'
  ? [env.VERCEL_BRANCH_URL, env.VERCEL_URL, env.VERCEL_PROJECT_PRODUCTION_URL]
  : [env.VERCEL_PROJECT_PRODUCTION_URL, env.VERCEL_URL, env.VERCEL_BRANCH_URL];
 const vercel = deployment.map(host => host ? trustedOrigin('https://' + host) : null).filter(Boolean);
 const allowed = (env.PUBLIC_ALLOWED_ORIGINS || '').split(',').map(trustedOrigin).filter(Boolean);
 const origins = [...vercel, ...allowed];
 const host = String(headers['x-forwarded-host'] || headers.host || '').trim().toLowerCase();
 return origins.find(origin => new URL(origin).host === host) || origins[0] || null;
}
