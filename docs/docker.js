const field = id => document.getElementById(id);
field('options').addEventListener('submit', event => {
  event.preventDefault();
  const url = new URL(field('url').value);
  const ip = url.hostname;
  const local = ['localhost','127.0.0.1'].includes(ip);
  const lan = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip) && /^\d+(\.\d+){3}$/.test(ip);
  const proxy = url.protocol === 'https:';
  if (url.username || url.password || url.pathname !== '/' || url.hash || url.search ||
      !(proxy || (url.protocol === 'http:' && url.port === '7000' && (local || lan)))) {
    field('notice').textContent = 'Use http://192.168.1.100:7000 with your server IP, localhost on port 7000, or an HTTPS origin without a path.';
    return;
  }
  const password = Array.from(crypto.getRandomValues(new Uint8Array(24)), b=>b.toString(16).padStart(2,'0')).join('');
  const lines = ['ADMIN_PASSWORD='+password,'PUBLIC_URL='+url.origin,
    'BIND_IP='+(proxy || local ? '127.0.0.1' : ip),'CACHE_MB='+field('cache').value,
    'PREWARM_SECONDS='+(field('warm').checked ? 120 : 0),'SPORTSHUB_TAG='+(field('latest').checked ? 'latest':'1.0.1')];
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([lines.join('\n')+'\n'],{type:'application/octet-stream'}));
  link.download = 'sportshub.env';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),10000);
  field('address').textContent = url.origin+'/configure';
  field('notice').textContent = proxy ? 'Settings generated. Point your host reverse proxy at 127.0.0.1:7000.' : 'Settings generated. Each download creates a new password.';
});
