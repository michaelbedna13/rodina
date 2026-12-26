// Registrace na rodinný web. Založí účet jen tomu, kdo zná kód rodiny,
// takže obecná registrace v projektu může zůstat vypnutá.
// Běží bez kontroly JWT: volá ji člověk, který účet ještě nemá, a ověřením je kód.
import { createClient } from 'npm:@supabase/supabase-js@2';

const WEBY = ['https://michaelbedna13.github.io', 'http://localhost:4173', 'http://localhost:5173'];

const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function otisk(text: string) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('').slice(0, 32);
}

Deno.serve(async (req: Request) => {
  const puvod = req.headers.get('origin') ?? '';
  const hlavicky: Record<string, string> = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': WEBY.includes(puvod) ? puvod : WEBY[0],
    'Access-Control-Allow-Headers': 'content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
  const odpoved = (status: number, telo: unknown) => new Response(JSON.stringify(telo), { status, headers: hlavicky });

  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: hlavicky });
  if (req.method !== 'POST') return odpoved(405, { chyba: 'metoda' });

  const d = await req.json().catch(() => null);
  const text = (x: unknown) => (typeof x === 'string' ? x : '');
  const jmeno = text(d?.jmeno).trim();
  const email = text(d?.email).trim().toLowerCase();
  const heslo = text(d?.heslo);
  const kod = text(d?.kod);
  if (!jmeno || jmeno.length > 40 || !kod || kod.length > 100) return odpoved(400, { chyba: 'udaje' });
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return odpoved(400, { chyba: 'email' });
  if (heslo.length < 6 || new TextEncoder().encode(heslo).length > 72) return odpoved(400, { chyba: 'heslo' });

  const adresa = req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'neznama';
  const { data: overeni, error: chybaKodu } = await sb.rpc('rodina_overit_kod', { p_kod: kod, p_odkud: await otisk(adresa) });
  if (chybaKodu) {
    console.error('overeni kodu', chybaKodu.message);
    return odpoved(500, { chyba: 'server' });
  }
  if (overeni === 'moc') return odpoved(429, { chyba: 'moc' });
  if (overeni !== 'ok') return odpoved(403, { chyba: 'kod' });

  const { data: ucet, error } = await sb.auth.admin.createUser({
    email,
    password: heslo,
    email_confirm: true,
    user_metadata: { jmeno },
  });
  if (error) {
    if (error.code === 'email_exists') return odpoved(409, { chyba: 'existuje' });
    if (error.code === 'weak_password') return odpoved(400, { chyba: 'heslo' });
    if (error.code === 'validation_failed' || error.code === 'email_address_invalid') return odpoved(400, { chyba: 'email' });
    console.error('zalozeni uctu', error.code, error.message);
    return odpoved(500, { chyba: 'server' });
  }

  const { error: chybaClena } = await sb.rpc('rodina_prijmout', { p_user: ucet.user.id, p_jmeno: jmeno });
  if (chybaClena) {
    // účet bez členství by jen překážel při dalším pokusu
    console.error('prijeti clena', chybaClena.message);
    await sb.auth.admin.deleteUser(ucet.user.id);
    return odpoved(500, { chyba: 'server' });
  }
  return odpoved(200, { ok: true });
});
