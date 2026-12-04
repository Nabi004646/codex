export function recordEvent(type) {
 if (!['outbound', 'template-download'].includes(type) || location.hostname !== 'freeresourceatlas.com') return;
 if (navigator.globalPrivacyControl || navigator.doNotTrack === '1') return;
 void fetch('/api/interaction/' + type, {
  method: 'POST',
  keepalive: true,
  credentials: 'omit',
  referrerPolicy: 'no-referrer',
 }).catch(() => {});
}
