# Web → mobile parity

Reference: `../sisabaik/src`. Mobile routes live in `src/app`.

## Implemented

- Role dashboards, totals, recent donations, and links to filtered lists.
- Provider donation creation, gallery/camera photos, unit selection, custom expiry, location, cancellation, details, and claimant chat.
- Partner browsing, search/sort/category filters, verified/non-expired claim checks, order transitions, maps, timelines, and completed-donation reviews.
- Reward catalog images, redemption history, point history, and full-history totals (RPC on the hosted project; paginated ledger fallback for environments without it).
- Admin user search/verification and role changes, donation/order monitoring, reward maintenance, and redemption processing with reward/provider search.
- Profile username/avatar editing and cleanup of replaced profile images.
- Paginated notification history, unread badges, mark-read actions, deep links, and foreground and scheduled expiry checks.
- Chat typing, realtime inbox/messages, optimistic sends, unread divider, emoji insertion, sender labels, donation/thread links, and older-message loading.
- Inbox and participant-profile pagination; a failed support-chat request no longer blocks donation conversations.
- Direct donation-creation shortcut and admin support-inbox shortcut on the dashboards.
- Focus refresh and stale-request protection for donation, order, reward, user, verification, review, and notification lists.
- Virtualized donation feeds, orders, reward and point history, admin lists and notification history. Loading placeholders appear on initial requests; refreshing the same query keeps its rows mounted.
- Native scroll handlers on the landing page and gallery; countdown updates are isolated from the cards. Chat preserves reading position when new messages arrive away from the bottom.

## Backend rollout completed — 2026-12-15

Project: `llfwmekdxalzwzljfefc`.

Migration in the shared web repository:
`../sisabaik/supabase/migrations/20261214061552_mobile_feature_parity.sql`.

It adds:

- Reviews with completed-order/provider-matching RLS and duplicate protection.
- Database-generated donation/order notifications.
- Available-donation browsing for unverified partners; claiming still requires verification.
- `get_my_point_totals` and `check_my_expiry_alerts`.

Applied through the authenticated Supabase CLI to the production project.
The migration SQL and its `schema_migrations` entry were committed in one
transaction, followed by a PostgREST schema-cache reload.

The two original points migrations and the following three feature migrations
are recorded in hosted history: `20261209174324_admin_change_profile_role`,
`20261214061552_mobile_feature_parity`, and `20261215081443_mobile_push_and_expiry`.
Older numbered SQL files were not replayed or marked as applied. Reconcile
that legacy history before bulk pushes.

Read-only deployment checks confirmed the review table, RLS, constraints,
indexes, browsing policy, enabled notification triggers, and RPC permissions.
Anonymous access to reviews and the two new RPCs is denied; authenticated
users can select/insert reviews but cannot update/delete them.
Security, performance, and health advisor coverage completed; the existing
warning categories remain, with none reported on the new feature objects.

Admin role changes check the caller's database role, reject self-changes and
clear verification on role change. Profiles and chat threads now publish
updates to Supabase Realtime under their existing RLS policies.

`sisabaik-expiry` runs every five minutes. It shares the foreground RPC's
per-user lock and 24-hour deduplication window. `sisabaik-push` runs every
minute and processes up to 100 due queue entries, including Expo receipts.
Both jobs have recorded successful runs. These runs do not confirm delivery.
The hosted Data API rejected `Accept-Profile: net` with `PGRST106`. Keep this
managed schema unexposed: its default SQL grants allow reading pending requests.
The Auth allowlist includes `sisabaikmobile://auth/callback` for Google and
`sisabaikmobile://reset-password` for recovery, alongside the web redirects.

## Device push setup

The client waits for a linked EAS project and a signed-in profile before
requesting permission. Registration is session-bound; the worker removes
signed-out sessions and invalid devices. A tap resolves the notification ID
through the current account's inbox. No message body is sent to Expo.

The linked project is `@abdaamariis-team/sisabaik`. Both platforms use
`id.sisabaik.mobile`. Development, preview and production have the same
public Supabase variables in EAS and access the same production data.

1. Firebase project `sisabaik-4faff` has an Android client for `id.sisabaik.mobile`.
   Its `GOOGLE_SERVICES_JSON` secret file is configured in all three EAS
   environments. For local development, download the Android **client**
   `google-services.json` into the project root. It is gitignored. When
   replacing the client configuration, update EAS and rebuild:

   ```sh
   npx eas-cli@latest env:set --name GOOGLE_SERVICES_JSON --type file --value ./google-services.json --visibility secret --environment development --environment preview --environment production
   ```

2. EAS has an FCM v1 sender key for `sisabaik-4faff` assigned to
   `id.sisabaik.mobile`. To rotate it, use [Expo credentials](https://expo.dev/accounts/abdaamariis-team/projects/sisabaik/credentials)
   → Android → `id.sisabaik.mobile` → FCM V1 service account key. Upload the
   **service account** JSON directly to EAS credentials, never into the app
   or repository. Changing the sender key alone does not require a rebuild.
3. For embedded Android maps enable Maps SDK for Android, restrict the key to
   the package and signing certificate SHA-1, and set `GOOGLE_MAPS_API_KEY`
   locally and in EAS. Without it Android opens Google Maps via a link.
4. For physical iPhones, connect the Apple Developer team, register the device
   with `npx eas-cli@latest device:create`, and provision signing and APNs via
   `npx eas-cli@latest credentials -p ios`.
5. Install a preview APK built with Firebase, sign in and allow notifications.
   Send the app to the background without signing out or force-stopping it.
   From another account, send a chat message and leave it unread. Check for
   the generic message alert, then tap it to verify the correct thread opens.
   The worker runs once a minute; an Expo receipt confirms handoff to FCM,
   not display on the phone.

## Checks

The development client built with Xcode 27.2 and loaded the landing screen
in the iPhone 18 Pro simulator. `package.json` opts iOS Expo modules into
source builds to avoid precompiled Swift module incompatibilities.

```sh
npm run lint
npm run typecheck
node --experimental-strip-types --test scripts/feature-rules.test.mjs
node --experimental-strip-types --test scripts/point-totals.test.mjs
npx expo-doctor
```

Database regression script:
`../sisabaik/supabase/tests/mobile_feature_parity.sql`.
Run as postgres in a test database after the migration. It requires two
provider profiles and one partner profile and rolls back every change. It
checks claim verification, donation points, expiry deduplication, review
eligibility/provider matching/duplicates, and notification ownership.

Authenticated iOS end-to-end verification still requires provider, partner,
and admin test sessions. Test creation → claim → transit → completion → review,
cross-role chat, reward request → approval/cancellation, and profile image
replacement/removal.

The feature-rule and point-total suites passed. Database regression and
physical device delivery checks still need a test database and credentials.
