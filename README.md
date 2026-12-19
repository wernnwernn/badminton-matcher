# Badminton Matcher

ระบบจัดคิวก๊วนแบดมินตันอัตโนมัติ (Monorepo: Backend + Frontend)

## โครงสร้างโปรเจกต์
- `badminton-matcher-backend/` — Express + TypeScript + SSE (In-memory TTL 12 ชม., สูงสุด 10 ห้อง, ไม่ใช้ DB)
- `badminton-matcher-frontend/` — React + Vite + TypeScript + Tailwind CSS

## การรันในเครื่อง (Development)
```bash
npm install
npm run install:all
npm run dev
```
- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:3001`

## การ Deploy แบบตัวเดียวจบ (Render / Railway / VPS)
Backend จะเสิร์ฟหน้าเว็บจาก `badminton-matcher-frontend/dist` ให้โดยอัตโนมัติบนพอร์ตเดียว

- **Build Command:**
  ```bash
  npm run install:all && npm run build
  ```
- **Start Command:**
  ```bash
  npm start
  ```

### Environment Variables (Backend — Optional)
ดูตัวอย่างใน `badminton-matcher-backend/.env.example`:
- `PORT` (default `3001`)
- `ROOM_TTL_HOURS` (default `12`)
- `MAX_ACTIVE_ROOMS` (default `10`)
- `CORS_ORIGIN` (default `*`)
