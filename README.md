# Venture: fundraising and cap table for founders

Venture is a small CRM for running a startup fundraise. It tracks every investor from the first email to the wire, shows how much of the round is committed, tells you who needs a follow-up today, and lets co-founders work on the same pipeline. Owners can also send regular investor updates from their own Gmail and keep a record of each one.

It also keeps the company's equity: the cap table, SAFEs, stock options with a vesting calendar, and a model of what the next round would do to everyone's ownership. Employees and advisors can sign in to see their own option grants.

**Live app:** <https://avoronsky.github.io/venture/>. Sign in with Google. It runs on GitHub Pages, with Supabase for sign-in and the database. It's deployed automatically from `main`.

![Pipeline board for a seed round](docs/screenshots/pipeline-board.png)

*All screenshots use made-up sample data for a fictional company, Mars Rovers Inc.*

## What it does

### Organizations, rounds and pipelines

- An **organization** is the company you're raising for. Each organization has one or more **rounds** (pre-seed, seed, Series A, a bridge), and each round has its own investor **pipeline**.
- The sidebar lists active rounds first, then closed ones. **+** next to *Rounds* starts a new round. A new round can start with the investors from an earlier round.
- Every investor sits in one of these stages: Target, Contacted, First meeting, Diligence, Partner / IC, Term sheet, Committed, Closed, or Passed.

### Pipeline page

At the top of each round:

- **Raise meter.** It shows how much is committed against the round target, plus term sheets and the *weighted pipeline*. The weighted pipeline counts each investor's expected amount multiplied by the likelihood of its stage.
- **Stage counts.** How many investors are at each stage.
- **Follow-ups.** Next steps by due date, with overdue items first.

Below the meter, two views of the same investors:

- **Board.** Drag cards between stages. Each card shows priority (A, B or C), the check size, whether the fund's mandate allows the deal, the next step's due date, and how many comments it has.
- **Table.** Sortable columns, with the same search and filters as the board.

**Export** downloads the round as a CSV file, for board updates or backups.

![Table view](docs/screenshots/pipeline-table.png)

### Investor details and dated comments

Click an investor to open its panel. It has two tabs:

- **Comments:** a dated timeline of notes from calls, emails and meetings, with stage changes mixed in so you can see how the deal moved.
- **Details:** the investor's website, its contacts, check size, mandate, intro source, next step, and so on. An investor can have any number of contacts (up to 20), each with a name, role, email and LinkedIn page. The first one is the main contact shown on board cards. The website and every contact's email and LinkedIn also show as links at the top of the panel.

How comments behave:

- A comment is dated the day it happened. That can be an earlier day than when you write it, and the app then also shows when it was actually written.
- Each comment shows its author. Edited comments are marked as edited.
- Adding a comment updates the investor's "last touch" date.

![Investor panel with comments](docs/screenshots/investor-comments.png)

![Investor details: website and several contacts, each with role, email and LinkedIn](docs/screenshots/investor-details.png)

### Your private investor database

**Investor database** in the sidebar is your own list of investors that you keep across companies and rounds. Each entry has a name, type, website, minimum check, contacts (each with a name, role, email and LinkedIn page), and comments. **Only you can see it.** Teammates and organization owners can't.

- **Saved automatically.** Every investor you add to a pipeline, including those copied into a new round, is saved to your database if it isn't there yet. Investors are matched by name, ignoring upper and lower case. An investor that's already there isn't overwritten, but new contacts and a missing website are added to it. Adding contacts to a pipeline investor later also adds them to your entry for that investor. Contacts are matched by email, or by name when there's no email.
- **Reusable.** When you add an investor to a pipeline, start typing the name and pick a match from your database. The type, website, contacts and minimum check fill in for you.
- **Separate comments.** Database comments are your private long-term notes. Pipeline comments are shared with the team and belong to one round.
- Removing an investor from your database doesn't remove it from any pipeline.

![Investor database](docs/screenshots/investor-database.png)

![Picking an investor from the database when adding to a pipeline](docs/screenshots/add-from-database.png)

### Sharing with your team

People sign in with Google. A new user belongs to no organization and is asked to create one; they become its owner. To share, an owner adds a teammate's email address in **People & settings** and gives them a role. The organization appears for that person the next time they sign in with that Google account. No invitation email is sent, so send them the app link yourself.

Each organization has a **main currency** (default USD), set by an owner in **People & settings**. Every round in the organization shows targets, caps, check sizes and amounts in it. Changing it relabels figures; it doesn't convert them. Your personal investor database is shared across organizations, so its minimum checks are shown without a currency symbol.

| Role   | Can see the pipeline | Can change investors, comments and rounds | Can manage people, rename or delete the organization | Investor updates, recipient lists and cap table |
|--------|----------------------|-------------------------------------------|------------------------------------------------------|--------------------------------------|
| Owner  | ✓                    | ✓                                         | ✓                                                    | ✓                                    |
| Editor | ✓                    | ✓                                         |                                                      |                                      |
| Viewer | ✓                    |                                           |                                                      |                                      |

The rules:

- Every organization always keeps at least one owner.
- Anyone can edit their own comments. The author or an owner can delete a comment.
- Only owners can delete a round or the organization.
- Only owners can see and use investor updates, recipient lists and the cap table. Editors and viewers don't see them in the menu.
- Someone with a signed option grant sees only their own grants, under [My equity](#my-equity), and doesn't need a role. Don't add employees as viewers just for that: a viewer can see the whole pipeline.

All of these rules are enforced in the database with row level security, not only hidden in the interface. A user can never read or change another organization's data, or another user's investor database.

![People and settings](docs/screenshots/settings.png)

### Investor updates

**Investor updates** in the sidebar is for the regular email you send the people backing you, for example once a month. You write the update here, send it, and keep a record of every update. It's only for organization **owners**.

There are two ways to send:
- **From your Gmail, by the app.** One personal email per person, with a record of who received it. This needs a one-time Google setup ([step 3](#3-set-up-gmail-sending-for-investor-updates)).
- **From your own mail app.** Until Gmail sending is set up, the app only composes:
  1. Click **Copy email** to copy the update with its formatting.
  2. Paste it into a new email in Gmail, Outlook or Apple Mail, and send it from there.
  3. Back in the app, click **Mark as sent**. The update moves to the history, and the next one can start from it. If you mark it too early, use **Move back to drafts**.

![Building an investor update step by step: last month's commitments carried over, with the email building itself on the right](docs/screenshots/investor-update-composer.png)

- **Recipient lists.** The **Recipient lists** tab holds named lists, such as *Current investors* or *Warm prospects*. You can add people in two ways:
  - **From your pipelines.** By default the picker shows contacts at investors that committed or closed. You can filter by any stage and round, and search.
  - **By pasting addresses.** A line can be `ann@fund.vc`, `Ann Lee <ann@fund.vc>`, or a row copied from a spreadsheet with name, firm and email.
  
  Each person's name and firm can be edited on the list.
- **Step-by-step builder.** A new update opens as an ordered list of steps along the top:
  1. Basics: recipients, subject, month, TL;DR and the company one-liner
  2. Highlights
  3. Numbers
  4. Product & technology
  5. Market & end users
  6. Last month's commitments
  7. Challenges
  8. Next month
  9. How investors can help
  10. Sign-off & links
  11. Review & polish
  
  Each step says what goes there and how many items to aim for, and shows a check once it's filled in. The email builds itself in the preview as you type. Rows can be added, reordered and removed; in a list, Enter starts the next row.
  - **Numbers:** write them as you'd say them ($1.2M, $85k, 14 months). The change since last update is worked out for you, and runway can be filled in from cash ÷ burn.
  - **Review & polish:** lists anything missing, with a link to its step, plus a reminder to check what's safe to forward. You can then fix the email by hand in the editor. Once you've edited it by hand, changing a step no longer changes the email until you click **Rebuild email**.
- **Carried over to next month.** Click **New update**, or **Start the next update from this one** on a sent update. The new draft keeps:
  - each number's last value, so the change shows;
  - last month's **Next month** items, as commitments to mark done, slipped or dropped;
  - asks still open, which you can mark resolved, with an optional thank-you;
  - the market list, the one-liner, the sign-off and the links.
- **Editing the email directly.** In Review & polish, and for updates written as HTML, you can edit the update two ways:
  - **Write:** edit it the way it looks, with headings, bold, lists and links. You can also paste straight from Google Docs or Word.
  - **HTML:** edit the source directly.
  
  A live preview shows the email as a chosen person on the list will get it, or as **Anyone**, where personal fields show their fallbacks; that's what a copied email uses. You can preview at desktop or phone width. On wide screens the editor and preview sit side by side. On smaller screens, one **Write / HTML / Preview** switch moves between them. The action bar stays at the bottom of the screen. Drafts save as you type.
- **A consistent structure.** The builder follows the same pre-seed monthly structure as the [Claude skill](#writing-the-update-with-claude), so a built update and one Claude writes look the same. An update pasted from Claude into the **HTML** tab is edited directly; **Build it step by step** switches it to the builder.
- **Copy.** **Copy email** copies the update with its formatting, to paste into a mail app. Its menu can also copy just the subject, the HTML source, or **For Claude**: the subject, text and HTML together, to paste into Claude with this month's notes so it can write or polish the next update.
- **Personal emails.** Each person gets their own email, so nobody sees the other recipients.
  - `{{first_name}}`, `{{name}}`, `{{firm}}` and `{{email}}` are filled in for each person, in the subject and the body. Insert them with the **{ }** buttons.
  - Text after a `|` is used when a value is empty, for example `Hi {{first_name|there}},`.
  - The composer warns about misspelled fields, and about fields that would be empty for someone on the list.
- **Sent from your Gmail.**
  - **Send me a test** sends the update to your own inbox first.
  - **Send** asks Google for permission to send email as you. This is a popup, shown the first time in each session. The emails then go out one by one through the Gmail API.
  - The emails appear in your Gmail **Sent** folder, and replies come back to you.
  - Keep the tab open until sending finishes. A progress bar shows how far it's got.
- **History.** Every sent update keeps its subject and content, the list it went to, the address it was sent from, who wrote it, and who received it, with the time and any error for each person.
  - Click a recipient to see exactly the email they got.
  - If an email fails, or the tab closes partway through, **Retry** sends only to the people who haven't received it.
  - **Start the next update from this one** copies the update into a new draft.
  - Once sending starts, an update can't be edited.

![A sent update with who received it](docs/screenshots/investor-update-sent.png)

![Adding people to a recipient list from the pipeline](docs/screenshots/recipient-list.png)

The app never stores a Google token. When you send, Google gives the open tab a key that lasts about an hour and can only send email. The key is kept in memory, and disconnecting revokes it. The database keeps the update, and for each recipient whether Gmail accepted the message.

Owner-only access is enforced in the database, not only in the menu. For editors and viewers, the lists, updates and delivery history tables return nothing, and the send functions refuse them.

Gmail sending needs some setup in Google Cloud first; see [step 3](#3-set-up-gmail-sending-for-investor-updates). Until it's done, the app shows the copy and **Mark as sent** actions instead of **Send**.

### Cap table

**Cap table** in the sidebar holds the company's equity. It's only for organization **owners**, and the database enforces that. It has five tabs: **Shares**, **SAFEs**, **Options**, **Calendar** and **New round**.

To set it up:

1. On **Shares**, add a share class with its nominal value, then the founders as holders, and record the shares each was issued.
2. Add the option pool.
3. On **SAFEs**, add each agreement, or open a committed or closed investor in the pipeline and click **Add SAFE**.
4. On **Options**, add each person's grant. The person has to be a holder first; include their Google address if they should see it.

The app does the arithmetic. It isn't legal or tax advice, and your signed documents are what counts.

#### Shares

- **Ledger.** You record what happened: shares issued, transferred or cancelled, with the date, an optional price and a note. The cap table is worked out from those entries.
- **Any date.** Change **As of** to see holdings and ownership on that day.
- **Issued or fully diluted.** *Fully diluted* adds granted options, the rest of the option pool, and what the outstanding SAFEs would convert into.
- **Holders** can be founders, investors, employees, advisors or others. You can add an investor that committed or closed from your pipeline. The holder stays if you later delete that round.
- **Share classes** each have a nominal value, and get their own column once there's more than one. A class can't be changed after you add it.
- **No silent edits.** An entry can't be changed or deleted. **Void** a mistake: it stops counting and stays in the ledger, crossed out. The database refuses anything that would leave a holder with fewer than zero shares on any date.
- **Export** downloads the table as CSV.

![Fully diluted cap table: founders, SAFE investors, option holders and the rest of the pool](docs/screenshots/cap-table.png)

#### SAFEs

The **SAFEs** tab holds every agreement with its amount, currency, valuation cap, discount, MFN and pro-rata rights.

- **From the pipeline.** Open an investor that committed or closed and click **Add SAFE**. The amount and the round's cap are filled in, and the investor becomes a holder.
- **Status.** A SAFE is a draft until it has a signing date. It then counts as outstanding until you mark it converted or cancelled. Only drafts can be deleted.
- **Post-money or pre-money cap.** Post-money is the default: the investor gets amount ÷ cap of everything, including the option pool and all SAFE shares, before new money comes in. With a pre-money cap, the price is the cap ÷ the shares and pool before any SAFE converts.
- **Estimates only.** The conversion uses caps. It ignores discounts, which depend on the next round's price, and leaves out uncapped SAFEs. Shares are rounded down. To include both, [model the round](#modelling-a-new-round).
- **Converting.** Mark the SAFE converted, and record the new shares in the ledger.

#### Options and vesting

The **Options** tab holds the option pools and each person's grants.

- **Pool.** Shows what is reserved, granted, exercised, held by drafts and still available. The database refuses grants beyond the pool. A pool can have a **tax holding period**, for countries that tax options exercised too soon after the grant.
- **Grants.** Default terms are four years for employees and three for advisors, monthly, with a one-year cliff. Each grant can differ. It's a draft until it has a signing date: a draft holds its options in the pool, but can't be exercised and isn't shown to the person.
- **Vesting.** After *m* months, options × *m* ÷ total months have vested, rounded down, and all of them at the end. Dates fall on the start date's day of the month, or on the month's last day if it's shorter.
- **Pause or accelerate.** A pause moves later vesting dates back by its length. Accelerated options vest at once.
- **Leaving.** **End vesting** records what the person keeps and until when they can exercise it. The rest returns to the pool.
- **Exercising.** **Record exercise** issues the shares in the ledger at the exercise price. Void that ledger entry to undo it.

![Option pool and grants](docs/screenshots/options.png)

#### Vesting calendar

The **Calendar** tab shows every cliff, vesting date, exercise deadline and end of a holding period for signed grants. Drafts have no dates.

- **Month and list.** See one month at a time, or what's coming up in order, for everyone or one person. **Key dates** leaves out regular vesting.
- **Vesting over time.** A chart of exercised options, vested options and options still to vest, from the first grant to the last vesting date. Point at it, or use the arrow keys, for the numbers on a day.
- **Timeline.** How far each grant has vested, with its cliff and today marked.
- **Export .ics** downloads what's coming up, with the filters you've set, for Google Calendar, Apple Calendar or Outlook. It's a copy: export again after changing a grant.
- **Filing agreements.** Some countries want option agreements filed with the tax office unless they have a qualified digital signature or are notarized. Set the number of working days on the pool, and how each agreement was signed on the grant. The calendar then shows the due date until you mark the agreement as filed. Working days are Monday to Friday; public holidays aren't taken into account, so the real date can only be later.

![Vesting over time, and the calendar for a month](docs/screenshots/vesting-calendar.png)

![Vesting timeline for each person](docs/screenshots/vesting-timeline.png)

#### My equity

People with a signed grant can sign in with the Google address on their holder record and see their own grants: what's vested, what they can exercise, the terms, every vesting date, and a chart of their vesting over time. They don't need to be a member of the organization, and see nothing else in it. Drafts and owners' notes aren't shown to them.

![An employee's own view of their option grant](docs/screenshots/my-equity.png)

#### Modelling a new round

The **New round** tab shows what a priced round would do to everyone's ownership. Nothing you enter there changes the cap table, and the numbers stay in your browser tab.

- **Inputs.** The valuation (pre- or post-money), the new investment, and the size of the ungranted option pool wanted after the round. You can include draft SAFEs, and SAFE money you still plan to raise.
- **SAFEs.** All of them convert, each at the lower of its cap price and the round price less its discount. Uncapped SAFEs use the discount, or the round price. For a SAFE in another currency, you enter the exchange rate.
- **Pool.** The top-up comes out of the pre-money valuation, so it dilutes everyone but the new investors. Post-money caps don't count it.
- **Not included.** Pro-rata rights, MFN clauses, interest, and liquidation preferences. Check the result against the term sheet with your lawyer.
- **Export** downloads the result as CSV.

![Modelling a new round: ownership today and after](docs/screenshots/new-round.png)

### Writing the update with Claude

The repo includes a Claude skill, `.claude/skills/investor-update/`, for writing and polishing monthly investor updates for a pre-seed company. It's a framework adapted from Squadra Ventures' investor-update checklist, without the sales KPIs a pre-seed company doesn't have yet. It works in steps:

1. Carries over last month's numbers, commitments and open asks.
2. Asks for this month's input one block at a time: numbers, product, end users, wins, challenges, next month, asks.
3. Runs a confidentiality check.
4. Returns a subject and email HTML that you paste into the composer's **HTML** tab.

To give Claude last month's update, open it and choose **For Claude** in the **Copy email** menu. To polish a draft, choose **For Claude** on the draft and ask Claude to polish it. Paste the result into the composer's **HTML** tab.

Your company's name, one-liner, links and any extra confidentiality rules go in `.claude/skills/investor-update/company.md`. Copy it from `company.example.md`. The file is git-ignored, so company details stay out of this public repo. Claude Code picks the skill up automatically when you work in this repo.

### Privacy policy and terms

The app has a public **privacy policy** (`/privacy`) and **terms of service** (`/terms`). Both open without signing in, and they're linked from the sign-in page and the bottom of the sidebar. They're generic templates written for what this app does. They cover Google sign-in, the Gmail send-only permission and the statement Google requires about how data from its APIs is used (the "Limited Use" requirements), what's stored, who can see it, and the service providers. Have them reviewed before you rely on them.

The operator's name, contact email and governing law come from build variables (see [step 4](#4-publish-the-app-on-github-pages)), so the repo itself names no company. Use the two pages' URLs on Google's consent screen under **Branding**.

### Works on a phone, and in dark mode

Every screen works on a phone, including the investor update composer. Below 1280 px wide, one **Write / HTML / Preview** switch replaces the side-by-side editor and preview, and the **Send** bar stays at the bottom of the screen.

<p>
  <img src="docs/screenshots/phone.png" alt="Pipeline on a phone" width="300">
  <img src="docs/screenshots/investor-update-phone.png" alt="Writing an investor update on a phone" width="300">
</p>

![Dark mode](docs/screenshots/pipeline-dark.png)

## Where it's deployed

| Piece | Where | How it gets updated |
|-------|-------|---------------------|
| Web app | GitHub Pages: <https://avoronsky.github.io/venture/> | Automatically on every push to `main` (`.github/workflows/deploy.yml`) |
| Sign-in and database | A Supabase project: Postgres, Google sign-in and realtime updates | New files in `supabase/migrations/` are applied automatically when they reach `main` (`.github/workflows/migrate.yml`) |
| Gmail sending | Each owner's own Gmail, through a Google OAuth client | Set up once in Google Cloud ([step 3](#3-set-up-gmail-sending-for-investor-updates)) |
| Source | <https://github.com/avoronsky/venture> | |

The web app is a static site. All data lives in Supabase, and the browser talks to Supabase directly. The Supabase key in the app is the public *anon* key: access is controlled by the row level security rules in the schema, not by keeping that key secret.

## Deploy your own copy

You need a Supabase project, a Google Cloud OAuth client and somewhere to host static files. GitHub Pages is free and already set up in this repo.

### 1. Create the database

1. Create a project at [supabase.com](https://supabase.com).
2. Create the schema in one of these ways:
   - **Automatically.** Set up the migrations workflow ([below](#run-migrations-automatically)), then run **Actions → Apply database migrations → Run workflow**. On a new database it applies every file in `supabase/migrations/` in order.
   - **With the Supabase CLI.** Run `supabase db push --remote=<session pooler connection string>`.
   - **By hand.** In **SQL Editor**, paste **the contents of** each file in `supabase/migrations/`, oldest first, and run it. The first file, `…_schema.sql`, creates the tables, access rules, triggers and realtime. The later files add investor updates, the cap table and other changes. If you go this way, record the files you ran before turning on the workflow, as explained below.

### 2. Set up Google sign-in

1. **Create the OAuth client.** In Google Cloud Console, go to **APIs & Services → Credentials → Create credentials → OAuth client ID** and choose *Web application*.
   - **Authorized redirect URIs:** `https://<project-ref>.supabase.co/auth/v1/callback`. The Supabase Google provider page shows this exact URL.
   - **Authorized JavaScript origins:** optional. Add your app's origin, such as `https://avoronsky.github.io`, and `http://localhost:8087` if you like.
2. **Set up the consent screen.** In **Google Auth Platform**:
   - **Branding:** an app name and support email, plus the app's home page and the [privacy policy and terms](#privacy-policy-and-terms) URLs.
   - **Data access:** the scopes `email`, `profile` and `openid`.
   - **Audience:** set it to **External**, then **Publish app** so the status is **In production**. Anyone with a Google account can then sign in, and with only these basic scopes Google doesn't need to review the app.
   
   Leave a logo and `gmail.send` off this project. Either makes Google require verification, which needs a domain you own. **Internal** only lets accounts from your own Google Workspace sign in; everyone else sees "Access blocked: … can only be used within its organization".
3. **Turn on Google in Supabase.** In **Supabase → Authentication → Sign In / Providers → Google**, turn it on, then paste the client ID and secret.
4. **Turn off email sign-in.** In the same section, turn off the **Email** provider. The app only offers Google, and this stops anyone from requesting sign-in links directly against the API.
5. **Set the URLs.** In **Supabase → Authentication → URL Configuration**:
   - Set **Site URL** to the deployed app, for example `https://avoronsky.github.io/venture/`.
   - Add `http://localhost:8087/` to **Redirect URLs** for local development.

Any Google account can sign in, but a new user sees nothing until they create an organization or someone adds their email to one.

### 3. Set up Gmail sending (for investor updates)

Skip this if you won't use investor updates. Everything else works without it.

Use a **separate Google Cloud project** for sending, not the sign-in one. `gmail.send` is a sensitive scope. Adding it to the External sign-in project would make Google require verification, and until then everyone signing in would see an "unverified app" warning. A sending-only project affects only the owners who send.

1. **Create the project and enable the Gmail API.** Create a new project, for example "Venture Gmail". In **APIs & Services → Library**, find **Gmail API** and click **Enable**. Do this first, or the scope won't show up in the next step.
2. **Set the audience.** In **Google Auth Platform → Audience**, choose one:
   - **Internal:** if everyone who sends has an account in your Google Workspace, and the project belongs to that Workspace's organization. There's no review, no warning and no list of test users.
   - **External, left in Testing:** if the project is in a personal Google account, or you don't manage the Workspace. Add each mailbox that will send under **Test users**, up to 100. When connecting, Google shows "Google hasn't verified this app"; click **Advanced → Go to Venture**. The app keeps no long-term tokens, so Testing mode's 7-day token expiry doesn't matter.
3. **Add the scope.** In **Data access**, click **Add or remove scopes**. Tick `…/auth/gmail.send` ("Send email on your behalf"), or paste `https://www.googleapis.com/auth/gmail.send` under **Manually add scopes**. Then save.
4. **Create the client.** In **Clients**, click **Create client → Web application**. Under **Authorized JavaScript origins**, add the app's origin, for example `https://avoronsky.github.io`, and `http://localhost:8087` for local development. Use the origin only, without a path. No redirect URI is needed.
5. **Give the app the client ID.** Set `VITE_GOOGLE_CLIENT_ID` to that client's ID (`….apps.googleusercontent.com`). For Pages, add it as a GitHub Actions variable (next step) and run **Build & Deploy** again. Locally, put it in `.env`. The client ID is public.

If a Workspace mailbox gets "Access blocked: your organization's admin…", the Workspace admin has to allow the client ID in the Admin console under **Security → API controls → App access control**.

Gmail allows about 2,000 recipients a day from a Workspace account and 500 from a personal one.

### 4. Publish the app on GitHub Pages

1. **Turn on Pages.** In the GitHub repo, go to **Settings → Pages** and set **Source** to **GitHub Actions**.
2. **Add the variables.** Under **Settings → Secrets and variables → Actions → Variables**, add these. They're *variables*, not secrets; both values are public.
   - `VITE_SUPABASE_URL`: from Supabase **Settings → API**.
   - `VITE_SUPABASE_ANON_KEY`: the publishable (anon) key from the same page.
   - `VITE_GOOGLE_CLIENT_ID`: optional. It turns on Gmail sending for investor updates (step 3).
   - `VITE_LEGAL_NAME`, `VITE_LEGAL_EMAIL`, `VITE_LEGAL_JURISDICTION`: optional but recommended. They put the operator's name, a contact email and the governing law on the privacy policy (`/privacy`) and terms of service (`/terms`). The app links both from the sign-in page and the sidebar. Use their full URLs, for example `https://avoronsky.github.io/venture/privacy`, on Google's consent screen under **Branding**.
   - `VITE_BASE_PATH`: only if the app is served from a path other than `/venture/`. For example, use `/` for a custom domain or a repo named `<user>.github.io`.
3. **Deploy.** Push to `main`, or run **Actions → Build & Deploy → Run workflow**. The app appears at `https://<user>.github.io/<repo>/`.

The workflow runs type checking, lint, tests, the build and the [database tests](#run-it-locally) on every pull request, and deploys on every push to `main`. Changes to Markdown files, `docs/` or `supabase/` alone don't trigger a deploy. The build writes `404.html` as a copy of `index.html` so links straight to a page, such as `/venture/investors/<id>`, work on Pages.

### Other hosts

Any static host works: Vercel, Netlify, Cloudflare Pages or Firebase Hosting.

- **Build command:** `npm run build`
- **Output folder:** `dist`
- **Environment variables:** the same as above
- **Rewrite rule:** send every path to `index.html`

Add the new URL to Supabase's Site URL and Redirect URLs.

### Changing the database later

Don't edit a migration file once a database has run it. Add a new file to `supabase/migrations/` whose name starts with a later timestamp, for example `20261215000000_add_tags.sql`, containing only the change. When it's merged to `main`, the workflow below applies it. Without the workflow, run it yourself in the SQL Editor.

### Run migrations automatically

`.github/workflows/migrate.yml` runs `supabase db push` when files in `supabase/migrations/` (or the workflow itself) change on `main`. You can also start it by hand under **Actions → Apply database migrations → Run workflow**. It applies only the files the database hasn't run yet, and skips with a notice until you add one secret:

- `SUPABASE_DB_URL`: in Supabase, click **Connect** and copy the **Session pooler** connection string, then put your database password in it. If the password has characters like `@`, `:`, `/`, `#` or `%`, URL-encode them.

Use the session pooler, not the direct connection. The direct address, `db.<ref>.supabase.co`, is IPv6 only, and GitHub's runners can't reach it. The pooler's host looks like `aws-….pooler.supabase.com`, and its user is `postgres.<ref>`. If the secret holds the direct connection string, the workflow stops and says so.

Let only one system apply migrations. If Supabase's own GitHub integration is connected to this repo and deploys to production, turn that off, or remove this workflow.

The CLI tracks what it has applied in `supabase_migrations.schema_migrations`. If your database was set up by hand in the SQL Editor, record the files it already has before the first run. Otherwise the workflow tries to create everything again and fails. Run this in the SQL Editor, listing every file you've already run:

```sql
create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations (version text not null primary key, statements text[], name text);
insert into supabase_migrations.schema_migrations (version, name) values
  ('20261031200000', 'schema')   -- add a row for each migration already applied
on conflict (version) do nothing;
```

That table must not list versions that have no file in `supabase/migrations/`. If it does, `db push` refuses to run. Delete those rows; this only removes history entries, not tables or data.

## Run it locally

```sh
cp .env.example .env   # fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (VITE_GOOGLE_CLIENT_ID and VITE_LEGAL_* are optional)
npm install
npm run dev            # http://localhost:8087
```

The local app uses the same Supabase project as the deployed one unless you point it at another.

Run the same checks CI runs:

```sh
npm run typecheck
npm run lint
npm test               # Node's built-in test runner over src/lib/*.test.ts
npm run build
```

`supabase/tests/run.sh` applies every migration to a new database and tests the access rules. It needs a local or throwaway Postgres server, set with the usual `PGHOST`, `PGUSER` and `PGPASSWORD` variables. CI runs it too. Don't point it at your Supabase project.

## How it's built

- **React 19 + TypeScript**, built with **Vite** using `@vitejs/plugin-react-swc`.
- **Tailwind CSS v4.** The theme tokens for light and dark live in `src/index.css`.
- **shadcn/ui** on Radix, with `lucide-react` icons and `sonner` toasts.
- **TanStack Query** for server data. Stage moves update the screen right away and roll back if the save fails.
- **react-hook-form + zod** for forms, **react-router-dom** for routing, and `next-themes` for light and dark mode.
- **Supabase:**
  - Postgres with row level security.
  - Triggers keep the activity log and the investor database up to date.
  - Functions create organizations and rounds, and run the send steps for investor updates: freeze the draft, list the recipients, record each delivery, and settle the status.
  - The cap table stores only what happened: ledger entries, SAFE terms and grant terms. Ownership, SAFE conversion and vesting are worked out in the browser from those. The database guards the limits: no negative holdings, no grants beyond the pool, no exercises beyond the grant.
  - A `my_equity` function returns the signed-in person's own signed grants, matched by email. They have no access to the tables behind it.
  - Realtime updates refresh every teammate's screen when someone changes the pipeline, and show investor update deliveries as they happen.
- **Gmail:** Google Identity Services gives the browser a short-lived `gmail.send` token. The app builds each message itself (multipart text and HTML, UTF-8) and sends it through the Gmail API's `messages.send`.

```
src/
  App.tsx                        providers and routes
  index.css                      Tailwind v4 theme (light and dark)
  components/AppShell.tsx        sidebar: organization switcher, rounds, investor updates and cap table (owners), my equity, investor database
  components/OwnerOnly.tsx       sends non-owners away from owner-only pages
  components/LegalPage.tsx       layout for the privacy policy and terms
  components/pipeline/           Board, InvestorTable, InvestorSheet, RaiseMeter, FollowUps,
                                 RoundSheet, NewRoundForm, DatabaseNameInput (picker from your database)
  components/database/           MyInvestorSheet
  components/comments/           CommentTimeline, shared by pipelines and the database
  components/contacts/           ContactsEditor and InvestorLinks, shared by pipelines and the database
  components/updates/            Composer, SentUpdate, EmailFrame (preview and visual editor), PipelinePicker
  components/PageTabs.tsx        tabs between the pages of investor updates and of the cap table
  components/equity/             forms for holders, share classes, ledger entries, pools, SAFEs and option grants;
                                 GrantFacts (shared with My equity), VestingTimeline
  components/ui/                 shadcn/ui primitives
  hooks/                         useAuth, useOrganizations, useOrg, useRounds, useCurrentRound,
                                 usePipeline (queries, mutations, realtime), useMyInvestors,
                                 useUpdates (lists, updates, sending), useGmail, useSendRunner,
                                 useEquity (cap table, SAFEs, options, my equity)
  lib/                           pure helpers with unit tests: stages and money, comments, contacts, rounds, websites, CSV,
                                 email placeholders, pasted recipients, MIME messages; gmail.ts talks to Google;
                                 updateBuilder.ts is the step-by-step builder (steps, email, carry-over); legal.ts holds the operator details;
                                 equity.ts, safes.ts, vesting.ts, holdings.ts, calendar.ts and round.ts hold the cap table maths
  pages/                         Auth, Home, Organizations, Pipeline, InvestorDatabase, OrgSettings,
                                 Updates, UpdatePage, RecipientLists, CapTable, Safes, Options, VestingCalendar,
                                 RoundModel, MyEquity, Privacy, Terms
supabase/tests/                  database tests: access rules, the share ledger, SAFEs and option grants
supabase/migrations/             the database schema (tables, triggers, access rules, realtime), then any later changes
docs/screenshots/                images used in this README
.github/workflows/               CI, GitHub Pages deploy, database migrations
```

| Page address | Shows |
|--------------|-------|
| `/auth` | Sign in with Google |
| `/privacy`, `/terms` | Privacy policy and terms of service. Public, no sign-in needed |
| `/` | Your last-used organization, your option grants if you have no organization, or setup for a new user |
| `/orgs` | Your organizations, and a form to create a new one |
| `/o/:orgId` | The last-used round of that organization |
| `/o/:orgId/r/:roundId` | The pipeline for one round |
| `/o/:orgId/r/:roundId/investors/:id` | The pipeline with an investor open. This is a link you can share. `new` opens the add form |
| `/o/:orgId/updates` | Investor updates: drafts and everything sent. Owners only, like the next two |
| `/o/:orgId/updates/:id` | A draft in the composer, or a sent update with who received it |
| `/o/:orgId/updates/lists`, `/o/:orgId/updates/lists/:id` | Recipient lists for investor updates. `new` opens the create form. The old `/o/:orgId/lists` addresses redirect here |
| `/o/:orgId/equity` | Cap table and share ledger. Owners only |
| `/o/:orgId/equity/safes` | SAFEs. Owners only. `?investor=<id>` opens the add form for that pipeline investor |
| `/o/:orgId/equity/options` | Option pools and grants. Owners only |
| `/o/:orgId/equity/calendar` | Vesting calendar. Owners only |
| `/o/:orgId/equity/round` | Models a new round. Owners only |
| `/my-equity` | The signed-in user's own signed option grants, in any organization |
| `/o/:orgId/settings` | Organization name, main currency (used by every round), people with access, leave or delete |
| `/investors`, `/investors/:id` | Your private investor database |

The stage weights for the weighted pipeline are in `STAGES` in `src/lib/pipeline.ts`:

| Target | Contacted | First meeting | Diligence | Partner / IC | Term sheet | Committed | Closed |
|--------|-----------|---------------|-----------|--------------|------------|-----------|--------|
| 2%     | 5%        | 10%           | 25%       | 45%          | 75%        | 95%       | 100%   |

Stage changes and newly added investors are written to the activity log by database triggers, so the history stays consistent no matter which client made the change.
