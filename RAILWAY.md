# Deploy Shushrusha

## Railway API

1. Connect the GitHub repository to one Railway service. Use branch `main` and the repository root. Leave build and start commands empty. The Dockerfile includes the Python API, Linux PDF fonts and logo. Keep one replica because sessions and rate limits are in memory.
2. Attach a persistent volume at `/data` for encrypted hourly backups. Without a volume, files disappear on redeployment. Keep a separate portable export and test recovery.
3. Add these service variables in Railway. The app reads Railway's assigned PORT automatically.

| Variable | Value |
| --- | --- |
| DATABASE_URL | Pooled Neon URL from the local project’s .env.local |
| DATABASE_URL_UNPOOLED | Direct URL from the same Neon project and branch |
| PATHLAB_KEY | Existing Neon site key in base64. See below. |
| FRONTEND_ORIGIN | Exact browser origin such as https://your-site.vercel.app with no path |
| SETUP_PASSWORD | For initial enrollment only, a unique random temporary password of 20–256 characters |

On the original Windows workstation, use the Windows account that created the Neon site. Disable clipboard syncing and history before running the helper in PowerShell from the project root.

```powershell
.\copy-neon-key.ps1
```

Paste into PATHLAB_KEY, clear the clipboard and history, and keep a recovery copy in restricted secret storage. Do not regenerate this key for the existing database. The Windows key and database URLs stay outside Git. Use the same Neon branch for both connections. The app uses the shushrusha schema. Stop the local Neon instance before using the hosted site for data entry. The local SQLite app has separate data.

4. Generate a public HTTPS domain for the service. Check `/health` for JSON with ok set to true. The root path returns 404 by design. Health confirms the server started after database initialization. It does not continuously query Neon.

## Next.js frontend

Deploy the `frontend` folder as Next.js on Vercel. Set **RAILWAY_API_ORIGIN** on the frontend to the Railway HTTPS origin, e.g. `https://your-service.up.railway.app`, without /api. Rebuild after changing it. Use the default Next.js build output. Set FRONTEND_ORIGIN on Railway to the matching production frontend origin. The browser uses the same-origin /api proxy with Secure, HttpOnly, SameSite=Strict cookies. Only the configured origin can send browser requests. Direct cross-origin browser access is disabled.

On first setup use master, the administrator's full name and the temporary SETUP_PASSWORD. Complete enrollment with a different password and a six-digit PIN. Remove SETUP_PASSWORD from Railway after enrollment. Existing users sign in with their existing Neon credentials. Redeployment ends current sessions.

## Verification and rollback

Use synthetic data first. Check login, employee setup, catalog verification, fees, order entry, PDF generation and portable backup recovery. Production mode requires clinical verification and configured fees. Original PDF source scans remain local. The hosted service cannot show those private images. Do not use real patient data until the outstanding items in COMPLIANCE.md are resolved.

Run `python backend/test_railway.py` for the local API check. Add `--neon` to use a temporary schema with synthetic accounts. Run `python backend/test_neon.py` for the development order and archive workflow. Both Neon tests need schema creation permissions.

For rollback stop new entries, export and verify a backup, then roll the service back to the previous compatible image or stop it and run npm run start:neon on the original workstation. Preserve the Neon branch and its key. Reconcile any new orders before resuming.
