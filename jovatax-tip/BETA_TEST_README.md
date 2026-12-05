# Jovatax beta test pack — tip source

- Tip branch: cursor/jovatax-beta-test-pack-2022 @ cd550d4
- Includes: plan-gated signature/CRM + Airbnb SPF + IPP/ISOC (reconstructed)
- Constraints: no password reset, no main push, no Beta DDL
- Secrets: .env excluded — use .env.example locally
- Hide-grey: VITE_SHOW_LEGAL_DEV_STATUS=false
- Gates OFF: Peppol / PSD2 / Stripe / CTIF

Run: npm ci && cp .env.example .env && npm run dev
APK debug: npm run cap:android:apk:debug
