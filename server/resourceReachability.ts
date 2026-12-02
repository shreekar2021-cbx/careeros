import type { LookupAddress } from 'node:dns';
import { lookup } from 'node:dns/promises';
import { request } from 'node:https';
import { BlockList, isIP } from 'node:net';
import { isAllowedFreeResourceUrl } from './schemas.js';

const reservedIpv4 = new BlockList();
for (const [network, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 3],
] as const) {
  reservedIpv4.addSubnet(network, bits);
}

const globalUnicastIpv6 = new BlockList();
globalUnicastIpv6.addSubnet('2000::', 3, 'ipv6');
const reservedIpv6 = new BlockList();
for (const [network, bits] of [
  ['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20],
] as const) {
  reservedIpv6.addSubnet(network, bits, 'ipv6');
}

export function isPrivateOrReservedIp(address: string): boolean {
  const ip = address.trim();
  if (isIP(ip) === 4) return reservedIpv4.check(ip, 'ipv4');
  if (isIP(ip) !== 6 || ip.includes('%')) return true;
  return !globalUnicastIpv6.check(ip, 'ipv6') || reservedIpv6.check(ip, 'ipv6');
}

async function resolveAddress(host: string, signal: AbortSignal): Promise<LookupAddress | undefined> {
  signal.throwIfAborted();
  const addresses = await new Promise<LookupAddress[]>((resolve, reject) => {
    const onAbort = () => reject(signal.reason);
    signal.addEventListener('abort', onAbort, { once: true });
    lookup(host, { all: true }).then(resolve, reject).finally(() => {
      signal.removeEventListener('abort', onAbort);
    });
  });
  if (addresses.some(({ address }) => isPrivateOrReservedIp(address))) return undefined;
  return addresses.find(({ family }) => family === 4) ?? addresses[0];
}

function probeResource(url: URL, address: LookupAddress, method: 'HEAD' | 'GET', signal: AbortSignal) {
  signal.throwIfAborted();
  return new Promise<{ status: number; location: string | undefined }>((resolve, reject) => {
    // Retain the original Host and TLS identity while dialing only the validated address.
    const probe = request(url, {
      method,
      signal,
      agent: false,
      family: address.family,
      lookup: (_host, options, callback) => {
        if (options.all) callback(null, [address]);
        else callback(null, address.address, address.family);
      },
    }, (response) => {
      resolve({ status: response.statusCode ?? 0, location: response.headers.location });
      response.destroy();
    });
    probe.once('error', reject);
    probe.end();
  });
}

const redirectStatuses = new Set([301, 302, 303, 307, 308]);
const retryWithGetStatuses = new Set([403, 404, 405]);

export async function isUrlLiveReachable(
  rawUrl: string,
  groundedUrls?: Set<string>,
  callerSignal?: AbortSignal,
): Promise<boolean> {
  const timeoutSignal = AbortSignal.timeout(3000);
  const signal = callerSignal ? AbortSignal.any([timeoutSignal, callerSignal]) : timeoutSignal;

  try {
    let current = new URL(rawUrl);
    for (let hop = 0; hop <= 2; hop++) {
      if (!isAllowedFreeResourceUrl(current.href, groundedUrls)) return false;
      const address = await resolveAddress(current.hostname, signal);
      if (!address) return false;

      let response = await probeResource(current, address, 'HEAD', signal);
      if (retryWithGetStatuses.has(response.status)) {
        response = await probeResource(current, address, 'GET', signal);
      }
      if (!redirectStatuses.has(response.status)) {
        return response.status >= 200 && response.status < 300;
      }
      if (!response.location) return false;
      current = new URL(response.location, current);
    }
  } catch {
    // DNS, TLS, redirect and timeout failures leave the URL unverified.
  }
  return false;
}
