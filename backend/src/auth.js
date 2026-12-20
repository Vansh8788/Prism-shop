// Security layer: `auth` verifies the JWT and loads the user FROM THE DB (so role changes apply instantly);
// `role(...)` blocks any request whose role isn't allowed -> 403, regardless of what the UI shows.
const jwt = require('jsonwebtoken'); const { User } = require('./models');
exports.sign = u => jwt.sign({ id: u._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
exports.auth = async (req, res, next) => {
  try {
    const t = (req.headers.authorization || '').replace('Bearer ', '');
    req.user = await User.findById(jwt.verify(t, process.env.JWT_SECRET).id);
    if (!req.user) throw 0; next();
  } catch { res.status(401).json({ error: 'Please log in to continue' }); }
};
exports.role = (...allowed) => (req, res, next) =>
  allowed.includes(req.user.role) ? next() : res.status(403).json({ error: `Your role (${req.user.role}) cannot do this` });
