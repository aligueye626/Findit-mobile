# FindIt — DAUST Campus Lost & Found Mobile Application

FindIt is a cross-platform iOS and Android Lost & Found mobile application built for **DAUST (Dakar American University of Science and Technology)**. It replaces scattered Lost & Found announcements across university chat groups with a centralized, searchable, privacy-respecting campus recovery platform.

---

## Problem Statement

Students and staff at DAUST frequently post lost or found belongings across disconnected messaging groups. Important posts quickly get buried, searching by category or campus location is difficult, and students often end up sharing personal phone numbers publicly just to coordinate returns.

FindIt solves this by providing:
- A structured **Lost & Found catalog** with DAUST campus locations, categories, statuses, and photo attachments.
- A streamlined **Claim-to-Recovery workflow** where students request recovery with one confirmation tap and item publishers approve requests before opening communication.
- **Private 1-to-1 real-time chat** with **opt-in, consent-based phone contact sharing** — private phone numbers are never stored on public listings.
- **Role-based moderation** through a server-protected Administrator Dashboard.

---

## Main Features

1. **Authentication & User Profiles** — Email/password registration, login, password reset, persistent AsyncStorage sessions, automatic token refresh, and declarative protected routes (`<Stack.Protected>`).
2. **Lost & Found Listings** — Publish Lost or Found items quickly with title, category, predefined DAUST campus location, incident date, optional camera/gallery photo, and optional phone-request preference.
3. **Photo Uploads** — Expo camera and media-library picker with preview, replace/remove controls, 5 MB image validation, and free-tier Supabase Storage uploads (`item-images` bucket).
4. **Search & Multi-Filter Browsing** — Search by title (`pg_trgm` indexed) and filter by type (Lost / Found), category, campus location, and status (`ACTIVE`, `CLAIM_PENDING`, `RETURNED`, `CLOSED`).
5. **My Items Management** — View personal Lost and Found publications, edit listings, and safely delete items together with their Storage objects.
6. **Claims & Recovery Workflow** — Submit ownership claims on Found items (blocking self-claims and duplicate active claims), accept or reject requests, and mark items as `RETURNED`.
7. **Private Real-Time Chat & Consent-Based Phone Sharing** — 1-to-1 Supabase Realtime messaging linked to accepted claims, unread indicators, conversation list, and explicit opt-in phone number sharing limited to the two authorized participants.
8. **Notification Center & Push Architecture** — Server-generated, deduplicated real-time notifications for new claims, claim acceptance/rejection, new chat messages, and item returns, plus Expo Push Token management and a Supabase Edge Function (`send-push`) for remote push delivery in development builds.
9. **Reports & Admin Dashboard** — Students can report inappropriate listings; the predefined administrator (verified via server-controlled JWT `app_metadata.role`) can view platform stats, moderate listings, and resolve/dismiss reports.

---

## Technologies Used

- **Mobile Framework:** React Native `0.88`, Expo SDK `58`, TypeScript `6` (strict mode)
- **Navigation:** Expo Router `58` (file-based routing with declarative `<Stack.Protected>` route guards)
- **Backend-as-a-Service:** Supabase
  - **Supabase Auth** (email/password authentication + JWT `app_metadata` role claims)
  - **Supabase PostgreSQL** (normalized schema, triggers, atomic RPCs, Row Level Security)
  - **Supabase Storage** (`item-images` public bucket with Storage RLS policies)
  - **Supabase Realtime** (live subscriptions for items, claims, chat, notifications, and reports)
  - **Supabase Edge Functions** (`supabase/functions/send-push` for Expo Push API delivery)
- **State & Architecture:** React Context API (`AuthContext`, `NotificationContext`), Custom Hooks (`useAuth`, `useItems`, `useClaims`, `useChat`, `useNotifications`, `useAdmin`), and isolated service modules.
- **Native Capabilities:** `expo-image`, `expo-image-picker`, `expo-notifications`, `expo-device`, `@react-native-async-storage/async-storage`
- **Build & Delivery:** EAS Build (`eas.json`)

---

## Folder Structure

```text
Findit/
├── app/                          # Expo Router screens and layouts
│   ├── _layout.tsx               # Root layout with <Stack.Protected> & SplashScreenController
│   ├── index.tsx                 # Entry redirect
│   ├── +not-found.tsx            # Fallback screen
│   ├── (auth)/                   # Login, Register, Forgot Password
│   ├── (tabs)/                   # Home, Search, My Items, Profile
│   ├── item/                     # Create, Edit, and Item Details screens
│   ├── claims/                   # Claims management screen
│   ├── chat/                     # Conversations list & 1-to-1 Realtime chat screen
│   ├── notifications.tsx         # Real-time Notification Center
│   └── admin/                    # Protected Admin Dashboard
├── components/                   # Reusable UI components (cards, buttons, forms, filters)
├── constants/                    # Design tokens (theme), categories, DAUST campus locations
├── contexts/                     # AuthContext & NotificationContext
├── hooks/                        # useAuth, useItems, useClaims, useChat, useNotifications, useAdmin
├── services/                     # Supabase client and domain service modules
│   ├── supabase/client.ts        # Centralized Supabase client (AsyncStorage + AppState refresh)
│   ├── authService.ts
│   ├── itemService.ts
│   ├── storageService.ts
│   ├── claimService.ts
│   ├── chatService.ts
│   ├── notificationService.ts
│   ├── pushTokenService.ts
│   ├── reportService.ts
│   └── adminService.ts
├── supabase/                     # Version-controlled backend SQL & Edge Functions
│   ├── migrations/               # PostgreSQL schema, RLS, triggers, RPCs, indexes
│   ├── functions/send-push/      # Edge Function for Expo remote push delivery
│   └── scripts/setAdminRole.mjs  # One-time server-side admin promotion script
├── types/                        # Strict TypeScript domain interfaces & enums
├── assets/                       # App icons and splash assets
├── app.json                      # Expo iOS/Android configuration & permissions
├── eas.json                      # EAS Build profiles (development, preview, production)
├── .env.example                  # Public environment variable template
└── package.json
```

---

## Supabase Backend Architecture

### PostgreSQL Data Model

All tables live in the `public` schema with **Row Level Security (RLS)** enabled and enforced on every table:

| Table | Purpose |
| --- | --- |
| `profiles` | Authenticated user profiles (`uid`, `full_name`, `email`, `phone_number`, `role`, `department`, `allow_phone_share_requests`). Private phone numbers are never copied into `items`. |
| `items` | Publicly readable (to authenticated campus users) Lost & Found listings with `type`, `category`, `location`, `incident_date`, `image_url`, `image_storage_path`, `status`, and `owner_id`. |
| `claims` | Recovery requests linking `item_id`, `claimant_id`, and `owner_id` with unique partial index preventing duplicate active claims per `(item_id, claimant_id)`. |
| `conversations` | Private 1-to-1 chat threads tied to an accepted `claim_id`, storing `owner_id`, `claimant_id`, unread counts, and explicit phone-consent flags (`owner_shared_phone`, `claimant_shared_phone`). |
| `messages` | Private messages belonging to a `conversation_id`, accessible strictly to the conversation's two participants. |
| `notifications` | Recipient-only notification center rows created exclusively by server-side triggers/RPCs with deduplication via `event_key`. |
| `push_tokens` | Per-user registered Expo push tokens cleaned up automatically on sign-out. |
| `reports` | User-submitted listing moderation reports reviewed by the administrator. |

### Security & Authorization

- **No self-promotion:** `profiles.role` defaults to `'student'` and is protected by a database trigger (`guard_profile_immutable_columns`) so clients cannot escalate their role.
- **Server-verified Admin check:** `public.is_admin()` verifies `(auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'` — reading only server-controlled `app_metadata`, never client-writable `user_metadata`.
- **Atomic server-side workflows:** Sensitive multi-table mutations (`accept_claim`, `reject_claim`, `complete_claim_return`, `send_chat_message`, `mark_conversation_read`, `get_admin_platform_stats`) execute as PostgreSQL RPC functions that validate caller identity and permissions server-side.
- **Storage security (`item-images`):** Authenticated users can upload images up to 5 MB (`image/jpeg`, `image/png`, `image/webp`, `image/heic`) only inside their own `<uid>/...` prefix, and only the owner or an admin can delete them.

---

## Local Setup & Running on Your Phone (Expo Go)

### Prerequisites

- **Node.js >= 22.13.0** (LTS recommended; Node 20 is unsupported by Expo SDK 58)
- **npm**
- **Expo Go** installed on your iPhone or Android device
- A free **Supabase** project

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env.local` and add your Supabase project values (found in **Supabase Dashboard → Project Settings → API**):

```env
EXPO_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<your-publishable-key>
EXPO_PUBLIC_EAS_PROJECT_ID=
```

> **Security:** Never commit `.env.local` or put `SUPABASE_SERVICE_ROLE_KEY` in any `EXPO_PUBLIC_*` variable.

### 3. Apply Database Migrations

Apply the SQL migrations in `supabase/migrations/` in chronological order using the Supabase CLI (`supabase db push`) or the Supabase SQL Editor:
1. `20261213000001_init_auth_profiles.sql`
2. `20261213000002_init_core_tables_and_storage.sql`
3. `20261213000003_init_workflow_rpcs_and_triggers.sql`
4. `20261213000004_advisor_hardening.sql`
5. `20261213000005_optional_item_description_and_claim_message.sql`

*(Tip for local testing: in **Supabase Dashboard → Authentication → Providers → Email**, you can disable **Confirm email** for instant registration testing, or leave it enabled to verify emails.)*

### 4. Start the App

```bash
npx expo start --clear
```

Scan the displayed QR code with your iPhone Camera (or Expo Go on Android) to launch FindIt.

---

## Promoting the Predefined Administrator

Admin accounts are never created through public registration. After the designated administrator registers a normal account in the app, run the one-time server-side script from your machine using your Supabase **service_role** key (never bundled into the app):

```bash
SUPABASE_URL="https://<your-project-ref>.supabase.co" \
SUPABASE_SERVICE_ROLE_KEY="<your-service-role-key>" \
node supabase/scripts/setAdminRole.mjs --email admin@daust.org
```

PowerShell:
```powershell
$env:SUPABASE_URL="https://<your-project-ref>.supabase.co"
$env:SUPABASE_SERVICE_ROLE_KEY="<your-service-role-key>"
node supabase/scripts/setAdminRole.mjs --email admin@daust.org
```

The user must sign out and sign back in so their JWT refreshes with `app_metadata.role = "admin"`.

---

## Verification Commands

```bash
npm run typecheck    # TypeScript strict check (npx tsc --noEmit)
npm run lint         # ESLint check (npx expo lint)
npm run doctor       # Expo dependency & config diagnostics (npx expo-doctor)
```

---

## Standalone Android APK (No Expo Go) & Remote Push Setup

Expo Go supports all core features (Auth, Listings, Camera/Photo Uploads, Search, Claims, Private Realtime Chat, Consent Phone Sharing, In-App Notification Center, Reports, and Admin Dashboard).

### Building a Standalone Installable Android APK (EAS Free Plan — $0)

The `preview` profile in `eas.json` builds a self-contained Android `.apk` (not an `.aab` and not dependent on Expo Go or Metro):
1. Link your Expo account once: `npx eas-cli@latest init` (adds `extra.eas.projectId` to `app.json`).
2. Add your public Supabase client variables to the EAS `preview` environment (because `.env.local` is gitignored):
   - `EXPO_PUBLIC_SUPABASE_URL`
   - `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
3. Build the standalone `.apk` on the EAS Free Plan (15 free Android builds/month, no overage charges):
   ```bash
   npx eas-cli@latest build --profile preview --platform android
   ```
4. Download the `.apk` from the EAS build link and share it directly or via the EAS internal download page. On the recipient's Android phone, open the `.apk`, allow **"Install unknown apps"** for the browser/file manager if prompted, and install **FindIt**.

### Remote Background Push Notifications (Android FCM V1 + Supabase Edge Function)

Remote background push notifications cannot run in Expo Go and require a native Android/iOS build (`development` or `preview` profile) plus:
1. **EAS Project ID:** Run `npx eas-cli@latest init` so `extra.eas.projectId` is present in `app.json`.
2. **Android FCM V1 Credentials (Free Firebase Spark Plan — Push Transport Only):**
   - Create/use a free Firebase project solely for FCM push delivery (no Firebase Auth, Firestore, or Storage).
   - Register Android app `edu.daust.findit`, download `google-services.json`, place it at the project root (gitignored) or configure via EAS file env var, and set `"googleServicesFile": "./google-services.json"` under `expo.android` in `app.json`.
   - Generate a Firebase Service Account JSON key (FCM V1) and upload it to Expo via `npx eas-cli@latest credentials` → **Android → FCM V1 service account key**.
3. **Supabase Edge Function & Webhook (Free Tier):**
   - Deploy `supabase/functions/send-push` (`supabase functions deploy send-push --no-verify-jwt`).
   - Set Edge Function secret `PUSH_WEBHOOK_SECRET` (random secret string).
   - Create a Supabase Database Webhook on `public.notifications` (`INSERT`) targeting the `send-push` function URL with header `x-webhook-secret: <PUSH_WEBHOOK_SECRET>`.
4. Rebuild the Android APK (`preview` or `development`) and test foreground, background, and terminated push delivery on a physical Android phone.

### Firebase App Distribution Preparation (Future Delivery)

When ready to distribute built binaries to testers/evaluators:
1. Build an internal Android `.apk` (`preview` or `development` profile) via EAS Build and download the artifact.
2. In Firebase Console → **Release & Monitor → App Distribution** (or via Firebase CLI `firebase appdistribution:distribute`), upload the `.apk`, add tester email addresses, and publish the release.
3. For iOS `.ipa` distribution, register tester device UDIDs in the Apple Developer Portal, regenerate the Ad Hoc provisioning profile via EAS, build the signed `.ipa`, and upload it to Firebase App Distribution.

---

## Known Limitations

- **Remote background push notifications** cannot be tested inside Expo Go (SDK 53+); they require an EAS Development Build with configured APNs/FCM credentials and a deployed `send-push` Edge Function webhook. The in-app **Notification Center** works in real time in Expo Go.
- **EAS Development Builds & Firebase App Distribution** are configured and documented (`eas.json`), but binaries have not yet been built or distributed to external testers.
- **iOS physical distribution** requires an Apple Developer Program account, device UDID registration, and signed provisioning profiles.
- **Supabase Leaked Password Protection** (HaveIBeenPwned check) is available on paid Supabase plans and currently disabled on the free tier.
