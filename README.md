# CUTSYNC — Separate Portal Frontend Demo

## Pages
- `index.html` — customer booking and tracking only
- `barber.html` — separate barber workspace (demo PIN: `2468`)
- `admin.html` — separate admin dashboard (demo PIN: `2468`)

## Run locally
Use VS Code Live Server or any local HTTP server. Do not open the files with `file://`; the PWA service worker requires HTTP/HTTPS.

## Mobile notifications
1. Open the customer or barber page over HTTPS (or localhost for development).
2. Tap **Enable notifications** and allow browser permission.
3. Booking confirmation and barber actions can show browser notifications. Turn reminders are scheduled while the page is running.
4. Install the site from the browser menu to use the PWA shell.

**Important limitations:** This is still a frontend-only demo. Data is stored in browser localStorage and does not sync between different phones. The demo PIN is visible in JavaScript and is NOT secure authentication. Notifications while the browser/page is fully closed require a real backend, Web Push subscription storage, VAPID keys and server-side push jobs. Production must use server-side role authentication, PHP/MySQL APIs, and real-time updates (e.g. polling/WebSocket).
