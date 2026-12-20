const r = require('express').Router(), multer = require('multer'), bcrypt = require('bcryptjs'), crypto = require('crypto');
const Razorpay = require('razorpay'), cloudinary = require('cloudinary').v2;
const { User, Product, Cart, Wishlist, Order } = require('./models'); const { sign, auth, role } = require('./auth');
cloudinary.config({ cloud_name: process.env.CLOUDINARY_CLOUD_NAME, api_key: process.env.CLOUDINARY_API_KEY, api_secret: process.env.CLOUDINARY_API_SECRET });
const rzp = () => new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID, key_secret: process.env.RAZORPAY_KEY_SECRET });
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5e6 }, fileFilter: (q, f, cb) => cb(null, /^image\//.test(f.mimetype)) });
// Stream the in-memory file straight to Cloudinary; only the returned URL is saved.
const toCloud = buf => new Promise((ok, no) => cloudinary.uploader.upload_stream({ folder: 'prism-shop' }, (e, x) => e ? no(e) : ok(x)).end(buf));
const wrap = f => (q, s, n) => f(q, s, n).catch(e => s.status(e.status || 500).json({ error: e.message }));
const bad = (m, status = 400) => Object.assign(new Error(m), { status });
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const safe = u => ({ _id: u._id, name: u.name, email: u.email, role: u.role });

/* ---------- AUTH ---------- */
r.post('/auth/register', wrap(async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password || password.length < 6) throw bad('Name, email and a 6+ character password are required');
  if (await User.findOne({ email })) throw bad('That email is already registered', 409);
  const u = await User.create({ name, email, password: await bcrypt.hash(password, 10), role: 'user' }); // role is ALWAYS 'user' here
  res.json({ token: sign(u), user: safe(u) });
}));
r.post('/auth/login', wrap(async (req, res) => {
  const u = await User.findOne({ email: (req.body.email || '').toLowerCase() });
  if (!u || !(await bcrypt.compare(req.body.password || '', u.password))) throw bad('Wrong email or password', 401);
  res.json({ token: sign(u), user: safe(u) });
}));
r.get('/auth/me', auth, (req, res) => res.json({ user: safe(req.user) }));

/* ---------- ADMIN: users ---------- */
r.get('/users', auth, role('admin'), wrap(async (q, s) => s.json(await User.find().select('-password').sort('-createdAt'))));
r.patch('/users/:id/role', auth, role('admin'), wrap(async (req, res) => {
  if (!['admin', 'sales', 'user'].includes(req.body.role)) throw bad('Invalid role');
  res.json(await User.findByIdAndUpdate(req.params.id, { role: req.body.role }, { new: true }).select('-password'));
}));

/* ---------- PRODUCTS ---------- */
r.get('/products', wrap(async (req, res) => {           // public: search + filters
  const { q, category, min, max, mine } = req.query, f = {};
  if (q) f.$or = [{ name: new RegExp(esc(q), 'i') }, { description: new RegExp(esc(q), 'i') }];
  if (category) f.category = category;
  if (min || max) f.price = { ...(min && { $gte: +min }), ...(max && { $lte: +max }) };
  res.json({ products: await Product.find(f).sort('-createdAt'), categories: await Product.distinct('category') });
}));
r.get('/products/:id', wrap(async (q, s) => s.json(await Product.findById(q.params.id))));
const own = async req => {                              // ownership rule lives on the server
  const p = await Product.findById(req.params.id); if (!p) throw bad('Product not found', 404);
  if (req.user.role !== 'admin' && String(p.seller) !== String(req.user._id)) throw bad('You can only change your own products', 403);
  return p;
};
const fields = b => { const d = { name: b.name, description: b.description, category: b.category, price: +b.price };
  if (!d.name || !(d.price >= 0) || !d.category) throw bad('Name, category and a valid price are required'); return d; };
r.post('/products', auth, role('admin', 'sales'), upload.single('image'), wrap(async (req, res) => {
  const d = fields(req.body); if (!req.file) throw bad('Please attach an image');
  const img = await toCloud(req.file.buffer);
  res.json(await Product.create({ ...d, image: img.secure_url, imageId: img.public_id, seller: req.user._id }));
}));
r.put('/products/:id', auth, role('admin', 'sales'), upload.single('image'), wrap(async (req, res) => {
  const p = await own(req); Object.assign(p, fields(req.body));
  if (req.file) { const img = await toCloud(req.file.buffer); if (p.imageId) cloudinary.uploader.destroy(p.imageId).catch(() => {}); p.image = img.secure_url; p.imageId = img.public_id; }
  res.json(await p.save());
}));
r.delete('/products/:id', auth, role('admin', 'sales'), wrap(async (req, res) => {
  const p = await own(req); if (p.imageId) cloudinary.uploader.destroy(p.imageId).catch(() => {});
  await p.deleteOne(); res.json({ ok: true });
}));

/* ---------- CART ---------- */
const cartOf = async id => (await Cart.findOne({ user: id }).populate('items.product'))?.items.filter(i => i.product) || [];
r.get('/cart', auth, wrap(async (req, res) => res.json(await cartOf(req.user._id))));
r.put('/cart', auth, wrap(async (req, res) => {          // set quantity; qty 0 removes
  const { productId, qty } = req.body; if (!(await Product.exists({ _id: productId }))) throw bad('Product not found', 404);
  const c = (await Cart.findOne({ user: req.user._id })) || new Cart({ user: req.user._id, items: [] });
  const it = c.items.find(i => String(i.product) === productId);
  if (qty <= 0) c.items = c.items.filter(i => String(i.product) !== productId);
  else if (it) it.qty = Math.min(qty, 20); else c.items.push({ product: productId, qty: Math.min(qty, 20) });
  await c.save(); res.json(await cartOf(req.user._id));
}));

/* ---------- WISHLIST ---------- */
r.get('/wishlist', auth, wrap(async (req, res) => res.json((await Wishlist.findOne({ user: req.user._id }).populate('products'))?.products || [])));
r.post('/wishlist/:id', auth, wrap(async (req, res) => {  // toggle
  const w = (await Wishlist.findOne({ user: req.user._id })) || new Wishlist({ user: req.user._id, products: [] });
  const has = w.products.some(p => String(p) === req.params.id);
  w.products = has ? w.products.filter(p => String(p) !== req.params.id) : [...w.products, req.params.id];
  await w.save(); res.json((await w.populate('products')).products);
}));

/* ---------- RAZORPAY ---------- */
const express = require("express");
const crypto = require("crypto");

const router = express.Router();

// Mock payments are only for local development
router.use((req, res, next) => {
  if (
    process.env.NODE_ENV === "production" ||
    process.env.PAYMENT_MODE !== "mock"
  ) {
    return res.sendStatus(404);
  }

  next();
});

// Create a mock order
router.post("/create-order", (req, res) => {
  const { amount } = req.body;

  if (
    typeof amount !== "number" ||
    !Number.isFinite(amount) ||
    amount <= 0
  ) {
    return res.status(400).json({
      success: false,
      message: "Invalid amount"
    });
  }

  const orderId = `mock_order_${crypto.randomUUID()}`;

  return res.json({
    success: true,
    mock: true,
    order: {
      id: orderId,
      amount,
      currency: "INR"
    }
  });
});

// Simulate payment
router.post("/verify-payment", (req, res) => {
  const { simulateSuccess } = req.body;

  if (typeof simulateSuccess !== "boolean") {
    return res.status(400).json({
      success: false,
      message: "Invalid simulation option"
    });
  }

  return res.json({
    success: simulateSuccess,
    mock: true,
    paymentStatus: simulateSuccess
      ? "mock_success"
      : "mock_failed",
    message: simulateSuccess
      ? "Demo payment successful"
      : "Demo payment failed"
  });
});


/* ---------- ORDERS (same endpoint, role-aware result) ---------- */
r.get('/orders', auth, wrap(async (req, res) => {
  const { _id, role: rl } = req.user, f = { status: { $ne: 'pending' } };
  if (rl === 'user') f.user = _id; if (rl === 'sales') f['items.seller'] = _id;
  let o = await Order.find(f).populate('user', 'name email').sort('-createdAt').lean();
  if (rl === 'sales') o = o.map(x => { x.items = x.items.filter(i => String(i.seller) === String(_id)); x.total = x.items.reduce((a, i) => a + i.price * i.qty, 0); return x; });
  res.json(o);
}));
r.patch('/orders/:id', auth, role('admin'), wrap(async (req, res) => {
  if (!['paid', 'shipped', 'delivered'].includes(req.body.status)) throw bad('Invalid status');
  res.json(await Order.findByIdAndUpdate(req.params.id, { status: req.body.status }, { new: true }));
}));
r.get('/stats', auth, role('admin'), wrap(async (q, s) => {
  const paid = await Order.find({ status: { $ne: 'pending' } });
  s.json({ totalSales: paid.reduce((a, o) => a + o.total, 0), totalOrders: paid.length, products: await Product.countDocuments(), users: await User.countDocuments() });
}));
module.exports = r;
