import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

const AUDIO_BUCKET = "action-comms-audio";
const CLEANUP_BATCH_SIZE = 100;
const AUDIO_PATH_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webm$/i;

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function matchesSecret(provided: string | null, expected: string) {
  if (!provided || !expected) return false;
  const encoder = new TextEncoder();
  const providedBytes = encoder.encode(provided);
  const expectedBytes = encoder.encode(expected);
  if (providedBytes.length !== expectedBytes.length) return false;

  let mismatch = 0;
  for (let index = 0; index < expectedBytes.length; index += 1) {
    mismatch |= providedBytes[index] ^ expectedBytes[index];
  }
  return mismatch === 0;
}

Deno.serve(async (request) => {
  if (request.method !== "POST") {
    return jsonResponse({ error: "Method not allowed." }, 405);
  }

  const cleanupSecret = Deno.env.get("ACTION_COMMS_CLEANUP_SECRET") ?? "";
  if (!matchesSecret(request.headers.get("x-action-comms-cleanup-secret"), cleanupSecret)) {
    return jsonResponse({ error: "Unauthorized." }, 401);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    console.error("Action Comms cleanup is missing Supabase server credentials.");
    return jsonResponse({ error: "Cleanup is not configured." }, 503);
  }

  try {
    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
    });
    const { data: queuedObjects, error: queueReadError } = await supabase
      .from("comms_cleanup_queue")
      .select("audio_path")
      .order("queued_at", { ascending: true })
      .limit(CLEANUP_BATCH_SIZE);
    if (queueReadError) throw queueReadError;

    const paths = [...new Set((queuedObjects ?? []).map(({ audio_path }) => audio_path))];
    if (!paths.length) return jsonResponse({ ok: true, removed: 0 });
    if (paths.some((path) => !AUDIO_PATH_PATTERN.test(path))) {
      console.error("Action Comms cleanup found an invalid queued object path.");
      return jsonResponse({ error: "Cleanup queue contains an invalid object path." }, 500);
    }

    const { error: storageError } = await supabase.storage.from(AUDIO_BUCKET).remove(paths);
    if (storageError) throw storageError;

    const { error: queueDeleteError } = await supabase
      .from("comms_cleanup_queue")
      .delete()
      .in("audio_path", paths);
    if (queueDeleteError) throw queueDeleteError;

    return jsonResponse({ ok: true, removed: paths.length });
  } catch (error) {
    console.error("Action Comms queued audio cleanup failed.", error);
    return jsonResponse({ error: "Could not finish queued audio cleanup." }, 500);
  }
});
