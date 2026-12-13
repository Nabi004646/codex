export function recordEvent(type) {
 if (!['outbound', 'template-download', 'empty-search'].includes(type) || location.hostname !== 'freeresourceatlas.com') return;
 if (navigator.globalPrivacyControl || navigator.doNotTrack === '1') return;
 const path=location.pathname;
 const group=path==='/'?'home':path==='/low-spec-tools'?'laptop':path.startsWith('/alternatives')?'alternatives':path.startsWith('/templates')?'templates':'other';
 void fetch('/api/interaction/' + type + '/' + group, {
  method: 'POST',
  keepalive: true,
  credentials: 'omit',
  referrerPolicy: 'origin',
 }).catch(() => {});
}
