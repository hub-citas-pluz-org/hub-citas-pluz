// Edge Function: genera el código con otp_enviar (service_role) y lo envía por SMS con Twilio.
// Secretos: TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM (supabase secrets set ...).
import { createClient } from 'npm:@supabase/supabase-js@2.120.0';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const { phone } = await req.json();
    if (!/^9\d{8}$/.test(String(phone))) return new Response(JSON.stringify({ error: 'Celular no válido' }), { status: 400, headers: cors });
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: code, error } = await sb.rpc('otp_enviar', { p_celular: phone });
    if (error) return new Response(JSON.stringify({ error: error.message }), { status: 429, headers: cors });
    const sid = Deno.env.get('TWILIO_ACCOUNT_SID')!, tok = Deno.env.get('TWILIO_AUTH_TOKEN')!;
    const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: 'POST',
      headers: { Authorization: 'Basic ' + btoa(sid + ':' + tok), 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ To: '+51' + phone, From: Deno.env.get('TWILIO_FROM')!, Body: `Tu código para agendar tu visita técnica es ${code}. Vence en 10 minutos.` })
    });
    if (!r.ok) return new Response(JSON.stringify({ error: 'No se pudo enviar el SMS' }), { status: 502, headers: cors });
    return new Response(JSON.stringify({ ok: true }), { headers: { ...cors, 'Content-Type': 'application/json' } });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), { status: 500, headers: cors });
  }
});
