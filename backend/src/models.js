// Database design (MongoDB/Mongoose): 5 collections, linked by ObjectId references.
const m = require('mongoose'); const { Schema: S } = m; const ref = n => ({ type: S.Types.ObjectId, ref: n });
const User = m.model('User', new S({
  name: String, email: { type: String, unique: true, lowercase: true },
  password: String,                                   // bcrypt hash, never plain text
  role: { type: String, enum: ['admin', 'sales', 'user'], default: 'user' }
}, { timestamps: true }));
const Product = m.model('Product', new S({
  name: String, description: String, price: Number, category: String,
  image: String, imageId: String,                     // Cloudinary URL + public id (no files on our server)
  seller: ref('User')                                 // owner -> drives Sales Person permissions
}, { timestamps: true }));
const Cart = m.model('Cart', new S({ user: { ...ref('User'), unique: true }, items: [{ product: ref('Product'), qty: { type: Number, min: 1 } }] }));
const Wishlist = m.model('Wishlist', new S({ user: { ...ref('User'), unique: true }, products: [ref('Product')] }));
const Order = m.model('Order', new S({
  user: ref('User'),
  items: [{ product: ref('Product'), seller: ref('User'), name: String, image: String, price: Number, qty: Number }], // snapshot at purchase time
  total: Number, razorpayOrderId: String, paymentId: String,
  status: { type: String, enum: ['pending', 'paid', 'shipped', 'delivered'], default: 'pending' }
}, { timestamps: true }));
module.exports = { User, Product, Cart, Wishlist, Order };
