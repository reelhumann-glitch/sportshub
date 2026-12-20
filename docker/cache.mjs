import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';

const key = request => createHash('sha256').update(request.url || String(request)).digest('hex');

export function diskCache(file, limit) {
  const db = new DatabaseSync(file);
  db.exec('CREATE TABLE IF NOT EXISTS cache (id TEXT PRIMARY KEY, expires INTEGER, headers TEXT, body BLOB)');
  const find = db.prepare('SELECT * FROM cache WHERE id=? AND expires>?');
  const insert = db.prepare('INSERT OR REPLACE INTO cache VALUES (?,?,?,?)');
  const prune = db.prepare('DELETE FROM cache WHERE expires<=?');
  const trim = db.prepare('DELETE FROM cache WHERE rowid IN (SELECT rowid FROM (SELECT rowid, sum(length(body)+length(headers)+96) OVER (ORDER BY rowid DESC) AS used FROM cache) WHERE used>?)');
  function cleanup() {
    prune.run(Date.now());
    trim.run(limit);
  }
  cleanup();
  return {
    async match(request) {
      const row = find.get(key(request), Date.now());
      if (row) return new Response(row.body, { headers: JSON.parse(row.headers) });
    },
    async put(request, response) {
      const ttl = Number(/max-age=(\d+)/i.exec(response.headers.get('cache-control'))?.[1]);
      if (!response.ok || !ttl) return;
      const body = new Uint8Array(await response.arrayBuffer());
      if (body.length > limit) return;
      insert.run(key(request), Date.now()+ttl*1000, JSON.stringify([...response.headers]), body);
      cleanup();
    },
    close() { db.close(); }
  };
}
