# Online leaderboard setup (Supabase)

Until this is done, the leaderboard works per device (localStorage) and the screens read "THIS DEVICE".
After it is done, every player of the GitHub Pages build shares one board per map.

## 1. Create the project

1. Sign in at https://supabase.com and create a new project (any name and region; the free tier is enough).
2. Wait until the project finishes provisioning.

## 2. Create the table and policies

Open **SQL Editor → New query**, paste everything below and press **Run**.

```sql
-- DRIFT WORLD leaderboard
create table if not exists public.scores (
  id          bigint generated always as identity primary key,
  map         text        not null,
  name        text        not null,
  score       integer     not null,
  car         text        not null default '',
  created_at  timestamptz not null default now(),

  -- keep these in step with src/drift/namefilter.js and src/drift/leaderboard.js
  constraint scores_map_check   check (map in ('harbor', 'valley', 'heights', 'coast', 'redrock', 'city', 'sakura', 'island', 'circuit_lap', 'cota_lap')),
  constraint scores_name_check  check (char_length(name) between 2 and 12 and name ~ '^[A-Za-z0-9 _-]+$'),
  constraint scores_score_check check (score between 1 and 1000000),
  constraint scores_car_check   check (char_length(car) <= 40)
);

create index if not exists scores_map_score_idx on public.scores (map, score desc, created_at);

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
    and map in ('harbor', 'valley', 'heights', 'coast', 'redrock', 'city', 'sakura', 'island', 'circuit_lap', 'cota_lap')
  );

-- only what the game needs: no update or delete for anon
revoke all on public.scores from anon;
grant select, insert on public.scores to anon;
```

Notes:
- There are no update or delete policies, so with row-level security on, the anon key cannot edit or remove rows.
  To moderate, delete rows yourself in **Table Editor → scores** (you are signed in as the owner there).
- If you add a map to the game, add its id to both `map in (...)` lists (drop and re-create the constraint and the policy).
- Circuits (`circuit`, `cota`) rank lap times on boards named `<map>_lap`. The time is stored as a score,
  `1000000 - milliseconds`, so the usual `score desc` order puts the fastest lap first.
- The game also re-checks every name it displays, so a name that slips past the database is shown as `PLAYER`.

## 3. Copy the URL and anon key into the game

1. In Supabase open **Project Settings → API** (on newer dashboards: **Project Settings → Data API** for the URL and
   **API Keys** for the key).
2. Copy the **Project URL**, for example `https://abcdefghijkl.supabase.co`.
3. Copy the **anon public** key (a long string starting with `eyJ...`, or a `sb_publishable_...` key). Do **not** use the
   `service_role` / secret key: it bypasses row-level security and would be visible to everyone in the built site.
4. Open `src/drift/leaderboard.config.js` and fill in both values:

   ```js
   export default { supabaseUrl: 'https://abcdefghijkl.supabase.co', supabaseAnonKey: 'eyJhbGciOi...' };
   ```

5. Rebuild and deploy as usual. The menus now read "TOP 10" without "THIS DEVICE", and scores go to Supabase.

## 4. Check it

- Run the game, finish a run on any map except THE LOT, enter a name and press SUBMIT.
- In Supabase, **Table Editor → scores** should show the new row.
- Or from a terminal (replace both values):

  ```sh
  curl "https://abcdefghijkl.supabase.co/rest/v1/scores?map=eq.valley&order=score.desc&limit=5" \
    -H "apikey: YOUR_ANON_KEY" -H "Authorization: Bearer YOUR_ANON_KEY"
  ```

## What the game sends

- Read: `GET /rest/v1/scores?select=name,score,car,created_at&map=eq.<map>&order=score.desc,created_at.asc&limit=<n>`
- Write: `POST /rest/v1/scores` with `{ "map", "name", "score", "car" }` and `Prefer: return=minimal`
- Both send the headers `apikey: <anon>` and `Authorization: Bearer <anon>`.
- Loop maps (THE RING, SKYREACH CIRCUIT) post their best lap of the session; the other maps post the run score.

## Limits to know about

The anon key is public, so a determined person can still post a fake score directly to the API within the
constraints above. The client allows one submit per finished run, but that is not a server-side guarantee. If cheating
becomes a problem, the next step is an Edge Function that validates runs, or periodic manual cleanup.
