# Loyadham Mahotsav Utara

Rooms and guests for the Loyadham Mahotsav: who is staying where, who arrives and leaves today, reservations, bedding, repairs, and reports to print.

## Events

Everything belongs to one event: rooms, guests, bookings, services, staff, history, reports and settings. The name at the top of each page shows the open event, and a press changes it.

- **Owners** are the admins. They see every event, past and coming, and add, edit or delete them on the **Events** page.
- **Editors and Viewers** see only the events an Owner ticked for them on the **Users** page, with a role and pages of their own in each. With the **Events** page they can also see a list of their own events.
- Anyone with two or more events gets a button to change event at the top of every page.

## Prices and payments

A room is free until **Charge for this room** is on and has a price per guest, which each guest pays once for their stay. Check-in, reservations and check-out then ask whether the money is received, and how much it really was: less than the price counts as a discount. Guests who haven't paid show on Today, Occupancy, Bookings and History, where the payment can be taken later. Reports adds up what was received, the discounts and what is still to come.

A booking keeps the price it was made at. When a room's price changes, only guests who are in it and haven't paid follow.

## Two ways to run it

| | Test version | Real version |
| --- | --- | --- |
| Data | Made up, kept in one browser | Shared by everyone, in PostgreSQL |
| Sign-in | Pick a test user | Email and password |
| Needs | Only GitHub Pages | A free Neon project too |

GitHub Pages can only serve files, so the site there runs as the test version until Neon is connected.

## Put it online

GitHub Pages serves the site, and [Neon](https://neon.com) holds the database and runs the server next to it. No password or connection string goes into this repository.

1. **Neon:** make a project in Singapore (or N. Virginia, Ohio or Frankfurt, where Neon also runs servers). Open its **Integrations** page, press **Add** on the GitHub card and choose this repository. Neon then adds `NEON_API_KEY` and `NEON_PROJECT_ID` here by itself.
2. **GitHub:** in **Settings > Secrets and variables > Actions**, add the secrets `OWNER_EMAIL` and `OWNER_PASSWORD` (at least 8 characters). They make the first Owner, who sets a new password at the first sign-in.
3. **Pages:** in **Settings > Pages**, set **Source** to **GitHub Actions**. On GitHub's free plan the repository must be public.
4. Run **Put online** under **Actions**, or push to `main`. It tests everything first and stops if anything fails.

Without step 1 the site runs as the test version, on made-up data.

**The Owner forgot the password?** Change the secret `OWNER_PASSWORD`, then run **Put online** with "Give the Owner the password again" ticked.

> Never put a password or connection string in a file in this repository. `.env` is ignored by git for that reason.

## Work on it

```bash
npm install
cp .env.example .env      # then fill in DATABASE_URL
npm run dev:full          # site on :5173, server on :3001
npm run seed              # optional: adds a "Test event" with made-up rooms and guests
```

| Command | What it does |
| --- | --- |
| `npm test` | Checks the rules. With `TEST_DATABASE_URL` it runs the same checks on the real server |
| `npm run test:browser` | Opens every page on computer and phone sizes (run `npm run build` first) |
| `npm run lint` | Checks the code style |

## Where things are

- `shared/`: the rules both versions use, such as who may do what (`access.ts`) and how rooms and reports are counted (`rules.ts`)
- `server/`: the API and the database tables, which it creates by itself
- `src/`: the site. `src/lib/demo.ts` is the test version's data
- `docs/design.md`: the design notes
