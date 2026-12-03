import { isIP } from 'node:net';

export const MAX_RESOURCE_URL_LENGTH = 2048;
export const MAX_DISCOVERY_URL_LENGTH = 300;

const BLOCKED_URL_HOSTS = new Set([
  'example.com',
  'www.example.com',
  'localhost',
  '127.0.0.1',
  'placeholder.com',
]);

const KNOWN_PAID_OR_PAYWALLED_HOSTS = new Set([
  'udemy.com',
  'www.udemy.com',
  'coursera.org',
  'www.coursera.org',
  'edx.org',
  'www.edx.org',
  'pluralsight.com',
  'www.pluralsight.com',
  'educative.io',
  'www.educative.io',
  'codecademy.com',
  'www.codecademy.com',
  'datacamp.com',
  'www.datacamp.com',
  'brilliant.org',
  'www.brilliant.org',
  'skillshare.com',
  'www.skillshare.com',
  'masterclass.com',
  'www.masterclass.com',
  'linkedin.com',
  'www.linkedin.com',
]);

const VERIFIED_FREE_HOSTS = new Set([
  'ocw.mit.edu',
  'missing.csail.mit.edu',
  'pdos.csail.mit.edu',
  'cs50.harvard.edu',
  'pll.harvard.edu',
  'oyc.yale.edu',
  'see.stanford.edu',
  'web.stanford.edu',
  'freecodecamp.org',
  'www.freecodecamp.org',
  'khanacademy.org',
  'www.khanacademy.org',
  'developer.mozilla.org',
  'web.dev',
  'typescriptlang.org',
  'www.typescriptlang.org',
  'kaggle.com',
  'www.kaggle.com',
  'huggingface.co',
  'openstax.org',
  'nptel.ac.in',
  'archive.nptel.ac.in',
  'swayam.gov.in',
  'fullstackopen.com',
  'pubmed.ncbi.nlm.nih.gov',
  'archive.cdc.gov',
  'www.cdc.gov',
  'postgresql.org',
  'www.postgresql.org',
  'docs.python.org',
  'react.dev',
  'pytorch.org',
  'docs.pytorch.org',
  'tensorflow.org',
  'www.tensorflow.org',
  'scikit-learn.org',
  'learn.microsoft.com',
  'theodinproject.com',
  'www.theodinproject.com',
  'roadmap.sh',
  'pages.stern.nyu.edu',
  'corporatefinanceinstitute.com',
  'law.cornell.edu',
  'www.law.cornell.edu',
]);

const DISALLOWED_HOST_SUFFIX_RE =
  /\.(?:localhost|local|internal|lan|home\.arpa|invalid|test|example|onion|alt)$/;

export function getPublicHttpsHost(value: string): string | null {
  try {
    const parsed = new URL(value);
    const host = parsed.hostname;
    if (
      parsed.protocol !== 'https:' ||
      parsed.username ||
      parsed.password ||
      parsed.port ||
      !host.includes('.') ||
      isIP(host) ||
      DISALLOWED_HOST_SUFFIX_RE.test(host) ||
      host.endsWith('.') ||
      BLOCKED_URL_HOSTS.has(host)
    ) {
      return null;
    }
    return host;
  } catch {
    return null;
  }
}

export function getFreeResourceHost(value: string): string | null {
  const host = getPublicHttpsHost(value);
  if (!host) return null;
  for (const paidHost of KNOWN_PAID_OR_PAYWALLED_HOSTS) {
    if (host === paidHost || host.endsWith(`.${paidHost}`)) return null;
  }
  return host;
}

export function isAllowedFreeResourceUrl(value: string, groundedUrls?: Set<string>): boolean {
  const host = getFreeResourceHost(value);
  return host !== null && (VERIFIED_FREE_HOSTS.has(host) || groundedUrls?.has(value) === true);
}
