// Run: npm run seed -> creates accounts + 18 sample products (illustrated with generated SVG art, no external images)
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const mongoose = require('mongoose'), bcrypt = require('bcryptjs'); const { User, Product } = require('./models');
const art = (e, a, b) => 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='600' height='600'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='${a}'/><stop offset='1' stop-color='${b}'/></linearGradient></defs><rect width='600' height='600' fill='url(#g)'/><circle cx='470' cy='130' r='120' fill='#fff' opacity='.14'/><circle cx='110' cy='510' r='170' fill='#fff' opacity='.1'/><text x='300' y='370' font-size='240' text-anchor='middle'>${e}</text></svg>`);
const P = [
 ['Nova Wireless Headphones','Electronics',3999,'🎧','#6a5cff','#2ee6c5'],['Pixel Smartwatch','Electronics',5499,'⌚','#ff6a88','#ff99ac'],['Aero Speaker Mini','Electronics',2199,'🔊','#1fa2ff','#12d8fa'],['Snap Action Camera','Electronics',7999,'📷','#8e2de2','#4a00e0'],
 ['Aero Running Sneakers','Fashion',2499,'👟','#f7971e','#ffd200'],['Terra Backpack','Fashion',1799,'🎒','#11998e','#38ef7d'],['Sol Sunglasses','Fashion',1299,'🕶️','#fc4a1a','#f7b733'],['Drift Denim Jacket','Fashion',3299,'🧥','#396afc','#2948ff'],
 ['Zen Desk Lamp','Home',1299,'💡','#f6d365','#fda085'],['Brew Coffee Maker','Home',2999,'☕','#7f5539','#b08968'],['Fern Plant Pot Set','Home',899,'🪴','#56ab2f','#a8e063'],['Cloud Cushion Pair','Home',1099,'🛋️','#b993d6','#8ca6db'],
 ['Glow Lipstick Trio','Beauty',999,'💄','#ee0979','#ff6a00'],['Calm Skincare Kit','Beauty',2399,'🧴','#fbc2eb','#a6c1ee'],['Pro Hair Dryer','Beauty',2799,'💇','#ff9a9e','#fad0c4'],
 ['Slam Basketball','Sports',1199,'🏀','#ff512f','#dd2476'],['Flex Yoga Mat','Sports',1499,'🧘','#43cea2','#185a9d'],['Pulse Gaming Controller','Gaming',3499,'🎮','#232526','#6a5cff']];
(async () => {
  await mongoose.connect(process.env.MONGO_URI); await Promise.all([User.deleteMany(), Product.deleteMany()]);
  const adminHash = await bcrypt.hash('Vansh1234', 10), h = await bcrypt.hash('Password@123', 10);
  const [admin, sales] = await User.create([
    { name: 'Vansh Malhotra', email: 'vansh@example.com', password: adminHash, role: 'admin' },
    { name: 'Sam Seller', email: 'sales@example.com', password: h, role: 'sales' },
    { name: 'Uma User', email: 'user@example.com', password: h, role: 'user' }]);
  await Product.create(P.map(([name, category, price, e, a, b], i) => ({ name, category, price, description: `${name}: designed to look good and last.`, image: art(e, a, b), seller: i % 3 === 0 ? admin._id : sales._id })));
  console.log('Seeded. Admin: vansh@example.com / Vansh1234'); process.exit();
})();
