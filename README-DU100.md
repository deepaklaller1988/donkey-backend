# DU-100 hardened Express backend export

**Intended git branch:** `cursor/du100-api-hardening-prefs` on `donk.back-end` (repo not accessible to cloud agent — deploy from this tree).

**Baseline:** legacy `donk.back-end-master.zip` + Project store hardened patterns.

## Changes vs legacy zip

| Area | Behavior |
|------|----------|
| `GET/PUT /user/prefs` | JWT required; `locale` + `showContinueWatchingOnHome` |
| `/bookmark`, `/mediaprogress` | `accessControl` + `getAuthUserId` only |
| `POST /user/update-userdetail` | JWT; ignores body `userId` |
| `GET /user/get-users` | Removed |
| CORS | `CORS_ORIGINS` comma-separated allowlist |
| JWT | `JWT_SECRET` from env (min 16 chars) |
| Reset email | `FRONTEND_RESET_URL` or `ADMIN_URL` → `/auth/reset-password?token=` |
| Mail | SMTP via `EMAIL_*` env only |

## Migrations (manual — not run by agents)

Run on staging first:

- `src/migrations/20251103120000-add-user-prefs.js`
- SQL reference: Project store `docs/migrations/20251103-user-prefs.sql`

## Local build

```bash
npm ci
npm run build
npx sequelize db:migrate
```

## Rebuild contract

- Pagination: `{ success, data: Row[], count }` for bookmark/mediaprogress lists
- Prefs: `{ success, data: { locale, showContinueWatchingOnHome } }`
- Enable rebuild remote prefs: `NEXT_PUBLIC_ENABLE_USER_PREFS_API=true`
