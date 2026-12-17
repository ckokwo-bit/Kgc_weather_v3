# Security Summary

**Reviewed scope:** 22 files (`server.ts`, `server/weatherEngine.ts`, `.env.example`, `kgc-weather-frontend/admin.html`, `settings.html`, `profile.html`, `chat.html`, `help.html`, `maintenance.html`, `kgc-weather-frontend/css/components.css`, and frontend JS modules `storage.js`, `i18n.js`, `api.js`, `auth.js`, `components/navbar.js`, `components/footer.js`, `pages/landing.js`, `pages/admin.js`, `pages/settings.js`, `pages/profile.js`, `pages/chat.js`, `pages/planner.js`, `pages/rewards.js`, `pages/missions.js`, `pages/wheel.js`).  
**Dependency audit:** `bun audit` checked 261 packages with **0 vulnerabilities found**.

| Issue | Severity | Resolution | Location |
| --- | --- | --- | --- |
| Hardcoded passwords & predictable JWT secret fallback | Critical | Removed literal credentials and secret fallbacks; switched to `scrypt` + 16-byte random salt + `timingSafeEqual`, ephemeral CSPRNG JWT fallback when `JWT_SECRET` is unset, 12h JWT `exp`, and env-configured / first-run claimable admin setup | `server.ts`, `.env.example` |
| Publicly exposed admin route & admin JS bundle | High | Blocked `/admin.html`, `/admin`, `/js/pages/admin.js`, and legacy `/yk-admin-dashboard*` with `404`; moved admin portal behind `ADMIN_PREFIX` with server-gated login/claim HTML and `ADMIN`-only asset delivery | `server.ts`, `kgc-weather-frontend/admin.html`, `kgc-weather-frontend/js/pages/admin.js`, `kgc-weather-frontend/js/components/navbar.js` |
| Session tokens stored in `localStorage` without CSRF checks | High | Migrated sessions to `HttpOnly` cookies (`Secure; SameSite=None; Partitioned` on HTTPS, `SameSite=Lax` on local HTTP) with `Origin`/`Referer` and `X-Requested-With: KGCWeather` CSRF enforcement | `server.ts`, `kgc-weather-frontend/js/api.js`, `kgc-weather-frontend/js/auth.js` |
| Client-trusted gamification rewards & no brute-force protection | High | Enforced server-authoritative mission definitions and `crypto.randomInt` wheel outcomes; added 5-attempt / 15-minute IP rate limiting and audit logging (`adminLogs`) | `server.ts`, `kgc-weather-frontend/js/pages/wheel.js` |
| Stored/DOM XSS vectors in dynamic HTML rendering | Medium | Added centralized `window.escapeHtml` and escaped dynamic user, city, log, announcement, planner, and conversation values before `innerHTML` insertion | `kgc-weather-frontend/js/storage.js`, `kgc-weather-frontend/js/components/navbar.js`, `kgc-weather-frontend/js/pages/*.js` |
| Missing security headers, scanner filtering, sensitive file blocking & inactive maintenance toggle | Medium | Added CSP, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, disabled `X-Powered-By`, blocked `.env`/`.ts`/`.db`/source paths (`404`), blocked scanner UAs (`403`), and enforced `maintenance_mode` HTTP `503` middleware | `server.ts` |

### Safeguards Verified
- Public `/auth/register` always assigns the `FREE` role and never returns `admin_path`.
- Role changes invalidate older JWTs on the next request (`decoded.role !== user.account_type`).
- Cross-origin `POST`/`PUT`/`DELETE` requests and cookie-authenticated requests lacking `X-Requested-With: KGCWeather` are rejected (`403`).
- `bun audit`, `node --check`, `tsc --noEmit`, and Vite production build all pass cleanly.

## PoC Verification

Live HTTP verification was executed against the running Express server (`http://127.0.0.1:3000`):
1. **Hidden Admin & Sensitive Files:** Requests to `/admin.html`, `/admin`, `/js/pages/admin.js`, `/yk-admin-dashboard`, `/.env`, `/server.ts`, and `/package.json` returned `404`. Unauthenticated `GET` on `ADMIN_PREFIX` served only the login/first-run claim gate without loading admin scripts, and `GET ${ADMIN_PREFIX}/api/overview` returned `401`.
2. **Privilege Escalation & RBAC:** `POST /auth/register` with `account_type: "ADMIN"` created a `FREE` account without `admin_path` and set an `HttpOnly` `kgc_session` cookie. Using that `FREE` session on `ADMIN_PREFIX` returned `404` on the page/script and `403` on `${ADMIN_PREFIX}/api/overview`.
3. **CSRF & Tampered Gamification:** Cross-origin `POST` (`Origin: https://evil.example`) and requests missing `X-Requested-With: KGCWeather` returned `403`. `POST /api/gamification/claim` with tampered `xp: 99999, coins: 99999` awarded only the server-defined `+15 XP` / `+5 Coins` for `m_weather`.
4. **Rate Limiting & Audit Logs:** 5 failed `POST ${ADMIN_PREFIX}/api/login` attempts triggered `429` on the 6th attempt and logged a rate-limit event in `adminLogs`.
5. **Maintenance Mode & Headers:** Enabling `maintenance_mode: true` via authenticated `PUT ${ADMIN_PREFIX}/api/settings` returned `503` on `/dashboard.html` and `/api/weather` while preserving `200` on `ADMIN_PREFIX` routes; disabling it restored `200`. Security headers (`CSP`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`) were present and `X-Powered-By` was absent.
