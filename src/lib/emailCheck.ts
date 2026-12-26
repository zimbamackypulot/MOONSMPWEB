const DISPOSABLE = new Set(['mailinator.com', 'guerrillamail.com', 'guerrillamail.net', '10minutemail.com', 'tempmail.com', 'temp-mail.org', 'yopmail.com', 'trashmail.com', 'sharklasers.com', 'getnada.com', 'throwawaymail.com', 'dispostable.com', 'maildrop.cc', 'fakeinbox.com', 'mailnesia.com', 'mintemail.com']);
const TYPOS: Record<string, string> = { 'gmial.com': 'gmail.com', 'gmal.com': 'gmail.com', 'gmail.con': 'gmail.com', 'gamil.com': 'gmail.com', 'gmail.co': 'gmail.com', 'gnail.com': 'gmail.com', 'hotmial.com': 'hotmail.com', 'hotmail.con': 'hotmail.com', 'yaho.com': 'yahoo.com', 'yahoo.con': 'yahoo.com', 'outlook.con': 'outlook.com', 'iclod.com': 'icloud.com' };
const EMAIL_RE = /^[a-z0-9](?:[a-z0-9._%+-]{0,62}[a-z0-9])?@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;

async function dns(domain: string, type: 'MX' | 'A'): Promise<boolean | null> {
  try {
    const r = await fetch(`https://dns.google/resolve?name=${encodeURIComponent(domain)}&type=${type}`, { signal: AbortSignal.timeout(4000) });
    const d = await r.json(); if (d.Status === 3) return false; return Array.isArray(d.Answer) && d.Answer.length > 0;
  } catch { return null; }   // could not check: allow
}

/** Returns an error message, or '' when the address looks real: valid syntax, not disposable, domain can receive mail (DNS-over-HTTPS lookup). */
export async function checkEmail(email: string): Promise<string> {
  if (email.length > 254 || email.includes('..') || !EMAIL_RE.test(email)) return 'Please enter a valid email address';
  const domain = email.split('@')[1];
  if (TYPOS[domain]) return `Did you mean ${email.split('@')[0]}@${TYPOS[domain]}?`;
  if (DISPOSABLE.has(domain)) return 'Disposable email addresses are not allowed';
  const mx = await dns(domain, 'MX'); if (mx !== false) return '';
  const a = await dns(domain, 'A'); if (a !== false) return '';
  return 'That email domain does not exist or cannot receive mail';
}
