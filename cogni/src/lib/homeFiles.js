import { ref, uploadBytesResumable } from 'firebase/storage';
import { storage } from '../firebase';
import { homeCall } from './homeClient';

// Files up to 1 GB travel through Cloud Storage: this browser sends the file straight there, and the computer collects it from there.
export const MAX_FILE = 1024 * 1024 * 1024;
const fmt = (n) => (n >= 1073741824 ? `${(n / 1073741824).toFixed(1)} GB` : `${(n / 1048576).toFixed(1)} MB`);

// Sends a file from this browser. Resolves with what the computer needs to collect it: { fileId, path, size, total: 0 }.
export async function uploadPieces(file, onProgress) {
  if (file.size > MAX_FILE) throw new Error(`${file.name} is ${fmt(file.size)}. Files up to 1 GB can be sent.`);
  const { fileId, path } = await homeCall('file_session', { name: file.name, size: file.size, type: file.type });
  await new Promise((resolve, reject) => {
    const task = uploadBytesResumable(ref(storage, path), file, { contentType: file.type || 'application/octet-stream' });
    task.on('state_changed', (s) => onProgress && onProgress(s.bytesTransferred / Math.max(1, s.totalBytes)), (e) => reject(new Error(e && e.code === 'storage/unauthorized' ? 'File sending is not switched on yet. The Storage rule for transfers is missing.' : (e && e.message) || 'The upload failed.')), resolve);
  });
  const r = await homeCall('file_ready', { fileId, path });
  return { fileId, path, size: r.size, total: 0 };
}

// Saves a file the computer sent. total is 0 for big files (they come from Cloud Storage as a normal download).
export async function downloadPieces(jobId, total, name, onProgress) {
  const { url } = await homeCall('file_url', { jobId });
  const a = document.createElement('a'); a.href = url; a.download = name || 'file'; a.rel = 'noreferrer'; document.body.appendChild(a); a.click(); a.remove();
  onProgress && onProgress(1);
}
