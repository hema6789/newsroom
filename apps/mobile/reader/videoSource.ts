export function isNewsVideo(sourceUrl: string) {
  try {
    const url = new URL(sourceUrl);
    return url.protocol === 'https:' && /\.(mp4|m3u8|webm)$/i.test(url.pathname);
  } catch {
    return false;
  }
}
