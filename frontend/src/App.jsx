import { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { BrowserRouter, Routes, Route, NavLink, Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { api } from './api';

/* ============ GLOBAL STATE: user, cart, wishlist, toast ============ */
const Ctx = createContext(); const useApp = () => useContext(Ctx);
function Provider({ children }) {
  const [user, setUser] = useState(null), [ready, setReady] = useState(false), [cart, setCart] = useState([]), [wish, setWish] = useState([]), [toast, setToast] = useState('');
  const say = m => { setToast(m); setTimeout(() => setToast(''), 2600); };
  const refresh = useCallback(async () => { const [c, w] = await Promise.all([api('/cart'), api('/wishlist')]); setCart(c); setWish(w); }, []);
  useEffect(() => { (localStorage.token ? api('/auth/me').then(d => setUser(d.user)).catch(() => localStorage.removeItem('token')) : Promise.resolve()).finally(() => setReady(true)); }, []);
  useEffect(() => { user ? refresh().catch(() => {}) : (setCart([]), setWish([])); }, [user, refresh]);
  const login = d => { localStorage.token = d.token; setUser(d.user); };
  const logout = () => { localStorage.removeItem('token'); setUser(null); };
  const setQty = async (id, qty) => setCart(await api('/cart', { method: 'PUT', body: { productId: id, qty } }));
  const toggleWish = async id => setWish(await api('/wishlist/' + id, { method: 'POST' }));
  return <Ctx.Provider value={{ user, ready, cart, wish, login, logout, say, setQty, toggleWish, refresh }}>{children}{toast && <div className="toast">{toast}</div>}</Ctx.Provider>;
}

/* ============ 3D: mouse-reactive tilt used on every page ============ */
function Tilt({ children, className = '', max = 9 }) {
  const r = useRef();
  const move = e => { const b = r.current.getBoundingClientRect(), x = (e.clientX - b.left) / b.width - .5, y = (e.clientY - b.top) / b.height - .5;
    r.current.style.setProperty('--mx', (x + .5) * 100 + '%'); r.current.style.setProperty('--my', (y + .5) * 100 + '%');
    r.current.style.transform = `perspective(900px) rotateX(${-y * max}deg) rotateY(${x * max}deg)`; };
  return <div ref={r} className={'tilt ' + className} onMouseMove={move} onMouseLeave={() => (r.current.style.transform = '')}>{children}</div>;
}
const Cube = () => <div className="scene"><div className="cube">{['f', 'b', 'r', 'l', 't', 'u'].map(k => <i key={k} className={'face ' + k} />)}</div></div>;
const EMO = { Electronics: '🎧', Fashion: '👟', Home: '🪴', Beauty: '💄', Sports: '🏀', Gaming: '🎮' };
const Showcase = ({ items }) => <div className="showcase">{items.map((p, i) => <div key={p._id} className={'float f' + i}><img src={p.image} alt="" /><span>{p.name}</span><b>{inr(p.price)}</b></div>)}</div>;
const Page = ({ title, sub, children }) => <main className="page"><Tilt className="head" max={4}><h1>{title}</h1>{sub && <p>{sub}</p>}</Tilt>{children}</main>;
const inr = n => '₹' + Number(n).toLocaleString('en-IN');

/* Route guard = convenience only. The REAL protection is the role middleware on the API. */
const Guard = ({ roles, children }) => { const { user, ready } = useApp(); if (!ready) return null; if (!user) return <Navigate to="/login" />; return !roles || roles.includes(user.role) ? children : <Navigate to="/" />; };

/* ============ NAV (adapts by role) ============ */
function Nav() {
  const { user, cart, logout } = useApp(); const count = cart.reduce((a, i) => a + i.qty, 0);
  return <nav><Link to="/" className="logo">◆ Prism</Link><div>
    <NavLink to="/">Shop</NavLink>
    {user && <><NavLink to="/wishlist">Wishlist</NavLink><NavLink to="/orders">{user.role === 'user' ? 'My orders' : 'Orders'}</NavLink></>}
    {user && ['admin', 'sales'].includes(user.role) && <NavLink to="/product/new">Add product</NavLink>}
    {user?.role === 'admin' && <NavLink to="/admin">Admin</NavLink>}
    {user && <NavLink to="/cart" className="cartlink">Cart<b>{count}</b></NavLink>}
    {user ? <button className="ghost" onClick={logout}>{user.name} · {user.role} · Log out</button> : <NavLink to="/login">Log in</NavLink>}
  </div></nav>;
}

/* ============ SHOP: hero + search + filters + 3D product grid ============ */
function Shop() {
  const { user, wish, toggleWish, setQty, say } = useApp(); const [f, setF] = useState({ q: '', category: '', min: '', max: '' }), [d, setD] = useState({ products: [], categories: [] });
  const load = useCallback(() => { const p = new URLSearchParams(Object.entries(f).filter(([, v]) => v)); api('/products?' + p).then(setD).catch(e => say(e.message)); }, [f]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);
  const del = async id => { if (!confirm('Delete this product?')) return; try { await api('/products/' + id, { method: 'DELETE' }); load(); } catch (e) { say(e.message); } };
  const add = async p => { if (!user) return say('Log in to add items'); await setQty(p._id, 1); say('Added to cart'); };
  const set = k => e => setF({ ...f, [k]: e.target.value });
  return <main className="page">
    <section className="hero"><div><h1>Things worth holding.</h1><p>Browse independent sellers, save favourites, check out in seconds.</p>
      <div className="cta"><a href="#shop" className="btn">Shop now</a>{!user && <Link to="/register" className="btn alt">Create account</Link>}</div></div><Showcase items={d.products.slice(0, 3)} /></section>
    <div className="marquee"><div>{[...Array(2)].map((_, k) => <span key={k}>✦ Free shipping over ₹999 ✦ Secure Razorpay checkout ✦ Independent sellers ✦ New drops every week </span>)}</div></div>
    <div className="chips" id="shop">{['', ...d.categories].map(c => <button key={c} className={'chip' + (f.category === c ? ' on' : '')} onClick={() => setF({ ...f, category: c })}>{c ? (EMO[c] || '🛍️') + ' ' + c : '✨ All'}</button>)}</div>
    <div className="filters"><input placeholder="Search products" value={f.q} onChange={set('q')} />
      <select value={f.category} onChange={set('category')}><option value="">All categories</option>{d.categories.map(c => <option key={c}>{c}</option>)}</select>
      <input type="number" placeholder="Min ₹" value={f.min} onChange={set('min')} /><input type="number" placeholder="Max ₹" value={f.max} onChange={set('max')} /></div>
    {!d.products.length && <p className="empty">No products match. Clear a filter to see more.</p>}
    <div className="grid">{d.products.map(p => <Tilt key={p._id} className="card">
      <img src={p.image} alt={p.name} />
      {user && <button className={'heart' + (wish.some(w => w._id === p._id) ? ' on' : '')} onClick={() => toggleWish(p._id)} aria-label="Toggle wishlist">♥</button>}
      <div className="info"><span className="cat">{p.category}</span><h3>{p.name}</h3><div className="row"><b>{inr(p.price)}</b><button onClick={() => add(p)}>Add to cart</button></div>
        {user && (user.role === 'admin' || p.seller === user._id) && <div className="row small"><Link to={`/product/${p._id}/edit`}>Edit</Link><button className="link" onClick={() => del(p._id)}>Delete</button></div>}</div></Tilt>)}</div></main>;
}

/* ============ AUTH ============ */
function Auth({ mode }) {
  const { login, say } = useApp(), nav = useNavigate(), [v, setV] = useState({ name: '', email: '', password: '' }), reg = mode === 'register';
  const submit = async e => { e.preventDefault(); try { login(await api('/auth/' + mode, { method: 'POST', body: v })); nav('/'); } catch (x) { say(x.message); } };
  return <Page title={reg ? 'Create your account' : 'Welcome back'} sub={reg ? 'New accounts start as shoppers.' : 'Demo: user@example.com / Password@123'}>
    <Tilt className="panel narrow"><form onSubmit={submit}>
      {reg && <input placeholder="Full name" value={v.name} onChange={e => setV({ ...v, name: e.target.value })} required />}
      <input type="email" placeholder="Email" value={v.email} onChange={e => setV({ ...v, email: e.target.value })} required />
      <input type="password" placeholder="Password (6+ characters)" value={v.password} onChange={e => setV({ ...v, password: e.target.value })} required />
      <button>{reg ? 'Create account' : 'Log in'}</button></form>
      <p className="muted">{reg ? <>Have an account? <Link to="/login">Log in</Link></> : <>New here? <Link to="/register">Create an account</Link></>}</p></Tilt></Page>;
}

/* ============ CART + RAZORPAY CHECKOUT ============ */
const loadRzp = () => new Promise(ok => { if (window.Razorpay) return ok(); const s = document.createElement('script'); s.src = 'https://checkout.razorpay.com/v1/checkout.js'; s.onload = ok; document.body.append(s); });
function Cart() {
  const { cart, setQty, user, say, refresh } = useApp(), nav = useNavigate(), total = cart.reduce((a, i) => a + i.product.price * i.qty, 0);
  const pay = async () => { try {
    const o = await api('/payment/create-order', { method: 'POST' }); await loadRzp();   // 1) server creates the order
    new window.Razorpay({ key: o.key, amount: o.amount, currency: 'INR', order_id: o.orderId, name: 'Prism Shop', prefill: { name: user.name, email: user.email }, theme: { color: '#7c5cff' },
      handler: async r => { try { await api('/payment/verify', { method: 'POST', body: r }); await refresh(); say('Payment verified. Order placed!'); nav('/orders'); } catch (e) { say(e.message); } } }).open(); // 2) server verifies signature
  } catch (e) { say(e.message); } };
  return <Page title="Your cart" sub={cart.length ? `${cart.length} item type(s)` : 'Nothing here yet'}>
    {!cart.length ? <p className="empty">Your cart is empty. <Link to="/">Find something you like</Link>.</p> :
      <div className="two"><div className="stack">{cart.map(i => <Tilt key={i.product._id} className="panel line" max={5}><img src={i.product.image} /><div><h3>{i.product.name}</h3><span className="muted">{inr(i.product.price)}</span></div>
        <div className="qty"><button onClick={() => setQty(i.product._id, i.qty - 1)}>−</button><b>{i.qty}</b><button onClick={() => setQty(i.product._id, i.qty + 1)}>+</button></div>
        <button className="link" onClick={() => setQty(i.product._id, 0)}>Remove</button></Tilt>)}</div>
        <Tilt className="panel sum"><h3>Order total</h3><h2>{inr(total)}</h2><button onClick={pay}>Pay with Razorpay</button><p className="muted">Test mode: card 4111 1111 1111 1111, any future date, any CVV.</p></Tilt></div>}</Page>;
}

function Wishlist() {
  const { wish, toggleWish, setQty, say } = useApp();
  return <Page title="Wishlist" sub="Saved for later">{!wish.length ? <p className="empty">No favourites yet. Tap the heart on any product.</p> :
    <div className="grid">{wish.map(p => <Tilt key={p._id} className="card"><img src={p.image} /><div className="info"><h3>{p.name}</h3><div className="row"><b>{inr(p.price)}</b>
      <button onClick={async () => { await setQty(p._id, 1); say('Added to cart'); }}>Add to cart</button></div><button className="link" onClick={() => toggleWish(p._id)}>Remove</button></div></Tilt>)}</div>}</Page>;
}

/* ============ ORDERS (User: own · Sales: containing their products · Admin: all + status control) ============ */
function Orders() {
  const { user, say } = useApp(), [o, setO] = useState([]), load = () => api('/orders').then(setO).catch(e => say(e.message));
  useEffect(() => { load(); }, []);
  const status = async (id, s) => { try { await api('/orders/' + id, { method: 'PATCH', body: { status: s } }); load(); } catch (e) { say(e.message); } };
  return <Page title={user.role === 'user' ? 'Order history' : user.role === 'sales' ? 'Orders for your products' : 'All orders'}>
    {!o.length && <p className="empty">No orders yet.</p>}
    <div className="stack">{o.map(x => <Tilt key={x._id} className="panel" max={4}><div className="row"><b>{new Date(x.createdAt).toLocaleString()}</b><span className={'pill ' + x.status}>{x.status}</span></div>
      {user.role !== 'user' && <p className="muted">Buyer: {x.user?.name} ({x.user?.email})</p>}
      {x.items.map((i, k) => <div key={k} className="mini"><img src={i.image} /><span>{i.name} × {i.qty}</span><b>{inr(i.price * i.qty)}</b></div>)}
      <div className="row"><b>Total {inr(x.total)}</b>{user.role === 'admin' && <select value={x.status} onChange={e => status(x._id, e.target.value)}>{['paid', 'shipped', 'delivered'].map(s => <option key={s}>{s}</option>)}</select>}</div></Tilt>)}</div></Page>;
}

/* ============ ADMIN: stats + user/role management ============ */
function Admin() {
  const { say, user } = useApp(), [s, setS] = useState({}), [u, setU] = useState([]);
  const load = () => Promise.all([api('/stats'), api('/users')]).then(([a, b]) => { setS(a); setU(b); }).catch(e => say(e.message));
  useEffect(() => { load(); }, []);
  const change = async (id, role) => { try { await api(`/users/${id}/role`, { method: 'PATCH', body: { role } }); say('Role updated'); load(); } catch (e) { say(e.message); } };
  return <Page title="Admin dashboard" sub="Sales and people at a glance">
    <div className="stats">{[['Total sales', inr(s.totalSales || 0)], ['Orders', s.totalOrders], ['Products', s.products], ['Users', s.users]].map(([k, v]) => <Tilt key={k} className="panel stat"><span className="muted">{k}</span><h2>{v ?? '–'}</h2></Tilt>)}</div>
    <Tilt className="panel" max={2}><h3>Users and roles</h3>{u.map(x => <div key={x._id} className="row ur"><span>{x.name}<small className="muted"> {x.email}</small></span>
      <select value={x.role} disabled={x._id === user._id} onChange={e => change(x._id, e.target.value)}>{['user', 'sales', 'admin'].map(r => <option key={r}>{r}</option>)}</select></div>)}</Tilt></Page>;
}

/* ============ PRODUCT FORM (create/edit, multipart -> Cloudinary via API) ============ */
function ProductForm() {
  const { id } = useParams(), nav = useNavigate(), { say } = useApp(), [v, setV] = useState({ name: '', description: '', category: '', price: '' }), [file, setFile] = useState(null);
  useEffect(() => { id && api('/products/' + id).then(p => setV({ name: p.name, description: p.description || '', category: p.category, price: p.price })); }, [id]);
  const submit = async e => { e.preventDefault(); const fd = new FormData(); Object.entries(v).forEach(([k, x]) => fd.append(k, x)); file && fd.append('image', file);
    try { await api(id ? '/products/' + id : '/products', { method: id ? 'PUT' : 'POST', body: fd }); say('Saved'); nav('/'); } catch (x) { say(x.message); } };
  return <Page title={id ? 'Edit product' : 'Add a product'} sub="Images upload to Cloudinary; we store only the link."><Tilt className="panel narrow"><form onSubmit={submit}>
    <input placeholder="Name" value={v.name} onChange={e => setV({ ...v, name: e.target.value })} required />
    <input placeholder="Category (e.g. Electronics)" value={v.category} onChange={e => setV({ ...v, category: e.target.value })} required />
    <input type="number" min="0" placeholder="Price in ₹" value={v.price} onChange={e => setV({ ...v, price: e.target.value })} required />
    <textarea rows="3" placeholder="Description" value={v.description} onChange={e => setV({ ...v, description: e.target.value })} />
    <input type="file" accept="image/*" onChange={e => setFile(e.target.files[0])} required={!id} /><button>{id ? 'Save changes' : 'Publish product'}</button></form></Tilt></Page>;
}

export default function App() {
  return <BrowserRouter><Provider><Nav /><Routes>
    <Route path="/" element={<Shop />} /><Route path="/login" element={<Auth mode="login" />} /><Route path="/register" element={<Auth mode="register" />} />
    <Route path="/cart" element={<Guard><Cart /></Guard>} /><Route path="/wishlist" element={<Guard><Wishlist /></Guard>} /><Route path="/orders" element={<Guard><Orders /></Guard>} />
    <Route path="/admin" element={<Guard roles={['admin']}><Admin /></Guard>} />
    <Route path="/product/new" element={<Guard roles={['admin', 'sales']}><ProductForm /></Guard>} /><Route path="/product/:id/edit" element={<Guard roles={['admin', 'sales']}><ProductForm /></Guard>} />
    <Route path="*" element={<Navigate to="/" />} /></Routes></Provider></BrowserRouter>;
}
