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
// Step 1: price comes from the DATABASE (never from the browser), then a Razorpay order is created.
r.post('/payment/create-order', auth, wrap(async (req, res) => {
  const items = await cartOf(req.user._id); if (!items.length) throw bad('Your cart is empty');
  const lines = items.map(i => ({ product: i.product._id, seller: i.product.seller, name: i.product.name, image: i.product.image, price: i.product.price, qty: i.qty }));
  const total = lines.reduce((a, l) => a + l.price * l.qty, 0);
  const o = await rzp().orders.create({ amount: Math.round(total * 100), currency: 'INR', receipt: 'rcpt_' + Date.now() });
  await Order.create({ user: req.user._id, items: lines, total, razorpayOrderId: o.id, status: 'pending' });
  res.json({ orderId: o.id, amount: o.amount, key: process.env.RAZORPAY_KEY_ID });
}));
// Step 2: verify HMAC-SHA256(order_id|payment_id) with our secret. A faked "success" can't produce this signature.
r.post('/payment/verify', auth, wrap(async (req, res) => {
  const { razorpay_order_id: oid, razorpay_payment_id: pid, razorpay_signature: sig } = req.body;
  const expected = crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET).update(oid + '|' + pid).digest('hex');
  const ok = sig && sig.length === expected.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  if (!ok) throw bad('Payment signature mismatch', 400);
  const o = await Order.findOneAndUpdate({ razorpayOrderId: oid, user: req.user._id, status: 'pending' }, { status: 'paid', paymentId: pid }, { new: true });
  if (!o) throw bad('Order not found or already processed', 404);
  await Cart.deleteOne({ user: req.user._id }); res.json(o);
}));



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
