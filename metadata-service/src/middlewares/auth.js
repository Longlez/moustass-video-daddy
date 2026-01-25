const fetch = (...args) => import('node-fetch').then(({default: fetch}) => fetch(...args));

async function requireAuth(req, res, next) {
  const resp = await fetch('http://auth-service:3000/profile', {
    headers: { Cookie: req.headers.cookie || '' }
  });

  if (!resp.ok) return res.status(401).json({ error: 'Non authentifié' });

  const { user } = await resp.json();
  req.user = user;
  next();
}

module.exports = { requireAuth };