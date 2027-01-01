# Loyadham Mahotsav Utara

Rooms and guests for the Loyadham Mahotsav: who is staying where, who arrives and leaves today, reservations, bedding, repairs, and reports to print.

## Events

Everything belongs to one event: rooms, guests, bookings, services, staff, reports and settings. The name at the top of each page shows the open event, and a press changes it.

- **Owners** are the admins. They see every event, past and coming, and add, edit or delete them on the **Events** page.
- **Editors and Viewers** see only the events an Owner ticked for them on the **Users** page, with a role and pages of their own in each. With the **Events** page they can also see a list of their own events.
- Anyone with two or more events gets a button to change event at the top of every page.

## Prices and payments

A room is free until **Charge for this room** is on and has a price per guest, which each guest pays once for their stay. Check-in, reservations and check-out then ask whether the money is received, and how much it really was: when it is less than the price, the rest is paid later or is a discount, whichever they choose. Guests who paid a part are asked for the rest at check-out. Guests who haven't paid show on Today, Occupancy, Bookings and Guests, where the payment can be taken later. Reports adds up what was paid, the discounts, and what is still to receive at check-out. In an Excel file, less than the price is always a part payment.

A booking keeps the price it was made at. When a room's price changes, only guests who are in it and haven't paid follow.

Each payment is noted as cash or UPI, and the reports count them apart. With a UPI ID in **Settings** (only an Owner can set it), the desk shows a QR code for the exact amount. The site never sees the bank, so the desk saves the payment after the money arrives.

## Also in the box

- **Families:** one form for up to 20 people, in one room or in separate rooms for men and women, with one payment shared out among them. They can have the same phone number and dates or their own, and arrive, leave and cancel together or one by one.
- **Guest pass:** the WhatsApp message for a reservation has a link to a QR code. **Scan pass** on **Today** or **Bookings** reads it with the camera and opens the check-in for that guest and their family. The code holds no name or phone number, and only someone who is signed in can see whose it is.
- **Backup:** on **Events**, an Owner can save everything in an event as one Excel file. It is a copy to keep; the site can't load an event back from it. **Today** reminds Owners when the last one is over a week old.
- **Beds by date:** off by default, and switched on for each event under **Settings > Beds**. Then a bed is taken only on the days of a booking, and Occupancy has a day to choose. While it is off, every guest and reservation takes a bed right away.
- **Rooms for men and for women:** a room is for anyone, only men or only women. Nobody else gets a bed there, except children, who can stay with either parent.
- **Bedding:** **Services > Bedding** shows how many of each kind are left, each lot of stock that came in, and who left without giving theirs back. **Settings > Bedding** holds the kinds for the open event, like Mattress or Pillow. With none there, nobody is asked about bedding in that event. A new event starts with none, unless it is copied from another.
- **Badges:** **Settings > Guest badges** holds marks for important guests, like VIP. A guest with one stands out in every list, their room shows it on **Occupancy**, and the site asks before someone without a badge gets a bed there. With no badges in the list, nothing about them shows.
- **Room details:** **Badge** and **Payment** can be switched off there. The Excel file and the printed list then leave them out too.
- **Past events:** once an event's last day has passed, nothing in it can be added or changed, on the site or through the server. Everything can still be read, printed and saved to Excel. An Owner can move the last day on **Events** to open it again. Users can still be managed.
- **Mass action:** on **Guests**, an Owner can tick many guests and give them a badge, check them in or check them out with one date. Nobody else sees the button.
- **Lists in Settings:** room types, badges, bedding and service kinds belong to the open event. A new name for an entry shows everywhere it was used. An entry goes only when no room, booking, ticket or lot of stock uses it.
- **WhatsApp:** opens a chat with the receipt already written. Someone still presses Send there; nothing is sent by itself.
- **Excel:** every list has an **Excel** button to save it. Rooms and guests can also come in from a file, all of it or none when a row has a fault.
- **A new event** can start with the rooms, prices and staff of an old one.
- **Room requests:** a public page where guests ask for a room. It is off until an Owner turns it on under **Requests > Form and link**, where they also choose what the form asks and can add up to eight questions of their own. The form asks how each family member is related to the sender. All requests are in one table with a city filter. A request is no booking until someone approves it and picks a room.
- **Gujarati:** the whole site changes language in **Settings** or on the sign-in page, for that device only. Pages are written in English, and `src/i18n/gu.ts` holds the Gujarati for each text.

## Two ways to run it

| | Test version | Real version |
| --- | --- | --- |
| Data | Made up, kept in one browser | Shared by everyone, in PostgreSQL |
| Sign-in | Pick a test user | Email and password |
| Needs | Only Cloudflare | A free Neon project too |

Cloudflare only serves files here, so the site runs as the test version until Neon is connected.

## Put it online

[Cloudflare](https://workers.cloudflare.com) serves the site and builds it after each change to `main`, and [Neon](https://neon.com) holds the database and runs the server next to it. No password or connection string goes into this repository.

1. **Neon:** make a project in Singapore (or N. Virginia, Ohio or Frankfurt, where Neon also runs servers). Open its **Integrations** page, press **Add** on the GitHub card and choose this repository. Neon then adds `NEON_API_KEY` and `NEON_PROJECT_ID` here by itself.
2. **GitHub:** in **Settings > Secrets and variables > Actions**, add the secrets `OWNER_EMAIL` and `OWNER_PASSWORD` (at least 8 characters). They make the first Owner, who sets a new password at the first sign-in.
3. **Cloudflare:** under **Workers & Pages**, import this repository from GitHub and deploy it. `wrangler.jsonc` has the settings, so nothing needs filling in. Then put the site's address in `.github/workflows/pages.yml` as `ON_CLOUDFLARE`, so that the server answers it, and the server's address in `vite.config.ts` as `SERVER`.
4. Run **Put online** under **Actions**, or push to `main`. It tests everything first and stops if anything fails.

While the repository is public and **Settings > Pages** has **GitHub Actions** as its source, GitHub Pages gets the same site. In a private repository, GitHub's free plan has no Pages and about 2,000 minutes a month for **Actions**.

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
