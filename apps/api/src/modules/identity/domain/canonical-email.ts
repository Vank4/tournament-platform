// System Spec v2.2 §2.2 takes precedence over conditional wording in Backend §7.2.
// No provider SDK/framework dependency; original delivery address stays separate.
export function canonicalEmail(input: string): string {
  const normalized = input.trim().toLowerCase();
  if (normalized.length > 254 || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/.test(normalized)) {
    throw new TypeError('Invalid email address');
  }
  const [local, rawDomain] = normalized.split('@');
  if (!local || !rawDomain || local.length > 64 || local.startsWith('.') || local.endsWith('.') || local.includes('..') || rawDomain.includes('..')) {
    throw new TypeError('Invalid email address');
  }
  const domain = rawDomain === 'googlemail.com' ? 'gmail.com' : rawDomain;
  if (!domain.split('.').every((label) => label.length <= 63 && /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label))) {
    throw new TypeError('Invalid email address');
  }
  const key = domain === 'gmail.com' ? local.split('+')[0]!.replaceAll('.', '') : local;
  if (!key) throw new TypeError('Invalid email address');
  return `${key}@${domain}`;
}
