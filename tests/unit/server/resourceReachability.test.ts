import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isPrivateOrReservedIp, isUrlLiveReachable } from '../../../server/resourceReachability.js';

const { lookup, httpsRequest } = vi.hoisted(() => ({
  lookup: vi.fn(),
  httpsRequest: vi.fn(),
}));

vi.mock('node:dns/promises', () => ({ lookup }));
vi.mock('node:https', () => ({ request: httpsRequest }));

type DnsAddress = { address: string; family: number };
type ProbeOptions = {
  agent: boolean;
  method: string;
  lookup: (
    hostname: string,
    options: { all: boolean },
    callback: (error: Error | null, address: string | DnsAddress[], family?: number) => void,
  ) => void;
};
type MockResponse = {
  statusCode?: number;
  headers: { location?: string };
  destroy: () => void;
};

const resourceUrl = 'https://docs.python.org/3/tutorial/';
const publicAddress = { address: '8.8.8.8', family: 4 };

function probeWith(statusCode: number, location?: string) {
  const destroy = vi.fn();
  httpsRequest.mockImplementationOnce((
    _url: URL,
    _options: ProbeOptions,
    onResponse: (response: MockResponse) => void,
  ) => ({
    once: vi.fn(),
    end: () => onResponse({ statusCode, headers: { location }, destroy }),
  }));
  return destroy;
}

beforeEach(() => {
  lookup.mockReset().mockResolvedValue([publicAddress]);
  httpsRequest.mockReset();
});

afterEach(() => vi.restoreAllMocks());

describe('address classification', () => {
  it.each([
    '0.0.0.0', '10.1.2.3', '100.64.0.1', '127.0.0.1', '169.254.10.1',
    '172.16.0.1', '192.0.2.1', '192.168.0.1', '198.18.0.1', '224.0.0.1',
    '::', '::1', '::ffff:127.0.0.1', 'fc00::1', 'fe80::1', '2001:db8::1',
    '2002::1', 'ff02::1', 'not-an-address',
  ])('excludes non-public addresses from outbound validation: %s', (address) => {
    expect(isPrivateOrReservedIp(address)).toBe(true);
  });

  it.each(['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111'])(
    'permits a global unicast address: %s',
    (address) => expect(isPrivateOrReservedIp(address)).toBe(false),
  );
});

describe('outbound learning resource validation with mocked DNS and HTTPS', () => {
  it('pins the validated DNS address on the HTTPS request while retaining the resource hostname', async () => {
    const destroy = probeWith(200);
    expect(await isUrlLiveReachable(resourceUrl)).toBe(true);
    expect(lookup).toHaveBeenCalledExactlyOnceWith('docs.python.org', { all: true });
    const [[target, options]] = httpsRequest.mock.calls as [URL, ProbeOptions][];
    expect(target.hostname).toBe('docs.python.org');
    expect(options.agent).toBe(false);
    expect(options.method).toBe('HEAD');
    const onAddress = vi.fn();
    options.lookup(target.hostname, { all: false }, onAddress);
    expect(onAddress).toHaveBeenCalledWith(null, publicAddress.address, publicAddress.family);
    options.lookup(target.hostname, { all: true }, onAddress);
    expect(onAddress).toHaveBeenCalledWith(null, [publicAddress]);
    expect(destroy).toHaveBeenCalledOnce();
  });

  it('rejects mixed public and non-public DNS answers before opening an HTTPS socket', async () => {
    lookup.mockResolvedValueOnce([publicAddress, { address: '127.0.0.1', family: 4 }]);
    expect(await isUrlLiveReachable(resourceUrl)).toBe(false);
    expect(httpsRequest).not.toHaveBeenCalled();
  });

  it('revalidates an approved relative redirect and performs a bounded GET when HEAD is unsupported', async () => {
    probeWith(302, '/3/tutorial/index.html');
    probeWith(405);
    const destroy = probeWith(200);
    expect(await isUrlLiveReachable(resourceUrl)).toBe(true);
    expect(lookup).toHaveBeenCalledTimes(2);
    expect(httpsRequest.mock.calls.map(([, options]) => options.method))
      .toEqual(['HEAD', 'HEAD', 'GET']);
    expect((httpsRequest.mock.calls[1][0] as URL).pathname).toBe('/3/tutorial/index.html');
    expect(destroy).toHaveBeenCalledOnce();
  });

  it('checks the same hostname again after a redirect and declines a newly non-public DNS answer', async () => {
    lookup
      .mockResolvedValueOnce([publicAddress])
      .mockResolvedValueOnce([{ address: '192.168.0.1', family: 4 }]);
    probeWith(307, '/3/tutorial/index.html');
    expect(await isUrlLiveReachable(resourceUrl)).toBe(false);
    expect(lookup).toHaveBeenCalledTimes(2);
    expect(httpsRequest).toHaveBeenCalledTimes(1);
  });

  it('declines redirects outside the HTTPS and approved-host policy', async () => {
    probeWith(301, 'http://docs.python.org/3/tutorial/index.html');
    expect(await isUrlLiveReachable(resourceUrl)).toBe(false);
    expect(lookup).toHaveBeenCalledTimes(1);
    expect(httpsRequest).toHaveBeenCalledTimes(1);
  });

  it('bounds redirect loops to three HTTP probes', async () => {
    for (let hops = 0; hops < 3; hops++) probeWith(308, '/3/tutorial/');
    expect(await isUrlLiveReachable(resourceUrl)).toBe(false);
    expect(httpsRequest).toHaveBeenCalledTimes(3);
  });

  it('fails closed when a resource returns an unsuccessful HTTP status', async () => {
    probeWith(410);
    expect(await isUrlLiveReachable(resourceUrl)).toBe(false);
    expect(httpsRequest).toHaveBeenCalledTimes(1);
  });

  it('stops waiting for DNS when the caller cancels and opens no socket', async () => {
    lookup.mockImplementationOnce(() => new Promise(() => {}));
    const controller = new AbortController();
    const pending = isUrlLiveReachable(resourceUrl, undefined, controller.signal);
    controller.abort();
    await expect(pending).resolves.toBe(false);
    expect(httpsRequest).not.toHaveBeenCalled();
  });
});
