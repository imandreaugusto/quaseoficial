// Optional inline values; leave blank to use the platform's public runtime config.
// SUPABASE_ANON_KEY is public and protected by RLS. Never place a service-role key here.
const SUPABASE_URL = "";
const SUPABASE_ANON_KEY = "";
// Keep these profile fields aligned with public.brazilian_friends_users.
const PROFILE_COLUMNS = {
  id: "id",
  name: "full_name",
  photo: "photo_url",
  city: "profile_city",
  state: "profile_state",
};
const ADMIN_EMAIL = "andrejrcardoso93@gmail.com";
const AUDIO_BUCKET = "action-comms-audio";
const PRIVATE_REPLAY_SECONDS = 5 * 60;
const GROUP_AUDIO_SECONDS = 24 * 60 * 60;

function readStoredConfig() {
  try {
    const config = JSON.parse(localStorage.getItem("bia_supabase_public_config") || "{}");
    if (config.url && config.anonKey) return { url: config.url, anonKey: config.anonKey };
  } catch (error) {
    console.warn("Could not read the saved public Supabase configuration.", error);
  }
  return null;
}

async function loadSupabaseConfig() {
  if (SUPABASE_URL && SUPABASE_ANON_KEY) {
    return { url: SUPABASE_URL, anonKey: SUPABASE_ANON_KEY };
  }
  const saved = readStoredConfig();
  if (saved) return saved;

  const response = await fetch(new URL("/api/public-config", window.location.origin), {
    credentials: "same-origin",
  });
  if (!response.ok) {
    throw new Error("Supabase não está configurado neste navegador. Entre pela plataforma ou configure a URL e a chave pública.");
  }
  const config = await response.json();
  if (!config.url || !config.anonKey) {
    throw new Error("A configuração pública do Supabase não foi encontrada no servidor.");
  }
  localStorage.setItem("bia_supabase_public_config", JSON.stringify(config));
  return { url: config.url, anonKey: config.anonKey };
}

function subscribe(channel) {
  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      reject(new Error("O Realtime do Supabase não respondeu a tempo."));
    }, 10_000);

    channel.subscribe((status, error) => {
      if (status === "SUBSCRIBED") {
        window.clearTimeout(timeout);
        resolve(channel);
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        window.clearTimeout(timeout);
        reject(error || new Error(`Realtime encerrou a inscrição: ${status}.`));
      }
    });
  });
}

function readPresence(channel) {
  const users = {};
  for (const [presenceKey, entries] of Object.entries(channel.presenceState())) {
    const entry = entries[entries.length - 1];
    if (entry?.user_id) users[entry.user_id] = entry;
    else if (entry) users[presenceKey] = entry;
  }
  return users;
}

function mapProfile(profile, status = {}) {
  return {
    id: profile[PROFILE_COLUMNS.id],
    userId: profile[PROFILE_COLUMNS.id],
    name: profile[PROFILE_COLUMNS.name] || "Brazilian in Action learner",
    photoUrl: profile[PROFILE_COLUMNS.photo] || "",
    city: profile[PROFILE_COLUMNS.city] || "",
    state: profile[PROFILE_COLUMNS.state] || "",
    bio: status.custom_bio || profile.status_message || "",
    status: status.status || "offline",
    isChannel: false,
  };
}

async function fetchAllPages(buildQuery, pageSize = 1000) {
  const rows = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await buildQuery().range(from, from + pageSize - 1);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < pageSize) return rows;
  }
}

function channelTopic(slug) {
  return `action-comms:channel:${slug}`;
}

function dmTopic(userId, friendId) {
  return `action-comms:dm:${[userId, friendId].sort().join(":")}`;
}

export async function connectActionComms({
  onFriends,
  onChannels,
  onPresence,
  onMessage,
  onError,
} = {}) {
  const sdk = window.supabase;
  if (!sdk?.createClient) {
    throw new Error("O SDK do Supabase não carregou. Verifique a conexão e o CDN.");
  }

  const config = await loadSupabaseConfig();
  const client = sdk.createClient(config.url, config.anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  const { data: userData, error: userError } = await client.auth.getUser();
  if (userError) throw userError;
  const user = userData.user;
  if (!user?.id) throw new Error("Entre na plataforma com sua conta Google para conectar o Action Comms.");
  const userId = user.id;
  const isAdmin = (user.email || "").toLowerCase() === ADMIN_EMAIL.toLowerCase();

  const profileFields = [
    PROFILE_COLUMNS.id,
    PROFILE_COLUMNS.name,
    PROFILE_COLUMNS.photo,
    PROFILE_COLUMNS.city,
    PROFILE_COLUMNS.state,
    "status_message",
  ].join(",");
  const [profiles, selfResult, statuses, channels] = await Promise.all([
    fetchAllPages(() => client
      .from("brazilian_friends_users")
      .select(profileFields)
      .neq(PROFILE_COLUMNS.id, userId)
      .order(PROFILE_COLUMNS.name, { ascending: true })
      .order(PROFILE_COLUMNS.id, { ascending: true })),
    client
      .from("brazilian_friends_users")
      .select(profileFields)
      .eq(PROFILE_COLUMNS.id, userId)
      .maybeSingle(),
    fetchAllPages(() => client
      .from("comms_status")
      .select("user_id,status,custom_bio,updated_at")
      .order("user_id", { ascending: true })),
    fetchAllPages(() => client
      .from("comms_channels")
      .select("slug,name,description,created_at")
      .order("name", { ascending: true })
      .order("slug", { ascending: true })),
  ]);
  if (selfResult.error) throw selfResult.error;

  const statusByUserId = new Map(statuses.map((status) => [status.user_id, status]));
  const friends = profiles.map((profile) =>
    mapProfile(profile, statusByUserId.get(profile[PROFILE_COLUMNS.id]) || {}),
  );
  const currentProfile = selfResult.data ? mapProfile(selfResult.data, statusByUserId.get(userId) || {}) : null;
  onFriends?.(friends);
  onChannels?.(channels);

  let localStatus = "online";
  let localBio = statusByUserId.get(userId)?.custom_bio || "";
  let presenceReady = false;
  let presenceSnapshot = {};
  const presenceChannel = client.channel("action-comms:presence", {
    config: { presence: { key: userId } },
  });
  const publishPresence = () => {
    presenceSnapshot = readPresence(presenceChannel);
    onPresence?.({ presence: presenceSnapshot, statuses: statusByUserId });
  };
  const trackPresence = async () => {
    if (!presenceReady) return;
    const { error } = await presenceChannel.track({
      user_id: userId,
      status: localStatus,
      custom_bio: localBio,
      updated_at: new Date().toISOString(),
    });
    if (error) throw error;
  };
  presenceChannel
    .on("presence", { event: "sync" }, publishPresence)
    .on("presence", { event: "join" }, publishPresence)
    .on("presence", { event: "leave" }, publishPresence);
  await subscribe(presenceChannel);
  presenceReady = true;

  const { error: saveStatusError } = await client.from("comms_status").upsert({
    user_id: userId,
    status: localStatus,
    custom_bio: localBio,
    updated_at: new Date().toISOString(),
  }, { onConflict: "user_id" });
  if (saveStatusError) throw saveStatusError;
  await trackPresence();

  const inboxChannel = client.channel(`action-comms:inbox:${userId}`, {
    config: { private: true },
  });
  inboxChannel
    .on("postgres_changes", {
      event: "*",
      schema: "public",
      table: "comms_channels",
    }, async (payload) => {
      try {
        const channels = await fetchAllPages(() => client
          .from("comms_channels")
          .select("slug,name,description,created_at")
          .order("name", { ascending: true })
          .order("slug", { ascending: true }));
        onChannels?.(channels, payload);
      } catch (error) {
        onError?.(error);
      }
    })
    .on("postgres_changes", {
      event: "*",
      schema: "public",
      table: "comms_status",
    }, (payload) => {
      const row = payload.new || payload.old;
      if (payload.eventType === "DELETE") statusByUserId.delete(row.user_id);
      else statusByUserId.set(row.user_id, row);
      onPresence?.({ presence: presenceSnapshot, statuses: statusByUserId });
    })
    .on("postgres_changes", {
      event: "INSERT",
      schema: "public",
      table: "comms_messages",
    }, (payload) => {
      if (payload.new.sender_id !== userId) onMessage?.(payload.new);
    });
  await subscribe(inboxChannel);

  const recentMessages = await fetchAllPages(() => client
    .from("comms_messages")
    .select("*")
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .order("id", { ascending: false }));

  const messageIds = recentMessages.map((message) => message.id);
  let heardIds = new Set();
  if (messageIds.length) {
    for (let offset = 0; offset < messageIds.length; offset += 500) {
      const { data: receipts, error: receiptsError } = await client
        .from("comms_message_receipts")
        .select("message_id")
        .eq("user_id", userId)
        .in("message_id", messageIds.slice(offset, offset + 500));
      if (receiptsError) throw receiptsError;
      for (const receipt of receipts || []) heardIds.add(receipt.message_id);
    }
  }
  const pendingMessages = recentMessages.filter((message) =>
    message.sender_id !== userId &&
    (message.channel_slug !== null || message.receiver_id === userId) &&
    (
      !heardIds.has(message.id) ||
      (
        message.channel_slug === null &&
        message.receiver_id === userId &&
        message.replay_expires_at &&
        new Date(message.replay_expires_at).getTime() > Date.now()
      )
    ),
  ).map((message) => ({ ...message, was_heard: heardIds.has(message.id) }));

  async function cleanupQueue() {
    const { data, error } = await client
      .from("comms_cleanup_queue")
      .select("audio_path")
      .limit(100);
    if (error) throw error;
    if (!data?.length) return;
    const paths = data.map((item) => item.audio_path);
    const { error: storageError } = await client.storage.from(AUDIO_BUCKET).remove(paths);
    if (storageError) throw storageError;
    const { error: queueError } = await client
      .from("comms_cleanup_queue")
      .delete()
      .in("audio_path", paths);
    if (queueError) throw queueError;
  }

  try {
    await cleanupQueue();
  } catch (error) {
    onError?.(new Error(`Falha ao remover arquivos de áudio expirados: ${error.message}`));
  }
  const cleanupInterval = window.setInterval(() => {
    void cleanupQueue().catch((error) => onError?.(error));
  }, 60_000);

  return {
    client,
    userId,
    user,
    currentProfile,
    isAdmin,
    friends,
    channels,
    pendingMessages,
    setPresence: async (status, bio) => {
      localStatus = status === "busy" ? "busy" : "online";
      localBio = String(bio || "").trim().slice(0, 60);
      const row = {
        user_id: userId,
        status: localStatus,
        custom_bio: localBio,
        updated_at: new Date().toISOString(),
      };
      const { error } = await client.from("comms_status").upsert(row, { onConflict: "user_id" });
      if (error) throw error;
      statusByUserId.set(userId, row);
      await trackPresence();
    },
    sendClip: async (blob, target, durationMs) => {
      const audioId = crypto.randomUUID();
      const audioPath = `${userId}/${audioId}.webm`;
      const { error: uploadError } = await client.storage
        .from(AUDIO_BUCKET)
        .upload(audioPath, blob, {
          cacheControl: "300",
          contentType: "audio/webm",
          upsert: false,
        });
      if (uploadError) throw uploadError;

      const { data, error } = await client
        .from("comms_messages")
        .insert({
          sender_id: userId,
          receiver_id: target.channelSlug ? null : target.userId,
          channel_slug: target.channelSlug || null,
          audio_path: audioPath,
          duration_sec: Math.min(15, Math.max(0.8, durationMs / 1000)),
          mime_type: "audio/webm",
        })
        .select("*")
        .single();
      if (error) {
        const { error: cleanupError } = await client.storage.from(AUDIO_BUCKET).remove([audioPath]);
        if (cleanupError) console.error("Could not remove an Action Comms upload without a message row.", cleanupError);
        throw error;
      }
      return data;
    },
    getAudioUrl: async (message) => {
      const expiresAt = new Date(message.expires_at).getTime();
      const remaining = Math.floor((expiresAt - Date.now()) / 1000);
      if (remaining <= 0) throw new Error("Este áudio já expirou.");
      const requestedLifetime = message.channel_slug
        ? GROUP_AUDIO_SECONDS
        : PRIVATE_REPLAY_SECONDS + Math.ceil(Number(message.duration_sec) || 0);
      const replayRemaining = message.replay_expires_at
        ? Math.floor((new Date(message.replay_expires_at).getTime() - Date.now()) / 1000)
        : requestedLifetime;
      if (replayRemaining <= 0) throw new Error("A janela de replay desta mensagem expirou.");
      const { data, error } = await client.storage
        .from(AUDIO_BUCKET)
        .createSignedUrl(message.audio_path, Math.min(remaining, requestedLifetime, replayRemaining));
      if (error) throw error;
      return data.signedUrl;
    },
    markHeard: async (message) => {
      const heardAt = new Date().toISOString();
      const { error: receiptError } = await client.from("comms_message_receipts").upsert({
        message_id: message.id,
        user_id: userId,
        heard_at: heardAt,
      }, { onConflict: "message_id,user_id", ignoreDuplicates: true });
      if (receiptError) throw receiptError;
      const { error } = await client
        .from("comms_messages")
        .update({ heard_at: heardAt })
        .eq("id", message.id)
        .is("heard_at", null);
      if (error) throw error;
    },
    startReplayWindow: async (message) => {
      if (message.channel_slug || message.replay_expires_at) return message;
      const { data, error } = await client.rpc("start_action_comms_private_replay", {
        p_message_id: message.id,
      });
      if (error) throw error;
      return { ...message, replay_expires_at: data };
    },
    subscribeConversation: async (target, onListening) => {
      const topic = target.channelSlug
        ? channelTopic(target.channelSlug)
        : dmTopic(userId, target.userId);
      const conversationChannel = client.channel(topic, {
        config: { private: true, broadcast: { ack: true, self: false } },
      });
      conversationChannel
        .on("broadcast", { event: "listening_now" }, ({ payload }) => onListening?.(payload, true))
        .on("broadcast", { event: "listening_stopped" }, ({ payload }) => onListening?.(payload, false));
      await subscribe(conversationChannel);

      return {
        broadcastListening: async (message, isListening) => {
          const { error } = await conversationChannel.send({
            type: "broadcast",
            event: isListening ? "listening_now" : "listening_stopped",
            payload: {
              message_id: message.id,
              user_id: userId,
              listener_name: user.user_metadata?.full_name || user.email || "Learner",
            },
          });
          if (error) throw error;
        },
        close: () => { void client.removeChannel(conversationChannel); },
      };
    },
    deleteMessageAndAudio: async (message) => {
      const { error } = await client.from("comms_messages").delete().eq("id", message.id);
      if (error) throw error;
      await cleanupQueue();
    },
    leaveConversation: async (target) => {
      if (target.channelSlug || !target.userId) return;
      const { data, error } = await client
        .from("comms_messages")
        .select("id,audio_path")
        .eq("sender_id", target.userId)
        .eq("receiver_id", userId)
        .not("heard_at", "is", null)
        .limit(100);
      if (error) throw error;
      const messageIds = (data || []).map((message) => message.id);
      if (messageIds.length) {
        const { error: deleteError } = await client.from("comms_messages").delete().in("id", messageIds);
        if (deleteError) throw deleteError;
      }
      await cleanupQueue();
    },
    createChannel: async (channel) => {
      const { data, error } = await client.from("comms_channels").insert(channel).select("*").single();
      if (error) throw error;
      return data;
    },
    updateChannel: async (originalSlug, changes) => {
      const { data, error } = await client
        .from("comms_channels")
        .update(changes)
        .eq("slug", originalSlug)
        .select("*")
        .single();
      if (error) throw error;
      return data;
    },
    deleteChannel: async (slug) => {
      const { error } = await client.from("comms_channels").delete().eq("slug", slug);
      if (error) throw error;
    },
    close: async () => {
      window.clearInterval(cleanupInterval);
      await client.removeChannel(inboxChannel);
      await client.removeChannel(presenceChannel);
    },
  };
}
