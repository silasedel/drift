// DRIFT WORLD — online leaderboard settings.
// sharedObjectId: the public board on api.restful-api.dev (no account needed; created 2026-12-02). This is what's live, but
// it allows only 50 requests a day per internet address and players posting at the same moment can overwrite each other.
// [lb2] For a board every player reliably reaches, paste a Supabase project URL and its publishable (anon) key below:
// docs/LEADERBOARD_SETUP.md, steps 1-3. Supabase, when filled in, takes priority. Only ever the publishable / anon key here,
// never the service_role or secret key. All empty = scores on this device only.
export default { sharedObjectId: 'ff808181a2289a8e01a23a76be3665fc', supabaseUrl: '', supabaseAnonKey: '' };
