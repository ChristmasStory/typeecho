let stream: MediaStream | null = null;
let recorder: MediaRecorder | null = null;
let chunks: BlobPart[] = [];
let recording = false;

async function ensureStream(): Promise<MediaStream> {
  if (stream && stream.active) return stream;
  stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      channelCount: 1,
      sampleRate: 16000,
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  });
  return stream;
}

async function start() {
  if (recording) return;
  try {
    const s = await ensureStream();
    chunks = [];
    const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : 'audio/webm';
    recorder = new MediaRecorder(s, { mimeType: mime, audioBitsPerSecond: 32000 });
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };
    recorder.onstop = async () => {
      try {
        const blob = new Blob(chunks, { type: 'audio/webm' });
        const buf = await blob.arrayBuffer();
        window.api.send('rec:data', buf);
      } catch (err) {
        window.api.send('rec:error', String(err));
      } finally {
        recording = false;
        recorder = null;
      }
    };
    recorder.onerror = (e: any) => {
      window.api.send('rec:error', String(e?.error ?? e));
      recording = false;
    };
    recorder.start(250);
    recording = true;
  } catch (err) {
    window.api.send('rec:error', String((err as Error)?.message ?? err));
  }
}

function stop() {
  if (!recording || !recorder) return;
  try {
    recorder.stop();
  } catch {
    recording = false;
  }
}

window.api.on('rec:start', () => {
  void start();
});
window.api.on('rec:stop', () => stop());

window.api.send('rec:ready');
