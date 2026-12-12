# Web Authentication Manual Testing

Local Web: http://localhost:3000/login  
Local API: http://127.0.0.1:5000/api/v1

Use only named synthetic `.test` accounts and the verified local `grid_v2` database. Never copy secrets into this guide. Manual cases remain Pending until run and evidenced in `AUTH_TESTING.xlsx`.

## Login, session and access

1. Sign in with an active synthetic account using company email and Grid password. Confirm the app opens and the refresh cookie is HttpOnly and SameSite=Lax.
2. Sign out. Confirm the refresh cookie is cleared and the former refresh token cannot be replayed.
3. Leave the app idle past access-token expiry. Use a protected page, then sign out. Confirm refresh renewal or sign-out works without reopening the browser.
4. Deactivate a disposable synthetic account through the Admin UI. Confirm existing API requests and refresh are denied. Restore the account immediately after the check.
5. Open a protected route and API directly without a session. Confirm access is denied. With a custom role, change its grants in a second session and verify the open tab refreshes within 15 seconds or on focus.

## Forgot/reset password

Pending client decision: no reset endpoint or approved delivery channel is configured. Do not test by sending email/SMS or exposing reset tokens until the client approves the provider and delivery setup. Then test generic request responses, one-time expiry, password update, session revocation, and token replay rejection.

## Automated checks

- Backend: `cd backend; npm.cmd test -- --runTestsByPath src/modules/auth/auth.controller.spec.ts`
- Authenticated Field Activity scope: `node docs/testing/run-field-activity-api-checks.cjs` (uses only named local synthetic fixture records; confirm the API login rate-limit window has elapsed first).
