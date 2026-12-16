import { extractYouTubeId, extractYouTubePlaylistId } from '@/data/courses';

/** Strict http(s) URL check using `new URL()` — rejects inputs like `not-a-url`. */
export function isValidHttpUrl(raw: string): boolean {
  try {
    const u = new URL((raw || '').trim());
    return (u.protocol === 'https:' || u.protocol === 'http:') && u.hostname.includes('.');
  } catch {
    return false;
  }
}

/** Valid http(s) URL on a YouTube host that contains a real video id or playlist id. */
export function isValidYouTubeUrl(raw: string): boolean {
  if (!isValidHttpUrl(raw)) return false;
  const host = new URL(raw.trim()).hostname.toLowerCase().replace(/^(www|m|music)\./, '');
  if (!['youtube.com', 'youtu.be', 'youtube-nocookie.com'].includes(host)) return false;
  return Boolean(extractYouTubeId(raw) || extractYouTubePlaylistId(raw));
}
