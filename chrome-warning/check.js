'use strict';
const COMPANIES = [['domaincontrol.com', 'GoDaddy'], ['dreamhost.com', 'DreamHost'], ['worldnic.com', 'Network Solutions'], ['bellcanadahosting.com', 'Bell'], ['homestead.com', 'Homestead'],
  ['wixdns.net', 'Wix'], ['squarespacedns.com', 'Squarespace'], ['cloudflare.com', 'Cloudflare'], ['bluehost.com', 'Bluehost'], ['hostgator.com', 'HostGator'], ['liquidweb.com', 'Liquid Web'],
  ['netfirms.com', 'Netfirms'], ['easydns.com', 'easyDNS'], ['whc.ca', 'Web Hosting Canada'], ['ui-dns.com', 'IONOS'], ['ui-dns.ca', 'IONOS'], ['ui-dns.org', 'IONOS'], ['ui-dns.biz', 'IONOS'], ['ui-dns.de', 'IONOS'], ['registrar-servers.com', 'Namecheap'], ['siteground.net', 'SiteGround'], ['dns-parking.com', 'Hostinger']];

// "http://www.Shop.ca/menu" -> "shop.ca". Returns '' when it isn't a public web address.
function clean(text) {
  let t = text.trim().toLowerCase().replace(/^[a-z]+:\/\//, '').split(/[/?#\s]/)[0].replace(/:\d+$/, '').replace(/\.$/, '');
  if (t.includes('@')) t = t.split('@').pop();
  try { t = new URL('https://' + t).hostname; } catch { return ''; }
  if (/^[\d.]+$/.test(t) || !/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/.test(t) || /\.(local|localhost|internal|lan|home|test)$/.test(t)) return '';
  return t.replace(/^www\.(?=.+\.)/, '');
}
function company(names) {
  for (const n of names) for (const [end, who] of COMPANIES) if (n.replace(/\.$/, '').toLowerCase().endsWith('.' + end) || n.replace(/\.$/, '').toLowerCase() === end) return who;
  return '';
}
// sites: [{host, exists: true|false|null, secure: bool}]. null means the lookup itself failed.
function verdict(sites) {
  const real = sites.filter(s => s.exists !== false);
  if (!real.length) return 'missing';
  const ok = real.filter(s => s.secure).length;
  if (ok === real.length) return 'fine';
  if (ok) return 'half';
  return real.every(s => s.exists === null) ? 'unknown' : 'warn';
}
if (typeof module !== 'undefined') module.exports = { clean, company, verdict };

if (typeof document !== 'undefined') {
  const $ = id => document.getElementById(id), out = $('out');
  const limit = ms => AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined;
  const add = (tag, text, to = out) => { const e = document.createElement(tag); e.textContent = text; to.append(e); return e; };
  const dns = async (name, type) => {
    try { const r = await (await fetch(`https://dns.google/resolve?name=${encodeURIComponent(name)}&type=${type}`, { signal: limit(8000), referrerPolicy: 'no-referrer' })).json(); return r.Status === 0 ? (r.Answer || []).map(a => a.data) : r.Status === 3 ? [] : null; }
    catch { return null; }
  };
  const exists = async name => { const a = await dns(name, 'A'); if (a === null) return null; return a.length > 0 || ((await dns(name, 'AAAA')) || []).length > 0; };
  const secure = async host => {
    for (const path of ['/', '/robots.txt'])
      try { await fetch(`https://${host}${path}`, { mode: 'no-cors', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal: limit(9000) }); return true; } catch { /* try the next one */ }
    return false;
  };
  let run = 0;
  $('f').addEventListener('submit', async ev => {
    ev.preventDefault(); const me = ++run, host = clean($('u').value); out.className = ''; out.textContent = '';
    if (!host) { out.className = 'warn'; add('p', 'That doesn\'t look like a website address. Try something like yourshop.ca.'); $('u').focus(); return; }
    add('p', `Checking ${host}…`);
    const names = [host, 'www.' + host];
    const [sites, ns] = await Promise.all([Promise.all(names.map(async h => { const e = await exists(h); return { host: h, exists: e, secure: e === false ? false : await secure(h) }; })), dns(host, 'NS')]);
    if (me !== run) return;
    const v = verdict(sites), who = company(ns || []), bad = sites.filter(s => s.exists !== false && !s.secure).map(s => s.host), good = sites.filter(s => s.secure).map(s => s.host);
    out.textContent = '';
    if (v === 'missing') { out.className = 'warn'; add('h2', 'We can\'t find that address'); add('p', `There's no website at ${host}. Check the spelling.`); return; }
    if (v === 'unknown') { out.className = 'warn'; add('h2', 'We couldn\'t check'); add('p', 'Your connection may be blocking the check. Try again, or try from another network.'); return; }
    if (v === 'fine') { out.className = 'fine'; add('h2', 'You\'re fine'); add('p', `The secure address works for ${good.join(' and ')}, so Chrome shouldn't show this warning.`); return; }
    out.className = 'warn';
    add('h2', v === 'half' ? 'Only one of your addresses is secure' : 'Chrome can warn people about this site');
    add('p', v === 'half' ? `${good[0]} works, but we couldn't open ${bad[0]} securely. People who use that one can get a warning.` : `We couldn't open ${bad.join(' or ')} securely.`);
    const p = add('p', 'To be sure, '), a = add('a', `open https://${bad[0]}`, p); a.href = `https://${bad[0]}/`; a.target = '_blank'; a.rel = 'noopener noreferrer'; p.append(' yourself. If the page opens with no warning, you\'re fine and it only blocked our check.');
    if (who) add('p', `Your address settings seem to be with ${who}. If you don't know who hosts your website, start by asking them.`);
    add('h3', 'Message for your web host');
    const msg = `Hi, my website doesn't have a working secure connection (https) at ${bad.join(' or ')}. Could you turn on a certificate for both ${host} and www.${host}, and send visitors from http to https? Please tell me first if it costs anything, and please don't change my email settings. Thanks!`;
    const m = add('p', msg); m.className = 'msg';
    const b = add('button', 'Copy message'); b.type = 'button';
    b.onclick = async () => { try { await navigator.clipboard.writeText(msg); b.textContent = 'Copied'; } catch { getSelection().selectAllChildren(m); b.textContent = 'Selected. Now copy it'; } };
  });
}
