// Plays the clip once and records it with everything drawn on top.
import { overlay } from './draw.js';
const TYPES = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];
export async function saveVideo(L, blob, neck, step) {
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) throw new Error('this browser cannot record video');
  const v = document.createElement('video'); v.playsInline = true; v.preload = 'auto'; v.src = URL.createObjectURL(blob); await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('clip did not open')); v.load(); });
  const vw = v.videoWidth, vh = v.videoHeight, k = Math.min(1, 1920 / Math.max(vw, vh)), c = document.createElement('canvas'); c.width = Math.round((vw * k) / 2) * 2; c.height = Math.round((vh * k) / 2) * 2; const g = c.getContext('2d'), [a, b] = L.play ?? [0, L.length];
  const ac = new (window.AudioContext || window.webkitAudioContext)(); await ac.resume(); const out = ac.createMediaStreamDestination(); ac.createMediaElementSource(v).connect(out);
  const s = c.captureStream(30); for (const t of out.stream.getAudioTracks()) s.addTrack(t); const type = TYPES.find((t) => MediaRecorder.isTypeSupported?.(t)), r = new MediaRecorder(s, { ...(type ? { mimeType: type } : {}), videoBitsPerSecond: 8e6, audioBitsPerSecond: 192e3 }), bits = []; r.ondataavailable = (e) => { if (e.data.size) bits.push(e.data); }; const done = new Promise((ok, no) => { r.onstop = ok; r.onerror = () => no(new Error('recording stopped')); });
  v.currentTime = a; await new Promise((ok) => { v.onseeked = ok; setTimeout(ok, 1500); }); let run = true; const draw = () => { g.setTransform(k, 0, 0, k, 0, 0); g.drawImage(v, 0, 0, vw, vh); overlay(g, vw, vh, L, v.currentTime, v, neck); step((v.currentTime - a) / Math.max(0.1, b - a)); if (run && !v.ended && v.currentTime < b) requestAnimationFrame(draw); else if (run) { run = false; r.stop(); v.pause(); } }; draw(); r.start(500); await v.play(); v.onended = () => { if (run) { run = false; r.stop(); } }; await done; ac.close(); URL.revokeObjectURL(v.src);
  const kind = r.mimeType || type, ext = /webm/.test(kind) ? 'webm' : 'mp4'; return new File([new Blob(bits, { type: kind.split(';')[0] })], `${L.title.replace(/[^\w -]/g, '') || 'riff'} with notes.${ext}`, { type: kind.split(';')[0] });
}
