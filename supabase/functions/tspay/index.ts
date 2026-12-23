import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { handleTribute } from "./tribute.ts";

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-signature, x-timestamp",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

const retiredResponse = () =>
  new Response(
    JSON.stringify({
      error: "TsPay has been retired. Schood payments now use Click.",
      error_code: "tspay_retired",
      replacement_provider: "click",
      replacement_function: "click",
    }),
    {
      status: 410,
      headers: {
        "Content-Type": "application/json",
        ...corsHeaders,
      },
    },
  );

serve((req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: corsHeaders });
  }

  // Everything under /tribute/ is the live Tribute connection; TsPay itself stays retired.
  if (new URL(req.url).pathname.includes("/tribute/")) {
    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    return handleTribute(req, {
      apiKey: Deno.env.get("TRIBUTE_API_KEY")?.trim() || null,
      rpc: (name, args) => supabase.rpc(name, args),
      userIdFor: async (token) => (await supabase.auth.getUser(token)).data?.user?.id ?? null,
      log: (event, detail) => console.info(JSON.stringify({ event, ...detail })),
    });
  }

  return retiredResponse();
});
