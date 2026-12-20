# Prism Shop: Role-Based E-Commerce Platform

**Stack:** React 18 + Vite + React Router (frontend, 3D via CSS transforms) · Node.js + Express (backend) · MongoDB + Mongoose (database) · JWT + bcrypt · Cloudinary · Razorpay (test) · Render + Vercel.

## Project structure
```
backend/   server.js · src/models.js (schema) · src/auth.js (JWT + role guards) · src/routes.js (all API) · src/seed.js
frontend/  src/App.jsx (pages, state, 3D components) · src/api.js · src/style.css
```

## Setup
1. **MongoDB:** create a free Atlas cluster, copy its connection string.
2. **Cloudinary:** free account, copy cloud name, API key, API secret from the dashboard.
3. **Razorpay:** dashboard in *Test Mode*, then Settings > API Keys.
4. Backend:
   ```bash
   cd backend && cp .env.example .env   # fill values
   npm install && npm run seed && npm run dev
   ```
5. Frontend:
   ```bash
   cd frontend && cp .env.example .env
   npm install && npm run dev            # http://localhost:5173
   ```

## Environment variables
`backend/.env.example`: PORT, MONGO_URI, JWT_SECRET, CLIENT_URL, CLOUDINARY_*, RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET. `frontend/.env.example`: VITE_API_URL.

## Test credentials (after `npm run seed`)
| Role | Email | Password |
|---|---|---|
| Admin | admin@example.com | Password@123 |
| Sales Person | sales@example.com | Password@123 |
| User | user@example.com | Password@123 |

Razorpay test card: `4111 1111 1111 1111`, any future expiry, any CVV, OTP `1234` if asked.

## How it works (overview)
**Request flow:** React calls the API with `Authorization: Bearer <JWT>` → `auth` middleware verifies the token and loads the user from the DB → `role(...)` middleware allows or rejects → route handler runs. Hiding a button in React is cosmetic; the API returns **403** for anything the role may not do.

| Feature | What / How / Limits |
|---|---|
| Authentication | Register/login; passwords hashed with bcrypt (10 rounds); JWT valid 7 days. Public sign-up always creates `user`; only an admin can promote. |
| Role-based access | `role('admin','sales')` on product writes, `role('admin')` on users/stats. Sales ownership checked in `own()` by comparing `product.seller` to the logged-in user. |
| Product CRUD + Cloudinary | Multer keeps the upload in memory and streams it to Cloudinary; only `secure_url` + `public_id` are saved. Old images are deleted on replace/delete. |
| Search & filters | `GET /api/products?q=&category=&min=&max=` (regex-escaped keyword, category, price range). Debounced in UI. |
| Wishlist | One toggle endpoint; heart icon on cards, dedicated page. |
| Cart | One document per user; quantity set endpoint (0 removes); navbar badge shows total quantity. |
| Razorpay | `create-order`: server prices the cart from DB (browser can't change amounts), creates a Razorpay order and a `pending` Order. `verify`: recomputes HMAC-SHA256(`order_id|payment_id`) with the secret, compares in constant time, then marks the order `paid` and clears the cart. |
| Orders & dashboards | `GET /orders` is role-aware: user = own, sales = orders containing their items (filtered to their lines), admin = all + status updates. Admin dashboard shows total sales, orders, products, users, and a role editor. |
| 3D UI | Mouse-tilt (`perspective` + `rotateX/Y`) on cards, panels and headers; rotating CSS cube hero; respects `prefers-reduced-motion`. |

Known limitations: no webhooks (verification is client-callback + signature), no pagination, no stock tracking, shipping address not collected.

## Deploy
**Render (backend):** New Web Service → repo → Root `backend` → Build `npm install` → Start `npm start` → add all backend env vars (set `CLIENT_URL` to your Vercel URL).
**Vercel (frontend):** Import repo → Root `frontend` → env `VITE_API_URL=<Render URL>` → Deploy. `vercel.json` handles SPA routing.

## Git workflow
Suggested commits: setup, schema, auth, RBAC, product CRUD, Cloudinary, listing UI, cart/wishlist, Razorpay, orders/dashboards, deploy, README. Build the 3D UI on `feature/ui-3d` and merge via Pull Request.

## Screenshots
_Add 2–3 screenshots here._   **Live URLs:** Frontend: _add_ · Backend: _add_
