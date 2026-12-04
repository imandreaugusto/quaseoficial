import { playRadioCue } from "./radio-audio.js";
import { connectActionComms } from "./comms-realtime.js";

const MAX_RECORDING_MS = 15_000;
const MIN_RECORDING_MS = 800;
const PRIVATE_REPLAY_MS = 5 * 60_000;
const WAV_PREVIEW_SAMPLE_RATE = 16_000;
const RING_CIRCUMFERENCE = 2 * Math.PI * 103;
const SILENCE_THRESHOLD = 0.012;
const RECORDING_MIME_TYPE = "audio/webm;codecs=opus";
const WAV_PREVIEW_MIME_TYPE = "audio/wav;codecs=1";

const pttButton = document.querySelector("#pttButton");
const pttSurface = document.querySelector("#pttSurface");
const pttSection = document.querySelector(".ptt-section");
const pttLed = document.querySelector("#pttLed");
const pttLabel = document.querySelector("#pttLabel");
const recordingTimer = document.querySelector("#recordingTimer");
const countdownRing = document.querySelector("#countdownRing");
const radioStatus = document.querySelector("#radioStatus");
const recordingMessage = document.querySelector("#recordingMessage");
const lockControl = document.querySelector("#lockControl");
const lockLabel = document.querySelector("#lockLabel");
const callAlert = document.querySelector("#callAlert");
const playButton = document.querySelector("#playButton");
const replayButton = document.querySelector("#replayButton");
const clipAge = document.querySelector("#clipAge");
const lastMessageText = document.querySelector("#lastMessageText");
const playbackTime = document.querySelector("#playbackTime");
const messageWaveform = document.querySelector("#messageWaveform");
const messageQueue = document.querySelector("#messageQueue");
const lcdDisplay = document.querySelector(".lcd-display");
const contactList = document.querySelector("#contactList");
const activeContact = document.querySelector("#activeContact");
const activeLocation = document.querySelector("#activeLocation");
const lcdAvatar = document.querySelector("#lcdAvatar");
const listeningNow = document.querySelector("#listeningNow");
const channelsTab = document.querySelector("#channelsTab");
const friendsTab = document.querySelector("#friendsTab");
const friendSearchWrap = document.querySelector("#friendSearchWrap");
const friendSearch = document.querySelector("#friendSearch");
const newChannelButton = document.querySelector("#newChannelButton");
const contactScope = document.querySelector("#contactScope");
const connectionBadge = document.querySelector("#connectionBadge");
const presenceStatus = document.querySelector("#presenceStatus");
const statusPhrase = document.querySelector("#statusPhrase");
const profilePhotoButton = document.querySelector("#profilePhotoButton");
const profilePhotoInput = document.querySelector("#profilePhotoInput");
const profilePhoto = document.querySelector("#profilePhoto");
const profileInitials = document.querySelector("#profileInitials");
const profileLabel = document.querySelector("#profileLabel");
const profileScope = document.querySelector("#profileScope");
const channelModal = document.querySelector("#channelModal");
const channelForm = document.querySelector("#channelForm");
const channelModalTitle = document.querySelector("#channelModalTitle");
const channelNameInput = document.querySelector("#channelNameInput");
const channelSlugInput = document.querySelector("#channelSlugInput");
const channelDescriptionInput = document.querySelector("#channelDescriptionInput");
const channelFormMessage = document.querySelector("#channelFormMessage");

const localChannels = [
  { slug: "daily-check-in", name: "#daily-check-in", description: "Quick daily voice check-in in English." },
  { slug: "beginners-zone", name: "#beginners-zone", description: "A friendly place to practice the basics." },
  { slug: "roleplay-coffee", name: "#roleplay-coffee", description: "Practice ordering and chatting at a cafe." },
  { slug: "pronunciation-help", name: "#pronunciation-help", description: "Share a phrase and practice its pronunciation." },
];
let channels = localChannels.map((channel) => ({ ...channel, channelSlug: channel.slug, isChannel: true }));
let friends = [
  { id: "sample-maya", userId: "sample-maya", name: "Maya Santos", city: "São Paulo", state: "SP", status: "online", bio: "Practicing pronunciation", initials: "MS" },
  { id: "sample-lucas", userId: "sample-lucas", name: "Lucas Ferreira", city: "Recife", state: "PE", status: "busy", bio: "At the coffee shop", initials: "LF" },
  { id: "sample-ana", userId: "sample-ana", name: "Ana Costa", city: "Curitiba", state: "PR", status: "offline", bio: "Learning every day", initials: "AC" },
];

let connection;
let currentTarget = channels[0];
let currentConversation;
let currentConversationKey = "";
let activeTab = "channels";
let currentPresence = "online";
let pressed = false;
let starting = false;
let recording = false;
let locked = false;
let recorder;
let chunks = [];
let activeStream;
let analyserContext;
let analyser;
let sourceNode;
let pcmProcessor;
let pcmSilentGain;
let pcmChunks = [];
let pcmSourceSampleRate = 0;
let needsWavPreview = false;
let frequencyData;
let recordingStartedAt = 0;
let hasAudibleInput = false;
let finishShouldSave = false;
let ticker;
let stopAtLimit;
let meterFrame;
let lastClip;
let clipExpiryTimer;
let clipAgeTicker;
let waveSurfer;
let fallbackAudio;
let playbackAudioContext;
let audioUnlocked = false;
let audioIsPlaying = false;
let profilePhotoUrl;
let pressStartedY = 0;
let autoPlayActive = false;
let originalChannelSlug = null;
let activePlaybackToken = 0;
const earlyMessages = [];
const pendingInbox = new Map();
const pendingListening = new Map();
const seenMessageIds = new Set();
const autoQueue = [];
const leftBars = buildWaveform(document.querySelector("#waveLeft"));
const rightBars = buildWaveform(document.querySelector("#waveRight"));

function targetKey(target) {
  return target.channelSlug ? `channel:${target.channelSlug}` : `friend:${target.userId}`;
}

function isSameTarget(left, right) {
  return Boolean(left && right && targetKey(left) === targetKey(right));
}

function setMessage(message, isError = false) {
  recordingMessage.textContent = message;
  recordingMessage.classList.toggle("is-error", isError);
}

function updateRemoteListening(payload, listening) {
  const messageId = payload?.message_id;
  if (!messageId) return;
  if (messageId !== lastClip?.message?.id) {
    pendingListening.set(messageId, { payload, listening });
    if (pendingListening.size > 50) {
      pendingListening.delete(pendingListening.keys().next().value);
    }
    return;
  }
  listeningNow.textContent = listening
    ? `Listening now · ${payload.listener_name || "Learner"}`
    : "Listening now...";
  listeningNow.classList.toggle("is-remote-listening", listening);
}

function applyPendingListening(messageId) {
  const pending = pendingListening.get(messageId);
  if (!pending) return;
  pendingListening.delete(messageId);
  updateRemoteListening(pending.payload, pending.listening);
}

function setStatus(label) {
  radioStatus.textContent = label;
}

function formatPlaybackTime(seconds) {
  const wholeSeconds = Math.max(0, Math.floor(seconds || 0));
  return `${Math.floor(wholeSeconds / 60)}:${String(wholeSeconds % 60).padStart(2, "0")}`;
}

function updatePlaybackTime(currentTime = 0, duration = 0) {
  playbackTime.textContent = `${formatPlaybackTime(currentTime)} / ${formatPlaybackTime(duration)}`;
}

function setPlaybackButton(isPlaying) {
  playButton.setAttribute("aria-label", isPlaying ? "Pausar mensagem" : "Reproduzir mensagem");
  playButton.innerHTML = `<i data-lucide="${isPlaying ? "pause" : "play"}" aria-hidden="true"></i>`;
  if (window.lucide?.createIcons) window.lucide.createIcons();
}

function setPttLed(state) {
  pttLed.classList.remove("is-red", "is-green", "is-cancel-flash");
  if (state === "red") pttLed.classList.add("is-red");
  if (state === "green") pttLed.classList.add("is-green");
  if (state === "cancel") {
    pttLed.classList.add("is-cancel-flash");
    window.setTimeout(() => pttLed.classList.remove("is-cancel-flash"), 200);
  }
  if (window.gsap && state === "green") {
    window.gsap.fromTo(pttLed, { scale: 0.8, opacity: 0.5 }, {
      scale: 1.35,
      opacity: 1,
      duration: 0.06,
      ease: "power1.out",
      overwrite: true,
    });
  } else if (window.gsap && state === "off") {
    window.gsap.to(pttLed, { scale: 1, opacity: 0.75, duration: 0.08, overwrite: true });
  }
}

function setPressedAnimation(isPressed) {
  pttButton.classList.toggle("is-pressed", isPressed);
  if (!window.gsap) return;
  window.gsap.killTweensOf(pttSurface);
  window.gsap.to(pttSurface, {
    scale: isPressed ? 0.93 : 1,
    duration: isPressed ? 0.08 : 0.75,
    ease: isPressed ? "power2.in" : "elastic.out(1, 0.4)",
    overwrite: true,
  });
}

function setLocked(nextLocked) {
  locked = nextLocked;
  lockControl.classList.toggle("is-locked", locked);
  lockControl.setAttribute("aria-label", locked
    ? "Microfone travado. Clique para enviar a mensagem."
    : "Deslize o PTT para cima para travar o microfone");
  lockLabel.textContent = locked ? "LOCKED · TAP PTT TO SEND" : "SLIDE UP TO LOCK";
  pttLabel.textContent = locked ? "LOCKED · TAP TO SEND" : "HOLD TO TALK";
  if (locked) setStatus("MIC LOCKED");
}

function renderCountdown(remainingMs) {
  const remaining = Math.max(0, Math.ceil(remainingMs / 1000));
  recordingTimer.textContent = `0:${String(remaining).padStart(2, "0")}`;
  const progress = Math.min(1, Math.max(0, 1 - remainingMs / MAX_RECORDING_MS));
  countdownRing.style.strokeDasharray = String(RING_CIRCUMFERENCE);
  countdownRing.style.strokeDashoffset = String(RING_CIRCUMFERENCE * progress);
}

function buildWaveform(container, bars = 9) {
  container.replaceChildren();
  const elements = [];
  for (let index = 0; index < bars; index += 1) {
    const bar = document.createElement("span");
    container.append(bar);
    elements.push(bar);
  }
  return elements;
}

function setWaveformBars(bars, values) {
  bars.forEach((bar, index) => {
    const value = values[index] || 0;
    bar.style.height = `${Math.max(3, 3 + (value / 255) * 40)}px`;
  });
}

function stopMeter() {
  if (meterFrame) window.cancelAnimationFrame(meterFrame);
  meterFrame = undefined;
  setWaveformBars(leftBars, []);
  setWaveformBars(rightBars, []);
}

function updateMeter() {
  if (!recording || !analyser) return;
  const timeData = new Uint8Array(analyser.fftSize);
  analyser.getByteTimeDomainData(timeData);
  let squareSum = 0;
  for (const sample of timeData) {
    const normalized = (sample - 128) / 128;
    squareSum += normalized * normalized;
  }
  if (Math.sqrt(squareSum / timeData.length) > SILENCE_THRESHOLD) hasAudibleInput = true;

  frequencyData = frequencyData || new Uint8Array(analyser.frequencyBinCount);
  analyser.getByteFrequencyData(frequencyData);
  const values = Array.from({ length: 9 }, (_, index) => {
    const start = Math.floor(index * frequencyData.length / 9);
    const end = Math.max(start + 1, Math.floor((index + 1) * frequencyData.length / 9));
    let total = 0;
    for (let cursor = start; cursor < end; cursor += 1) total += frequencyData[cursor];
    return total / (end - start);
  });
  setWaveformBars(leftBars, values);
  setWaveformBars(rightBars, [...values].reverse());
  renderCountdown(Math.max(0, MAX_RECORDING_MS - (performance.now() - recordingStartedAt)));
  meterFrame = window.requestAnimationFrame(updateMeter);
}

function stopTracks() {
  if (!activeStream) return;
  activeStream.getTracks().forEach((track) => track.stop());
  activeStream = undefined;
}

function stopPcmPreviewCapture() {
  if (pcmProcessor) {
    pcmProcessor.onaudioprocess = null;
    pcmProcessor.disconnect();
    pcmProcessor = undefined;
  }
  if (pcmSilentGain) {
    pcmSilentGain.disconnect();
    pcmSilentGain = undefined;
  }
}

function clearPcmPreviewData() {
  pcmChunks = [];
  pcmSourceSampleRate = 0;
  needsWavPreview = false;
}

function startPcmPreviewCapture() {
  if (!analyserContext || !sourceNode) return false;
  try {
    pcmSourceSampleRate = analyserContext.sampleRate;
    pcmProcessor = analyserContext.createScriptProcessor(4096, 1, 1);
    pcmSilentGain = analyserContext.createGain();
    pcmSilentGain.gain.value = 0;
    pcmProcessor.onaudioprocess = (event) => {
      const input = event.inputBuffer;
      const output = event.outputBuffer;
      for (let channel = 0; channel < output.numberOfChannels; channel += 1) {
        output.getChannelData(channel).fill(0);
      }
      if (!input.numberOfChannels) return;
      const monoSamples = new Float32Array(input.length);
      for (let channel = 0; channel < input.numberOfChannels; channel += 1) {
        const channelSamples = input.getChannelData(channel);
        for (let frame = 0; frame < input.length; frame += 1) {
          monoSamples[frame] += channelSamples[frame] / input.numberOfChannels;
        }
      }
      pcmChunks.push(monoSamples);
    };
    sourceNode.connect(pcmProcessor);
    pcmProcessor.connect(pcmSilentGain);
    pcmSilentGain.connect(analyserContext.destination);
    return true;
  } catch (error) {
    stopPcmPreviewCapture();
    console.warn("Could not capture PCM for the local Action Comms preview.", error);
    return false;
  }
}

function createWavPreviewBlob(chunks, sourceSampleRate) {
  const frameCount = chunks.reduce((total, chunk) => total + chunk.length, 0);
  if (!frameCount || !sourceSampleRate) return null;

  const sourceSamples = new Float32Array(frameCount);
  let sourceOffset = 0;
  for (const chunk of chunks) {
    sourceSamples.set(chunk, sourceOffset);
    sourceOffset += chunk.length;
  }

  const outputFrameCount = Math.floor(frameCount * WAV_PREVIEW_SAMPLE_RATE / sourceSampleRate);
  if (!outputFrameCount) return null;
  const dataLength = outputFrameCount * 2;
  const buffer = new ArrayBuffer(44 + dataLength);
  const view = new DataView(buffer);
  const writeText = (offset, text) => {
    for (let index = 0; index < text.length; index += 1) {
      view.setUint8(offset + index, text.charCodeAt(index));
    }
  };
  writeText(0, "RIFF");
  view.setUint32(4, 36 + dataLength, true);
  writeText(8, "WAVE");
  writeText(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, WAV_PREVIEW_SAMPLE_RATE, true);
  view.setUint32(28, WAV_PREVIEW_SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeText(36, "data");
  view.setUint32(40, dataLength, true);

  for (let outputIndex = 0; outputIndex < outputFrameCount; outputIndex += 1) {
    const start = Math.floor(outputIndex * sourceSampleRate / WAV_PREVIEW_SAMPLE_RATE);
    const end = Math.min(
      frameCount,
      Math.max(start + 1, Math.floor((outputIndex + 1) * sourceSampleRate / WAV_PREVIEW_SAMPLE_RATE)),
    );
    let sum = 0;
    for (let sourceIndex = start; sourceIndex < end; sourceIndex += 1) {
      sum += sourceSamples[sourceIndex];
    }
    const sample = Math.max(-1, Math.min(1, sum / (end - start)));
    const pcmSample = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
    view.setInt16(44 + outputIndex * 2, pcmSample, true);
  }
  return new Blob([buffer], { type: "audio/wav" });
}

async function closeAnalyser() {
  stopPcmPreviewCapture();
  sourceNode?.disconnect();
  sourceNode = undefined;
  analyser = undefined;
  frequencyData = undefined;
  if (!analyserContext) return;
  const context = analyserContext;
  analyserContext = undefined;
  if (context.state !== "closed") {
    try {
      await context.close();
    } catch (error) {
      console.warn("Could not close the Action Comms microphone analyser.", error);
    }
  }
}

function clearRecordingTimers() {
  window.clearInterval(ticker);
  window.clearTimeout(stopAtLimit);
  ticker = undefined;
  stopAtLimit = undefined;
  stopMeter();
}

function selectRecordingType() {
  const recorder = window.MediaRecorder;
  if (!recorder) return "";
  return recorder.isTypeSupported(RECORDING_MIME_TYPE) ? RECORDING_MIME_TYPE : "";
}

function canPlayRecordingType(type) {
  return document.createElement("audio").canPlayType(type) !== "";
}

async function createWaveSurfer(url, clip) {
  destroyPlayer();
  lcdDisplay.classList.add("has-waveform");
  const token = ++activePlaybackToken;
  if (window.WaveSurfer?.create) {
    waveSurfer = window.WaveSurfer.create({
      container: messageWaveform,
      height: 34,
      waveColor: "#738567",
      progressColor: "#c3e87a",
      cursorColor: "#e5f1cf",
      cursorWidth: 1,
      barWidth: 2,
      barGap: 2,
      barRadius: 2,
      normalize: true,
      interact: true,
    });
    waveSurfer.on("play", () => {
      if (token !== activePlaybackToken) return;
      audioIsPlaying = true;
      setPlaybackButton(true);
      if (clip) {
        clip.started = true;
        clip.finished = false;
      }
      setStatus("PLAYING");
      setPttLed("green");
      if (clip?.message && clip.target && !clip.isOutgoing) void notifyListening(clip, true);
    });
    waveSurfer.on("pause", () => {
      if (token !== activePlaybackToken || !audioIsPlaying) return;
      audioIsPlaying = false;
      setPlaybackButton(false);
      setStatus(locked ? "MIC LOCKED" : "READY");
      setPttLed("off");
      if (clip?.message && clip.target && !clip.isOutgoing) void notifyListening(clip, false);
    });
    waveSurfer.on("finish", () => {
      if (token !== activePlaybackToken) return;
      setPlaybackButton(false);
      updatePlaybackTime(0, waveSurfer.getDuration());
      waveSurfer.setTime(0);
      void finishPlayback(clip);
    });
    waveSurfer.on("ready", (duration) => updatePlaybackTime(0, duration));
    waveSurfer.on("timeupdate", (currentTime) => {
      if (token === activePlaybackToken) updatePlaybackTime(currentTime, waveSurfer.getDuration());
    });
    waveSurfer.on("error", (error) => {
      if (token !== activePlaybackToken) return;
      setMessage("A forma de onda não pôde ser carregada. Tente reproduzir novamente.", true);
      console.error("WaveSurfer failed to load Action Comms audio.", error);
    });
    try {
      return await waveSurfer.load(url);
    } catch (error) {
      waveSurfer.destroy();
      waveSurfer = undefined;
      messageWaveform.replaceChildren();
      console.warn("WaveSurfer could not load the clip; trying native audio playback.", error);
      setMessage("Forma de onda indisponível; usando o player de áudio do navegador.");
      return createNativeAudio(url, clip);
    }
  }

  return createNativeAudio(url, clip);
}

function createNativeAudio(url, clip) {
  fallbackAudio = new Audio(url);
  fallbackAudio.controls = true;
  fallbackAudio.className = "native-audio";
  fallbackAudio.preload = "metadata";
  fallbackAudio.addEventListener("play", () => {
    audioIsPlaying = true;
    setPlaybackButton(true);
    if (clip) {
      clip.started = true;
      clip.finished = false;
    }
    setStatus("PLAYING");
    setPttLed("green");
    if (clip?.message && clip.target && !clip.isOutgoing) void notifyListening(clip, true);
  });
  fallbackAudio.addEventListener("pause", () => {
    if (!audioIsPlaying) return;
    audioIsPlaying = false;
    setPlaybackButton(false);
    setStatus(locked ? "MIC LOCKED" : "READY");
    setPttLed("off");
    if (clip?.message && clip.target && !clip.isOutgoing) void notifyListening(clip, false);
  });
  fallbackAudio.addEventListener("ended", () => void finishPlayback(clip));
  fallbackAudio.addEventListener("timeupdate", () =>
    updatePlaybackTime(fallbackAudio.currentTime, fallbackAudio.duration),
  );
  fallbackAudio.addEventListener("loadedmetadata", () =>
    updatePlaybackTime(0, fallbackAudio.duration),
  );
  messageWaveform.replaceChildren(fallbackAudio);
  return new Promise((resolve, reject) => {
    fallbackAudio.addEventListener("canplay", resolve, { once: true });
    fallbackAudio.addEventListener("error", () => reject(new Error("O áudio não pôde ser carregado.")), { once: true });
    fallbackAudio.load();
  });
}

function destroyPlayer() {
  activePlaybackToken += 1;
  waveSurfer?.destroy();
  waveSurfer = undefined;
  if (fallbackAudio) {
    fallbackAudio.pause();
    fallbackAudio.removeAttribute("src");
    fallbackAudio = undefined;
  }
  messageWaveform.replaceChildren();
  audioIsPlaying = false;
  playButton.disabled = true;
  setPlaybackButton(false);
  updatePlaybackTime();
}

function clearLastClip() {
  window.clearTimeout(clipExpiryTimer);
  window.clearInterval(clipAgeTicker);
  clipExpiryTimer = undefined;
  clipAgeTicker = undefined;
  destroyPlayer();
  if (lastClip?.localUrl) URL.revokeObjectURL(lastClip.localUrl);
  lastClip = undefined;
  lastMessageText.textContent = "No messages yet.";
  replayButton.disabled = true;
  playButton.disabled = true;
  clipAge.textContent = "—";
  lcdDisplay.classList.remove("has-waveform");
}

function clipIsReplayable(clip) {
  return Boolean(clip && clip.replayExpiresAt > Date.now());
}

function updateClipAge() {
  if (!lastClip) return;
  const seconds = Math.max(0, Math.ceil((lastClip.replayExpiresAt - Date.now()) / 1000));
  clipAge.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  replayButton.disabled = !clipIsReplayable(lastClip) || !lastClip.played;
}

async function showClip(clip) {
  clearLastClip();
  lastClip = clip;
  playButton.disabled = false;
  clip.played = Boolean(clip.played);
  lastMessageText.textContent = clip.label;
  replayButton.disabled = !clipIsReplayable(clip) || !clip.played;
  clipAge.textContent = clip.isChannel ? "24H" : clip.message?.replay_expires_at ? "5:00" : "FIRST PLAY";
  replayButton.innerHTML = clip.isChannel
    ? '<span aria-hidden="true">▶</span> Replay (24h)'
    : '<span aria-hidden="true">▶</span> Replay (5m)';
  try {
    await createWaveSurfer(clip.audioUrl, clip);
  } catch (error) {
    setMessage("Não foi possível carregar a forma de onda. Tente novamente.", true);
    console.error("Could not load Action Comms audio.", error);
    throw error;
  }
  clipAgeTicker = window.setInterval(updateClipAge, 1000);
  const delay = Math.max(0, clip.replayExpiresAt - Date.now());
  clipExpiryTimer = window.setTimeout(() => {
    if (lastClip !== clip) return;
    if (clip.message && !clip.isChannel) void deleteMessageAndClip(clip);
    clearLastClip();
  }, delay);
}

function formatStatusLocation(friend) {
  return [friend.city, friend.state].filter(Boolean).join(", ");
}

function initials(name) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "B";
  return (parts.length === 1 ? parts[0].slice(0, 2) : `${parts[0][0]}${parts[1][0]}`).toUpperCase();
}

function statusRank(status) {
  return status === "online" ? 0 : status === "busy" ? 1 : 2;
}

function filteredContacts() {
  const query = friendSearch.value.trim().toLocaleLowerCase();
  if (activeTab === "channels") return channels;
  return friends
    .filter((friend) => {
      const location = `${friend.city || ""} ${friend.state || ""}`.toLocaleLowerCase();
      return !query || friend.name.toLocaleLowerCase().includes(query) || location.includes(query);
    })
    .sort((left, right) => statusRank(left.status) - statusRank(right.status) || left.name.localeCompare(right.name));
}

function makeTarget(contact) {
  return contact.channelSlug
    ? { ...contact, isChannel: true }
    : { ...contact, userId: contact.userId || contact.id, isChannel: false };
}

function renderContacts() {
  contactList.replaceChildren();
  const items = filteredContacts();
  if (!items.length) {
    const empty = document.createElement("p");
    empty.className = "contact-empty";
    empty.textContent = activeTab === "channels" ? "No channels available." : "No learners match this search.";
    contactList.append(empty);
    return;
  }

  items.forEach((contact) => {
    const target = makeTarget(contact);
    const row = document.createElement("div");
    row.className = "contact-row";

    const selectButton = document.createElement("button");
    selectButton.className = "contact-card";
    selectButton.type = "button";
    selectButton.setAttribute("aria-pressed", String(isSameTarget(target, currentTarget)));

    const avatar = document.createElement("span");
    avatar.className = `contact-avatar${target.isChannel ? " is-channel" : ""}${contact.status === "busy" ? " is-busy" : ""}`;
    avatar.setAttribute("aria-hidden", "true");
    const avatarInitials = document.createElement("span");
    avatarInitials.className = "avatar-initials";
    avatarInitials.textContent = target.isChannel ? "#" : initials(contact.name);
    if (!target.isChannel && contact.photoUrl) {
      const image = document.createElement("img");
      image.alt = "";
      image.src = contact.photoUrl;
      avatarInitials.hidden = true;
      image.addEventListener("error", () => {
        image.hidden = true;
        avatarInitials.hidden = false;
      }, { once: true });
      avatar.append(image, avatarInitials);
    } else {
      avatar.append(avatarInitials);
    }

    if (!target.isChannel) {
      const presence = document.createElement("span");
      presence.className = `contact-presence is-${contact.status || "offline"}`;
      avatar.append(presence);
    }

    const copy = document.createElement("span");
    copy.className = "contact-copy";
    const name = document.createElement("span");
    name.className = "contact-name";
    name.textContent = contact.name;
    copy.append(name);

    const details = document.createElement("small");
    if (target.isChannel) {
      details.textContent = contact.description || "VOICE CHANNEL";
    } else {
      const statusLabel = contact.status === "online" ? "ONLINE" : contact.status === "busy" ? "BUSY" : "OFFLINE";
      details.className = `contact-status${contact.status === "busy" ? " is-busy" : ""}`;
      details.textContent = [statusLabel, formatStatusLocation(contact)].filter(Boolean).join(" · ");
    }
    copy.append(details);

    if (!target.isChannel && contact.bio) {
      const bio = document.createElement("small");
      bio.className = "contact-bio";
      bio.textContent = contact.bio;
      copy.append(bio);
    }

    selectButton.append(avatar, copy);
    selectButton.setAttribute(
      "aria-label",
      target.isChannel
        ? contact.name
        : `${contact.name}, ${formatStatusLocation(contact) || "location not shared"}, ${contact.status || "offline"}${contact.bio ? `, ${contact.bio}` : ""}`,
    );
    selectButton.addEventListener("click", () => void activateTarget(target));
    row.append(selectButton);

    if (target.isChannel && connection?.isAdmin) {
      const actions = document.createElement("span");
      actions.className = "contact-actions";
      actions.append(
        makeChannelAction("pencil", "Editar canal", () => openChannelModal(contact)),
        makeChannelAction("trash-2", "Excluir canal", () => void removeChannel(contact)),
      );
      row.append(actions);
    }
    contactList.append(row);
  });
  if (window.lucide?.createIcons) window.lucide.createIcons();
}

function makeChannelAction(iconName, label, action) {
  const button = document.createElement("button");
  button.className = "channel-action";
  button.type = "button";
  button.setAttribute("aria-label", label);
  button.innerHTML = `<i data-lucide="${iconName}" aria-hidden="true"></i>`;
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    action();
  });
  return button;
}

function renderQueue() {
  messageQueue.replaceChildren();
  const rows = [...pendingInbox.values()]
    .filter((item) => isSameTarget(item.target, currentTarget))
    .sort((left, right) => new Date(left.message.created_at) - new Date(right.message.created_at));
  rows.forEach((item) => {
    const row = document.createElement("li");
    row.className = "message-queue-item";
    const playButton = document.createElement("button");
    playButton.type = "button";
    playButton.className = "queue-play";
    const sender = item.senderName || "New voice message";
    playButton.textContent = `▶ ${sender}`;
    const unread = document.createElement("span");
    unread.className = "unheard-badge";
    unread.textContent = item.playing ? "PLAYING" : item.heard ? "REPLAY" : "UNHEARD";
    playButton.addEventListener("click", () => {
      void unlockAudio().then((unlocked) => unlocked && playIncoming(item, false));
    });
    row.append(playButton, unread);
    messageQueue.append(row);
  });
}

function renderPresence(snapshot) {
  const presences = snapshot?.presence || {};
  const statuses = snapshot?.statuses || new Map();
  friends = friends.map((friend) => {
    const live = presences[friend.userId || friend.id];
    const saved = statuses instanceof Map ? statuses.get(friend.userId || friend.id) : statuses[friend.userId || friend.id];
    return {
      ...friend,
      status: live?.status || "offline",
      bio: live?.custom_bio || saved?.custom_bio || friend.bio || "",
    };
  });
  renderContacts();
}

function setConnectionMode(connected, message) {
  connectionBadge.classList.toggle("is-connected", connected);
  connectionBadge.querySelector(".mode-dot").classList.toggle("is-offline", !connected);
  connectionBadge.lastChild.textContent = connected ? " LIVE" : " LOCAL MODE";
  contactScope.textContent = connected ? "LIVE DATA" : "SAMPLE DATA";
  document.querySelector("#localExpiry").textContent = connected ? "PRIVATE DMs · 5 MIN / CHANNELS · 24 H" : "LOCAL AUDIO · 5 MIN";
  if (message) setMessage(message, !connected);
}

function setProfile(profile) {
  if (!profile) return;
  const name = profile.name || "YOUR CALLSIGN";
  profileLabel.textContent = name.toUpperCase();
  profileScope.textContent = "LIVE PROFILE";
  if (profile.bio) statusPhrase.value = profile.bio;
  if (profile.photoUrl) {
    profilePhoto.src = profile.photoUrl;
    profilePhoto.hidden = false;
    profileInitials.hidden = true;
  } else {
    profileInitials.textContent = initials(name);
  }
}

function updateTargetDisplay() {
  const contact = currentTarget?.channelSlug
    ? channels.find((channel) => channel.channelSlug === currentTarget.channelSlug) || currentTarget
    : friends.find((friend) => (friend.userId || friend.id) === currentTarget?.userId) || currentTarget;
  activeContact.textContent = contact?.name?.toUpperCase() || "SELECT A CONTACT";
  activeLocation.textContent = contact?.channelSlug
    ? contact.description || "VOICE CHANNEL"
    : formatStatusLocation(contact || {}) || "LOCATION NOT SHARED";
  if (!contact?.channelSlug && contact?.photoUrl) {
    const image = document.createElement("img");
    image.alt = "";
    image.src = contact.photoUrl;
    lcdAvatar.replaceChildren(image);
  } else {
    lcdAvatar.textContent = contact?.channelSlug ? "CH" : initials(contact?.name);
  }
  renderQueue();
}

function normaliseChannel(channel) {
  return {
    ...channel,
    name: channel.name || `#${channel.slug}`,
    channelSlug: channel.slug,
    isChannel: true,
  };
}

function findTargetForMessage(message) {
  if (message.channel_slug) {
    return channels.find((channel) => channel.channelSlug === message.channel_slug) || null;
  }
  const friendId = message.sender_id === connection?.userId ? message.receiver_id : message.sender_id;
  let target = friends.find((friend) => (friend.userId || friend.id) === friendId);
  if (!target) {
    target = {
      id: friendId,
      userId: friendId,
      name: "Brazilian in Action learner",
      initials: "BI",
      status: "offline",
      isChannel: false,
    };
    friends.push(target);
    renderContacts();
  }
  return makeTarget(target);
}

function onIncomingMessage(message, historical = false) {
  if (!message?.id || seenMessageIds.has(message.id)) return;
  if (!connection) {
    earlyMessages.push({ message, historical });
    return;
  }
  if (message.sender_id === connection.userId) return;
  const target = findTargetForMessage(message);
  if (!target) return;
  seenMessageIds.add(message.id);
  const friend = friends.find((entry) => (entry.userId || entry.id) === message.sender_id);
  const item = {
    message,
    target,
    senderName: friend?.name || "New voice message",
    playing: false,
    heard: Boolean(message.was_heard || message.heard_at),
    autoPlay: !historical && currentPresence === "online",
  };
  pendingInbox.set(message.id, item);
  lastMessageText.textContent = `New voice message · ${item.senderName}`;
  clipAge.textContent = "UNHEARD";
  renderQueue();
  if (item.autoPlay) {
    autoQueue.push(item);
    if (audioUnlocked) void processAutoQueue();
  }
}

async function unlockAudio() {
  if (audioUnlocked) return true;
  const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextConstructor) {
    audioUnlocked = true;
    return true;
  }
  try {
    playbackAudioContext ||= new AudioContextConstructor();
    if (playbackAudioContext.state === "suspended") await playbackAudioContext.resume();
    const buffer = playbackAudioContext.createBuffer(1, 1, playbackAudioContext.sampleRate);
    const source = playbackAudioContext.createBufferSource();
    const gain = playbackAudioContext.createGain();
    gain.gain.value = 0;
    source.buffer = buffer;
    source.connect(gain);
    gain.connect(playbackAudioContext.destination);
    source.start();
    audioUnlocked = true;
    void processAutoQueue();
    return true;
  } catch (error) {
    setMessage("O áudio do navegador não pôde ser desbloqueado. Toque novamente para tentar.", true);
    console.warn("Could not unlock Action Comms audio playback.", error);
    return false;
  }
}

async function ensureConversation(target) {
  if (!connection) return null;
  if (isSameTarget(target, currentTarget) && currentConversation) return currentConversation;
  const channel = await connection.subscribeConversation(target, (payload, listening) => {
    updateRemoteListening(payload, listening);
  });
  return {
    broadcastListening: (...args) => channel.broadcastListening(...args),
    close: () => channel.close(),
    temporary: true,
  };
}

async function notifyListening(clip, listening) {
  if (!connection || !clip?.message) return;
  let conversation;
  try {
    conversation = clip.conversation || await ensureConversation(clip.target);
    await conversation?.broadcastListening(clip.message, listening);
  } catch (error) {
    setMessage(`Não foi possível atualizar o indicador de reprodução: ${error.message}`, true);
  } finally {
    if (conversation?.temporary && conversation !== clip.conversation) conversation.close();
  }
}

async function processAutoQueue() {
  if (autoPlayActive || !audioUnlocked || currentPresence !== "online") return;
  const next = autoQueue.shift();
  if (!next) return;
  if (!pendingInbox.has(next.message.id)) {
    void processAutoQueue();
    return;
  }
  autoPlayActive = true;
  try {
    await playIncoming(next, true);
  } finally {
    autoPlayActive = false;
    if (!audioIsPlaying) void processAutoQueue();
  }
}

async function playIncoming(item, automatic) {
  if (!connection || !item?.message) return;
  if (automatic && (currentPresence !== "online" || !audioUnlocked)) return;
  if (audioIsPlaying) {
    if (automatic && !autoQueue.includes(item)) autoQueue.unshift(item);
    return;
  }

  const target = item.target;
  let clip;
  try {
    const audioUrl = await connection.getAudioUrl(item.message);
    clip = {
      message: item.message,
      target,
      targetKey: targetKey(target),
      audioUrl,
      localUrl: "",
      isChannel: Boolean(item.message.channel_slug),
      replayExpiresAt: item.message.channel_slug || !item.message.replay_expires_at
        ? new Date(item.message.expires_at).getTime()
        : new Date(item.message.replay_expires_at).getTime(),
      label: `Voice clip · ${item.senderName}`,
      played: false,
    };
    clip.conversation = await ensureConversation(target);
    await showClip(clip);
    item.playing = true;
    pendingInbox.delete(item.message.id);
    renderQueue();
    if (automatic) await playRadioCue("incoming");
    await waveSurfer?.play();
    if (fallbackAudio) await fallbackAudio.play();
    if (!waveSurfer && !fallbackAudio) throw new Error("O player de áudio não foi inicializado.");
    await connection.markHeard(item.message);
    setMessage(automatic ? "Mensagem recebida e reproduzida automaticamente." : "Reproduzindo mensagem recebida.");
  } catch (error) {
    if (clip?.conversation?.temporary) clip.conversation.close();
    item.playing = false;
    if (!pendingInbox.has(item.message.id)) pendingInbox.set(item.message.id, item);
    renderQueue();
    setMessage(`Não foi possível reproduzir a mensagem: ${error.message}`, true);
    console.error("Action Comms could not play an incoming message.", error);
  }
}

async function finishPlayback(clip) {
  if (!clip || clip.finished) return;
  clip.finished = true;
  audioIsPlaying = false;
  setPttLed("off");
  setStatus(locked ? "MIC LOCKED" : "READY");
  if (clip.message && connection && !clip.isOutgoing) {
    try {
      const conversation = clip.conversation || await ensureConversation(clip.target);
      await conversation?.broadcastListening(clip.message, false);
      if (clip.isChannel) {
        clip.replayExpiresAt = new Date(clip.message.expires_at).getTime();
      } else {
        const updated = await connection.startReplayWindow(clip.message);
        clip.message = updated;
        clip.replayExpiresAt = new Date(updated.replay_expires_at).getTime();
      }
      clip.played = true;
      updateClipAge();
      if (!clip.isChannel) {
        window.clearTimeout(clipExpiryTimer);
        clipExpiryTimer = window.setTimeout(() => {
          if (lastClip === clip) void deleteMessageAndClip(clip);
        }, Math.max(0, clip.replayExpiresAt - Date.now()));
      }
    } catch (error) {
      setMessage(`Não foi possível iniciar o período de replay: ${error.message}`, true);
      console.error("Action Comms replay window could not be saved.", error);
    } finally {
      if (clip.conversation?.temporary) clip.conversation.close();
      clip.conversation = null;
    }
  }
  void processAutoQueue();
}

async function deleteMessageAndClip(clip) {
  if (!clip?.message || !connection) return;
  try {
    await connection.deleteMessageAndAudio(clip.message);
  } catch (error) {
    setMessage(`Falha ao apagar áudio expirado: ${error.message}`, true);
    console.error("Action Comms could not remove an expired voice clip.", error);
  }
  if (lastClip === clip) clearLastClip();
}

function maybeLockFromGesture(event) {
  if (!recording || !pressed || locked) return;
  const lockBounds = lockControl.getBoundingClientRect();
  const pttBounds = pttButton.getBoundingClientRect();
  const movedUp = pressStartedY - event.clientY > Math.max(45, pttBounds.height * 0.3);
  const overLock = event.clientX >= lockBounds.left - 20 &&
    event.clientX <= lockBounds.right + 20 &&
    event.clientY <= lockBounds.bottom + 5;
  if (movedUp && overLock) {
    setLocked(true);
    setMessage("Microfone travado. Toque no PTT ou no cadeado para enviar o áudio.");
  }
}

function releasePtt() {
  setPressedAnimation(false);
  if (starting) {
    pressed = false;
    return;
  }
  if (!recording) {
    pressed = false;
    return;
  }
  pressed = false;
  if (locked) return;
  finishRecording();
}

async function activateTarget(target) {
  if (!target || isSameTarget(target, currentTarget)) return;
  const previous = currentTarget;
  if (currentConversation) {
    currentConversation.close();
    currentConversation = undefined;
  }
  currentConversationKey = "";
  if (connection && previous?.userId && !previous.channelSlug) {
    try {
      await connection.leaveConversation(previous);
    } catch (error) {
      setMessage(`Não foi possível limpar a conversa privada ao sair: ${error.message}`, true);
      console.error("Action Comms could not remove the direct conversation.", error);
    }
  }
  if (lastClip?.targetKey !== targetKey(target)) clearLastClip();
  currentTarget = makeTarget(target);
  updateTargetDisplay();
  renderContacts();
  if (connection) {
    try {
      currentConversation = await connection.subscribeConversation(currentTarget, (payload, listening) => {
        updateRemoteListening(payload, listening);
      });
      currentConversationKey = targetKey(currentTarget);
    } catch (error) {
      setMessage(`Conversa em tempo real indisponível: ${error.message}`, true);
      console.error("Could not subscribe to the Action Comms conversation.", error);
    }
  }
  renderQueue();
}

function setTab(tab) {
  activeTab = tab;
  const isChannels = tab === "channels";
  newChannelButton.hidden = !connection?.isAdmin || !isChannels;
  channelsTab.classList.toggle("is-active", isChannels);
  friendsTab.classList.toggle("is-active", !isChannels);
  channelsTab.setAttribute("aria-selected", String(isChannels));
  friendsTab.setAttribute("aria-selected", String(!isChannels));
  contactList.setAttribute("aria-labelledby", isChannels ? "channelsTab" : "friendsTab");
  friendSearchWrap.hidden = isChannels;
  renderContacts();
  if (isChannels && !currentTarget.channelSlug && channels.length) void activateTarget(channels[0]);
  if (!isChannels && !currentTarget.userId && friends.length) void activateTarget(makeTarget(friends[0]));
}

function openChannelModal(channel = null) {
  if (!connection?.isAdmin) return;
  originalChannelSlug = channel?.slug || null;
  channelModalTitle.textContent = channel ? "EDIT CHANNEL" : "NEW CHANNEL";
  channelNameInput.value = channel?.name || "";
  channelSlugInput.value = channel?.slug || "";
  channelDescriptionInput.value = channel?.description || "";
  channelSlugInput.readOnly = false;
  channelFormMessage.textContent = "";
  if (window.lucide?.createIcons) window.lucide.createIcons();
  channelModal.showModal();
  channelNameInput.focus();
}

async function saveChannel(event) {
  event.preventDefault();
  if (!connection?.isAdmin) return;
  const channel = {
    slug: channelSlugInput.value.trim().toLowerCase(),
    name: channelNameInput.value.trim(),
    description: channelDescriptionInput.value.trim(),
  };
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(channel.slug)) {
    channelFormMessage.textContent = "Use apenas letras minúsculas, números e hífens no slug.";
    return;
  }
  try {
    if (originalChannelSlug) await connection.updateChannel(originalChannelSlug, channel);
    else await connection.createChannel(channel);
    channelModal.close();
    setMessage("Canal salvo.");
  } catch (error) {
    channelFormMessage.textContent = error.message;
    setMessage(`Não foi possível salvar o canal: ${error.message}`, true);
  }
}

async function removeChannel(channel) {
  if (!connection?.isAdmin || !window.confirm(`Excluir o canal ${channel.name}? As mensagens do canal também serão removidas.`)) return;
  try {
    await connection.deleteChannel(channel.slug);
    setMessage("Canal excluído.");
  } catch (error) {
    setMessage(`Não foi possível excluir o canal: ${error.message}`, true);
  }
}

function updateFriendRecords(records) {
  friends = records.map((profile) => ({
    ...profile,
    id: profile.userId || profile.id,
    initials: initials(profile.name),
  }));
  renderContacts();
}

function updateChannelRecords(records) {
  const currentSlug = currentTarget?.channelSlug;
  channels = records.map(normaliseChannel);
  newChannelButton.hidden = !connection?.isAdmin || activeTab !== "channels";
  renderContacts();
  if (currentSlug && !channels.some((channel) => channel.channelSlug === currentSlug) && channels.length) {
    void activateTarget(channels[0]);
  }
}

function scheduleLocalReplayExpiry(clip) {
  window.clearTimeout(clipExpiryTimer);
  window.clearInterval(clipAgeTicker);
  clipExpiryTimer = window.setTimeout(() => {
    if (lastClip === clip) clearLastClip();
  }, PRIVATE_REPLAY_MS);
  clipAgeTicker = window.setInterval(updateClipAge, 1000);
}

function createLocalClip(blob, durationMs, previewBlob, previewUnavailable) {
  clearLastClip();
  const playbackBlob = previewBlob || blob;
  const clip = {
    localUrl: URL.createObjectURL(playbackBlob),
    audioUrl: "",
    message: null,
    target: currentTarget,
    targetKey: targetKey(currentTarget),
    isChannel: Boolean(currentTarget.channelSlug),
    isOutgoing: true,
    replayExpiresAt: Date.now() + PRIVATE_REPLAY_MS,
    label: `Your voice clip · ${currentTarget.name}`,
  };
  clip.audioUrl = clip.localUrl;
  lastClip = clip;
  clip.played = true;
  lastMessageText.textContent = clip.label;
  const unavailableMessage = "Gravação WebM/Opus salva, mas este navegador não conseguiu preparar o Replay local.";
  setMessage(previewUnavailable
    ? unavailableMessage
    : connection
      ? "Enviando mensagem de voz ao canal ou amigo selecionado…"
      : "Gravação local pronta para replay neste dispositivo por 5 minutos.",
  previewUnavailable);
  if (!previewUnavailable) {
    void createWaveSurfer(clip.audioUrl, clip).catch((error) => {
      if (lastClip === clip) {
        setMessage("Não foi possível carregar a forma de onda. Tente novamente.", true);
        console.error("Could not load the local voice clip.", error);
      }
    });
  }
  replayButton.disabled = previewUnavailable;
  playButton.disabled = previewUnavailable;
  replayButton.innerHTML = '<span aria-hidden="true">▶</span> Replay (5m)';
  clipAge.textContent = "5:00";
  scheduleLocalReplayExpiry(clip);

  if (connection) {
    connection.sendClip(blob, currentTarget, durationMs).then((message) => {
      if (lastClip !== clip) return;
      clip.message = message;
      clip.isChannel = Boolean(message.channel_slug);
      applyPendingListening(message.id);
      setMessage(previewUnavailable
        ? `Mensagem enviada para ${currentTarget.name}; o Replay local não está disponível neste navegador.`
        : `Mensagem enviada para ${currentTarget.name}.`,
      previewUnavailable);
    }).catch((error) => {
      setMessage(`Gravação local mantida, mas o envio falhou: ${error.message}`, true);
      console.error("Action Comms could not send the recorded audio.", error);
    });
  }
}

function resetPttState() {
  pttButton.classList.remove("is-recording");
  pttSection.classList.remove("is-recording");
  pttButton.setAttribute("aria-pressed", "false");
  setPressedAnimation(false);
  renderCountdown(MAX_RECORDING_MS);
  if (!locked) setStatus(connection ? "READY" : "LOCAL MODE");
}

function completeRecording() {
  const durationMs = Math.min(performance.now() - recordingStartedAt, MAX_RECORDING_MS);
  const mimeType = recorder?.mimeType || "audio/webm";
  const blob = new Blob(chunks, { type: mimeType });
  const shouldSave = finishShouldSave && durationMs >= MIN_RECORDING_MS && hasAudibleInput && blob.size > 0;
  let previewBlob = null;
  if (shouldSave && needsWavPreview) {
    try {
      previewBlob = createWavPreviewBlob(pcmChunks, pcmSourceSampleRate);
    } catch (error) {
      console.error("Action Comms could not create a compatible local audio preview.", error);
    }
  }
  const previewUnavailable = shouldSave
    && needsWavPreview
    && (!previewBlob || !canPlayRecordingType(WAV_PREVIEW_MIME_TYPE));
  stopTracks();
  void closeAnalyser();
  resetPttState();

  if (shouldSave) {
    void playRadioCue("stop", setPttLed);
    createLocalClip(blob, durationMs, previewBlob, previewUnavailable);
    clearPcmPreviewData();
    return;
  }

  clearPcmPreviewData();
  setPttLed("cancel");
  if (durationMs < MIN_RECORDING_MS || !hasAudibleInput) {
    setMessage("");
    setStatus(connection ? "READY" : "LOCAL MODE");
    return;
  }
  setMessage("Não foi possível salvar a gravação. Tente novamente.", true);
  setStatus("ERROR");
}

function finishRecording() {
  if (!recording || !recorder || recorder.state === "inactive") return;
  const elapsed = performance.now() - recordingStartedAt;
  finishShouldSave = elapsed >= MIN_RECORDING_MS && hasAudibleInput;
  recording = false;
  pressed = false;
  starting = false;
  clearRecordingTimers();
  setLocked(false);
  resetPttState();
  recorder.addEventListener("stop", completeRecording, { once: true });
  try {
    recorder.stop();
  } catch (error) {
    stopTracks();
    void closeAnalyser();
    clearPcmPreviewData();
    setMessage("Não foi possível encerrar a gravação. Tente novamente.", true);
    setStatus("ERROR");
    console.error("Could not stop the Action Comms recording.", error);
  }
}

async function beginRecording() {
  if (starting) return;
  if (recording) {
    if (locked) finishRecording();
    return;
  }
  if (!pressed) return;
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    pressed = false;
    setMessage("Este navegador não oferece suporte à gravação de áudio.", true);
    return;
  }
  if (!window.isSecureContext) {
    pressed = false;
    setMessage("O microfone exige HTTPS ou acesso pelo endereço localhost.", true);
    return;
  }

  starting = true;
  setStatus("MIC CHECK");
  setMessage("Aguardando acesso ao microfone…");
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (!pressed) {
      stream.getTracks().forEach((track) => track.stop());
      setStatus(connection ? "READY" : "LOCAL MODE");
      setMessage("Gravação cancelada.");
      return;
    }

    activeStream = stream;
    const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextConstructor) throw new Error("A análise de áudio não é compatível com este navegador.");
    analyserContext = new AudioContextConstructor();
    await analyserContext.resume();
    sourceNode = analyserContext.createMediaStreamSource(stream);
    analyser = analyserContext.createAnalyser();
    analyser.fftSize = 1024;
    sourceNode.connect(analyser);

    const mimeType = selectRecordingType();
    if (!mimeType) throw new Error("Este navegador não oferece suporte à gravação WebM/Opus.");
    needsWavPreview = !canPlayRecordingType(mimeType);
    pcmChunks = [];
    if (needsWavPreview && canPlayRecordingType(WAV_PREVIEW_MIME_TYPE)) {
      startPcmPreviewCapture();
    }
    recorder = new MediaRecorder(stream, { mimeType });
    chunks = [];
    hasAudibleInput = false;
    finishShouldSave = false;
    recorder.addEventListener("dataavailable", (event) => {
      if (event.data.size) chunks.push(event.data);
    });
    recorder.addEventListener("error", (event) => {
      finishShouldSave = false;
      pressed = false;
      starting = false;
      if (recording) {
        recording = false;
        clearRecordingTimers();
        resetPttState();
      }
      setLocked(false);
      stopTracks();
      void closeAnalyser();
      clearPcmPreviewData();
      setPttLed("off");
      setMessage("O navegador encontrou um erro ao gravar. Tente novamente.", true);
      setStatus("ERROR");
      console.error("Action Comms MediaRecorder error.", event.error);
    });
    if (!pressed) {
      stopTracks();
      void closeAnalyser();
      setStatus(connection ? "READY" : "LOCAL MODE");
      return;
    }

    recorder.start(100);
    starting = false;
    recording = true;
    recordingStartedAt = performance.now();
    pttButton.classList.add("is-recording");
    pttSection.classList.add("is-recording");
    pttButton.setAttribute("aria-pressed", "true");
    setStatus("RECORDING");
    setMessage("Gravando… solte para enviar ou deslize até o cadeado para travar.");
    setPttLed("red");
    setPressedAnimation(true);
    renderCountdown(MAX_RECORDING_MS);
    void playRadioCue("start");
    updateMeter();
    ticker = window.setInterval(() => {
      if (recording) renderCountdown(Math.max(0, MAX_RECORDING_MS - (performance.now() - recordingStartedAt)));
    }, 50);
    stopAtLimit = window.setTimeout(finishRecording, MAX_RECORDING_MS);
  } catch (error) {
    if (stream) stream.getTracks().forEach((track) => track.stop());
    stopTracks();
    void closeAnalyser();
    clearPcmPreviewData();
    pressed = false;
    setPressedAnimation(false);
    setPttLed("off");
    setStatus(connection ? "READY" : "LOCAL MODE");
    if (error instanceof DOMException && error.name === "NotAllowedError") {
      setMessage("Acesso ao microfone negado. Permita o uso do microfone e tente novamente.", true);
    } else if (error instanceof DOMException && error.name === "NotFoundError") {
      setMessage("Nenhum microfone foi encontrado neste dispositivo.", true);
    } else {
      setMessage(error instanceof Error ? error.message : "Não foi possível iniciar a gravação.", true);
      console.error("Could not start Action Comms recording.", error);
    }
  } finally {
    starting = false;
  }
}

function onMessageFromRemote(message) {
  onIncomingMessage(message, false);
}

function openStatusFromPresence(snapshot) {
  const presence = snapshot?.presence || {};
  const statuses = snapshot?.statuses || new Map();
  friends = friends.map((friend) => {
    const userId = friend.userId || friend.id;
    const live = presence[userId];
    const saved = statuses instanceof Map ? statuses.get(userId) : statuses[userId];
    return {
      ...friend,
      status: live?.status || "offline",
      bio: live?.custom_bio || saved?.custom_bio || friend.bio || "",
    };
  });
  renderContacts();
}

async function startConnection() {
  try {
    connection = await connectActionComms({
      onFriends: updateFriendRecords,
      onChannels: updateChannelRecords,
      onPresence: openStatusFromPresence,
      onMessage: onMessageFromRemote,
      onError: (error) => setMessage(error.message || "Falha na conexão do Action Comms.", true),
    });
    for (const queued of earlyMessages.splice(0)) onIncomingMessage(queued.message, queued.historical);
    setConnectionMode(true, "Conectado ao Action Comms. Presença online ativada.");
    newChannelButton.hidden = !connection.isAdmin || activeTab !== "channels";
    if (connection.currentProfile) setProfile(connection.currentProfile);
    const firstChannel = channels[0];
    if (firstChannel && !currentTarget.channelSlug) currentTarget = firstChannel;
    updateTargetDisplay();
    if (currentTarget) {
      currentConversation = await connection.subscribeConversation(currentTarget, (payload, listening) => {
        updateRemoteListening(payload, listening);
      });
      currentConversationKey = targetKey(currentTarget);
    }
    for (const message of connection.pendingMessages) onIncomingMessage(message, true);
    await connection.setPresence(currentPresence, statusPhrase.value);
    setStatus("READY");
    contactScope.textContent = "LIVE DATA";
  } catch (error) {
    connection = undefined;
    setConnectionMode(false, `Modo local: ${error.message}`);
    setStatus("LOCAL MODE");
    newChannelButton.hidden = true;
    console.warn("Action Comms is running locally because Supabase is unavailable.", error);
  }
  renderContacts();
}

function openLocalProfilePhoto() {
  profilePhotoInput.click();
}

function setupWaveformUnlock() {
  const onFirstInteraction = () => {
    void unlockAudio();
    document.removeEventListener("pointerdown", onFirstInteraction, true);
    document.removeEventListener("keydown", onFirstInteraction, true);
  };
  document.addEventListener("pointerdown", onFirstInteraction, true);
  document.addEventListener("keydown", onFirstInteraction, true);
}

pttButton.addEventListener("pointerdown", (event) => {
  if (event.pointerType === "mouse" && event.button !== 0) return;
  event.preventDefault();
  if (pttButton.setPointerCapture) pttButton.setPointerCapture(event.pointerId);
  pressStartedY = event.clientY;
  pressed = true;
  setPressedAnimation(true);
  void beginRecording();
});
pttButton.addEventListener("pointermove", maybeLockFromGesture);
pttButton.addEventListener("pointerup", releasePtt);
pttButton.addEventListener("pointercancel", releasePtt);
pttButton.addEventListener("lostpointercapture", releasePtt);
pttButton.addEventListener("keydown", (event) => {
  if (event.code !== "Space" || event.repeat) return;
  event.preventDefault();
  pressed = true;
  setPressedAnimation(true);
  void beginRecording();
});
pttButton.addEventListener("keyup", (event) => {
  if (event.code !== "Space") return;
  event.preventDefault();
  releasePtt();
});
window.addEventListener("blur", releasePtt);

channelsTab.addEventListener("click", () => setTab("channels"));
friendsTab.addEventListener("click", () => setTab("friends"));
friendSearch.addEventListener("input", renderContacts);
newChannelButton.addEventListener("click", () => openChannelModal());
channelForm.addEventListener("submit", (event) => void saveChannel(event));
document.querySelector("#closeChannelModal").addEventListener("click", () => channelModal.close());
document.querySelector("#cancelChannelModal").addEventListener("click", () => channelModal.close());
channelNameInput.addEventListener("input", () => {
  if (!originalChannelSlug) {
    channelSlugInput.value = channelNameInput.value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  }
});

presenceStatus.addEventListener("change", () => {
  currentPresence = presenceStatus.checked ? "busy" : "online";
  presenceStatus.parentElement.classList.toggle("is-busy", currentPresence === "busy");
  if (connection) {
    connection.setPresence(currentPresence, statusPhrase.value)
      .then(() => setMessage(`Presença atualizada: ${currentPresence === "busy" ? "Ocupado" : "Online"}.`))
      .catch((error) => setMessage(`Não foi possível atualizar a presença: ${error.message}`, true));
  }
});
statusPhrase.addEventListener("change", () => {
  if (connection) {
    connection.setPresence(currentPresence, statusPhrase.value)
      .catch((error) => setMessage(`Não foi possível salvar a bio: ${error.message}`, true));
  }
});

profilePhotoButton.addEventListener("click", openLocalProfilePhoto);
profilePhotoInput.addEventListener("change", () => {
  const image = profilePhotoInput.files?.[0];
  if (!image) return;
  if (!image.type.startsWith("image/")) {
    setMessage("Escolha um arquivo de imagem válido.", true);
    return;
  }
  if (profilePhotoUrl) URL.revokeObjectURL(profilePhotoUrl);
  profilePhotoUrl = URL.createObjectURL(image);
  profilePhoto.src = profilePhotoUrl;
  profilePhoto.hidden = false;
  profileInitials.hidden = true;
});

callAlert.addEventListener("click", async () => {
  await unlockAudio();
  const didPlay = await playRadioCue("alert");
  setMessage(didPlay
    ? "Call Alert preview · somente neste dispositivo."
    : "A prévia de áudio não está disponível neste navegador.");
});
playButton.addEventListener("click", async () => {
  if (!lastClip || !await unlockAudio()) return;
  try {
    if (waveSurfer) {
      if (waveSurfer.isPlaying()) waveSurfer.pause();
      else await waveSurfer.play();
    } else if (fallbackAudio) {
      if (fallbackAudio.paused) await fallbackAudio.play();
      else fallbackAudio.pause();
    }
  } catch (error) {
    setMessage(`Não foi possível reproduzir a mensagem: ${error.message}`, true);
  }
});
replayButton.addEventListener("click", async () => {
  if (!lastClip || !clipIsReplayable(lastClip)) return;
  if (!await unlockAudio()) return;
  try {
    if (waveSurfer) {
      waveSurfer.setTime(0);
      await waveSurfer.play();
    } else if (fallbackAudio) {
      fallbackAudio.currentTime = 0;
      await fallbackAudio.play();
    }
  } catch (error) {
    setMessage(`Não foi possível reproduzir a mensagem: ${error.message}`, true);
  }
});
lockControl.addEventListener("click", () => {
  if (!recording) return;
  if (locked) finishRecording();
  else {
    setLocked(true);
    setMessage("Microfone travado. Toque no PTT ou no cadeado para enviar o áudio.");
  }
});

window.addEventListener("pagehide", () => {
  clearRecordingTimers();
  stopTracks();
  if (recorder?.state === "recording") recorder.stop();
  void closeAnalyser();
  currentConversation?.close();
  if (connection) {
    if (currentTarget.userId) void connection.leaveConversation(currentTarget);
    void connection.close();
  }
  destroyPlayer();
  if (lastClip?.localUrl) URL.revokeObjectURL(lastClip.localUrl);
  if (profilePhotoUrl) URL.revokeObjectURL(profilePhotoUrl);
});

if (window.lucide?.createIcons) window.lucide.createIcons();
renderCountdown(MAX_RECORDING_MS);
renderContacts();
updateTargetDisplay();
setupWaveformUnlock();
void startConnection();
