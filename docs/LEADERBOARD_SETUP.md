# Online leaderboard setup

Every player's runs go to one public board per map, and every player sees everyone's scores (each player once, with
their best; your own best is highlighted). `src/drift/leaderboard.js` picks the first backend that is set up in
`src/drift/leaderboard.config.js`:

| Backend | Needs | How sturdy |
| --- | --- | --- |
| **Supabase** (`supabaseUrl` + `supabaseAnonKey`) | a free Supabase project (steps below, about 10 minutes) | A real table. Each run is one INSERT, so players never overwrite each other. There is no daily cap that the game can reach. **Recommended.** |
| **Shared object** (`sharedObjectId`) | nothing (this is what's live now) | One JSON object on the free `api.restful-api.dev`. It allows **50 requests a day per internet address**, every post is read-modify-write (two players posting at the same moment can overwrite each other), and anyone can edit or delete the object. The game copes (see below), but it can't be made reliable. |
| **This device** | nothing | `localStorage` only. Used when neither is set, and always by automated test browsers. |

Every run is also kept on the player's own device, so their runs always show on their own screen even when the online
board can't be reached.

## Why scores stopped reaching the board (Dec 3 to Dec 5, 2026)

The live board (`ff808181a2289a8e01a23a76be3665fc`) last changed at 2026-12-03 21:31 UTC. The request shape had not
changed, CORS was fine, and on Dec 6 the object still accepted a PUT from this machine. Writes stopped because of how
the old client used the free store's quota:

1. **The free store allows 50 requests a day per address.** The old client spent 2 or 3 per finished run (a read to rank
   the run, then a fresh read and a write to post it), plus a read per LEADERBOARDS visit. A normal session used up the
   day's allowance. So did anything else on the same network, such as dev and test browsers that aren't flagged as
   automated (the Claude Browser pane reports `navigator.webdriver = false`) and scripts that read the board.
2. **Failures went silently to "this device".** After `d664075`, a failed read or write saved the run to `localStorage`
   and showed the device's board (the small "THIS DEVICE" tag was the only sign). Nothing retried it later.
3. **Device-only runs were resent only with a later post to the same map,** and only if that post got through. Once a
   day's quota was gone, every later run that day also stayed on the device.

## What the client does now (`[lb2]`)

- **It reads less.** The shared board is one read for all maps, cached for 3 minutes in memory and in `localStorage`, so
  reloads and menu visits cost nothing.
- **It posts only a new best.** A run goes up only when it beats that player's best on that board. A typical run costs 0
  or 1 requests, and a new best costs 2.
- **Runs that can't be posted wait in an outbox.** When a post fails, the run waits on the device. The outbox goes up in
  one write at the next chance, whatever map is being played.
- **A post another player overwrote is sent again.** A post stays in the outbox until a later read shows it on the board.
  If the read shows it missing, the run is posted again.
- **Errors make it back off for 20 minutes.** After a quota error or an outage, the client stops calling the store. The
  board shows the last copy it read, tagged "SAVED COPY", instead of hammering the store.
- **It sends up older device-only runs once.** On first load, each device sends the best of the runs that older builds
  kept only on the device.
- **Boards list each player once, best first.** The LEADERBOARDS page shows name, car, date and score (or lap time), and
  your own row is highlighted.
- **Every ranked map is posted.** Score boards: `harbor`, `valley`, `vine`, `heights`, `coast`, `highland`, `redrock`,
  `city`, `ring`, `island`, `sakura`, `karst`. Lap-time boards for circuits: `circuit_lap`, `cota_lap`, `outback_lap`.
  The practice maps (`pg`, `lot`, `airfield`) are free roam with no score, so they have no board.

The client can't fix the shared store's 50-a-day cap or its overwrites. Supabase removes both.

## Move the board to Supabase (recommended)

### 1. Create the project

1. Go to https://supabase.com, click **Start your project**, and sign in (GitHub sign-in is fine).
2. Click **New project**. Pick your organization, enter any name (for example `drift-world`), set a database password
   (store it in your password manager; the game never uses it), pick the region nearest you, and keep the **Free** plan.
   Click **Create new project**.
3. Wait until the dashboard says the project is ready (1 to 2 minutes).

### 2. Create the table, the view and the access rules

In the left sidebar open **SQL Editor**, click **New query**, paste everything below, then click **Run**. It should say
"Success. No rows returned".

```sql
-- DRIFT WORLD leaderboard
create table if not exists public.scores (
  id          bigint generated always as identity primary key,
  map         text        not null,
  name        text        not null,
  score       integer     not null,
  car         text        not null default '',
  created_at  timestamptz not null default now(),

  -- keep these in step with src/drift/namefilter.js and src/drift/leaderboard.js.
  -- Any map id is accepted (lowercase letters and digits, optional _lap), so new maps need no change here.
  constraint scores_map_check   check (map ~ '^[a-z0-9]{2,20}(_lap)?$'),
  constraint scores_name_check  check (char_length(name) between 2 and 12 and name ~ '^[A-Za-z0-9 _-]+$'),
  constraint scores_score_check check (score between 1 and 1000000),
  constraint scores_car_check   check (char_length(car) <= 40)
);

create index if not exists scores_map_score_idx on public.scores (map, score desc, created_at);

-- each player's best per map (what the boards list)
create or replace view public.scores_best with (security_invoker = on) as
  select distinct on (map, lower(name)) map, name, score, car, created_at
  from public.scores
  order by map, lower(name), score desc, created_at asc;

-- row-level security: the public (anon) key may read and add rows, never change or delete them
alter table public.scores enable row level security;

drop policy if exists "anon can read scores" on public.scores;
create policy "anon can read scores"
  on public.scores for select
  to anon
  using (true);

drop policy if exists "anon can add scores" on public.scores;
create policy "anon can add scores"
  on public.scores for insert
  to anon
  with check (
    char_length(name) between 2 and 12
    and name ~ '^[A-Za-z0-9 _-]+$'
    and score between 1 and 1000000
    and map ~ '^[a-z0-9]{2,20}(_lap)?$'
    and char_length(car) <= 40
  );

-- only what the game needs: no update or delete for anon
revoke all on public.scores from anon;
grant select, insert on public.scores to anon;
grant select on public.scores_best to anon;
```

Notes:
- If an older version of this table already exists (from the earlier version of this guide), run this first, then the
  block above:
  `alter table public.scores drop constraint if exists scores_map_check;`
- There are no update or delete policies, so the public key can't edit or remove rows. To moderate, delete rows yourself in
  **Table Editor → scores** (you're signed in as the owner there).

### 3. Put the two values in the game

1. In the dashboard open **Project Settings** (the gear at the bottom of the sidebar).
   - **Data API** (or **API** on older dashboards): copy the **Project URL**, which looks like `https://abcdefghijkl.supabase.co`.
   - **API Keys**: copy the **publishable** key (`sb_publishable_...`). On older dashboards it's the **anon public** key, a
     long string starting with `eyJ`.
   - **Never** copy the `service_role` or **secret** key. It bypasses row-level security, and anything in the repo ends
     up public in the built site.
2. Open `src/drift/leaderboard.config.js` and fill in the two empty strings. Leave `sharedObjectId` as it is.

   ```js
   export default { sharedObjectId: 'ff808181a2289a8e01a23a76be3665fc', supabaseUrl: 'https://abcdefghijkl.supabase.co', supabaseAnonKey: 'sb_publishable_...' };
   ```

3. Build and publish as usual (`docs/TESTING_AND_PUBLISHING.md`).

### 4. Check it

- Play any map except the practice maps, then finish it. The results screen's LEADERBOARD column has no "THIS DEVICE" or
  "SAVED COPY" tag.
- In Supabase, **Table Editor → scores** shows the run. Every player's device also sends the runs it kept locally at its
  first load, so older runs show up as people play.
- To check from a terminal, replace both values:

  ```sh
  curl "https://abcdefghijkl.supabase.co/rest/v1/scores_best?map=eq.valley&order=score.desc&limit=10" -H "apikey: YOUR_PUBLISHABLE_KEY"
  ```

- To carry the 6 rows from the old shared board over, paste them in **SQL Editor**:

  ```sql
  insert into public.scores (map, name, score, car, created_at) values
    ('harbor', 'silas', 1406, 'Hoshi Spindle RE', '2026-12-03T14:06:07Z'),
    ('harbor', 'silas',  553, 'Hoshi Spindle RE', '2026-12-03T21:09:18Z'),
    ('heights','silas', 1034, 'Hoshi Spindle RE', '2026-12-03T19:19:52Z'),
    ('valley', 'Oligga',8968, 'Kessler Sturm RS', '2026-12-03T19:49:35Z'),
    ('valley', 'silas',  158, 'Hoshi Spindle RE', '2026-12-03T21:11:32Z'),
    ('coast',  'silas',   67, 'Kessler Rival GT', '2026-12-03T21:31:12Z');
  ```

## What the game sends

- **Supabase**
  - Read: `GET /rest/v1/scores_best?select=name,score,car,created_at&map=eq.<board>&order=score.desc,created_at.asc&limit=50`.
    If the view is missing, it falls back to the `scores` table.
  - Write: `POST /rest/v1/scores` with an array of `{ map, name, score, car }` and `Prefer: return=minimal`.
  - Headers: `apikey: <key>`, plus `Authorization: Bearer <key>` when the key is a legacy `eyJ...` JWT.
- **Shared object:** `GET` and `PUT https://api.restful-api.dev/objects/<id>` with `{ name, data: { v: 1, maps: { <board>: [rows] } } }`.
  Each board keeps the best 50 rows, with at most 3 per player.
- Circuits post their best lap of the session to `<map>_lap`. The time is stored as a score, `1000000 - milliseconds`,
  so higher is faster everywhere.

## Limits to know about

The public key is public, so a determined person can still post a fake score straight to the API within the constraints
above. The client allows one submit per finished run, but that isn't a server-side guarantee. If cheating becomes a
problem, the next step is a Supabase Edge Function that checks runs, or occasional manual cleanup in the Table Editor.

## Tests

- `node dev/lb_test.mjs [saved-board.json]` runs the client against in-memory doubles of both backends (never the live
  board). It covers every ranked map, everyone seeing everyone, best-only posting, the quota back-off, a lost write being
  resent, device-only runs going up, and existing rows being kept.
- Browser tests run as automated browsers (`navigator.webdriver`), and those never touch an online board. A test that
  mocks the network (like `dev/qa_career.mjs`) can opt in.
