import { parseArgs } from 'node:util';
import { type Page, chromium } from 'playwright-core';
import { mintToken } from '../../packages/server/dev-identity/src/index';
import { sessionCookie } from '../playwright/session-cookie';
import { answers, forward, step } from './forward';

const { values } = parseArgs({
  options: {
    web: { type: 'string', default: 'http://localhost:5173' },
    api: { type: 'string', default: 'http://localhost:3000' },
    project: { type: 'string', default: 'video-pipeline' },
    'timeout-sec': { type: 'string', default: '60' },
  },
});

/** What the browsers reach on the host: the web app, the API and LiveKit's signalling and ICE over TCP. */
const PUBLISHED = [
  { service: 'web', port: 5173 },
  { service: 'api', port: 3000 },
  { service: 'livekit', port: 7880 },
  { service: 'livekit', port: 7881 },
];

const OWNER = { sub: '00000000-0000-7000-8000-000000000001', role: 'creator' };
const MEMBER = { sub: '00000000-0000-7000-8000-000000000002', role: 'user' };
const deadline = Date.now() + Number(values['timeout-sec']) * 1000;

const TRACK_PEER_CONNECTIONS = `(() => {
  const pcs = [];
  const Native = window.RTCPeerConnection;
  window.__peerConnections = pcs;
  window.RTCPeerConnection = class extends Native {
    constructor(...args) {
      super(...args);
      pcs.push(this);
    }
  };
})()`;

const RECEIVED_AUDIO = `(async () => {
  let bytes = 0;
  let energy = 0;
  for (const pc of window.__peerConnections ?? []) {
    for (const report of (await pc.getStats()).values()) {
      if (report.type === 'inbound-rtp' && report.kind === 'audio') {
        bytes += report.bytesReceived ?? 0;
        energy += report.totalAudioEnergy ?? 0;
      }
    }
  }
  return { bytes, energy };
})()`;

async function api(token: string, path: string, body?: object): Promise<{ id?: string }> {
  const response = await fetch(`${values.api}${path}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  });
  if (!response.ok) throw new Error(`POST ${path} answered ${response.status}`);
  return response.status === 204 ? {} : ((await response.json()) as { id?: string });
}

async function hears(page: Page): Promise<boolean> {
  const received: { bytes: number; energy: number } = await page.evaluate(RECEIVED_AUDIO);
  return received.bytes > 0 && received.energy > 0;
}

const forwarders: (() => void)[] = [];
for (const { service, port } of PUBLISHED) {
  if (!(await answers(port))) forwarders.push(forward(values.project, port, service));
}

const browser = await chromium.launch({
  channel: 'chrome',
  args: [
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
    '--autoplay-policy=no-user-gesture-required',
  ],
});

try {
  const ownerToken = mintToken({ sub: OWNER.sub, role: OWNER.role, ttl: '1h' });
  const memberToken = mintToken({ sub: MEMBER.sub, role: MEMBER.role, ttl: '1h' });
  const { id: partyId } = await api(ownerToken, '/v1/watch-parties', {
    visibility: 'unlisted',
    preset: 'friends',
  });
  if (!partyId) throw new Error('no party was created');
  await api(memberToken, `/v1/watch-parties/${partyId}/join`);
  step(`party ${partyId} created with a second member`);

  const open = async (token: string) => {
    const context = await browser.newContext({
      permissions: ['microphone'],
      storageState: { cookies: [sessionCookie(token, values.web)], origins: [] },
    });
    await context.addInitScript(TRACK_PEER_CONNECTIONS);
    const page = await context.newPage();
    page.setDefaultTimeout(30_000);
    page.on('pageerror', (error) => step(`browser page error: ${error.message}`));
    await page.goto(`${values.web}/parties/${partyId}`);
    await page.getByRole('button', { name: 'Join voice' }).first().click();
    await page.getByRole('button', { name: 'Leave voice' }).first().waitFor();
    return page;
  };
  const [first, second] = [await open(ownerToken), await open(memberToken)];
  step('both browsers joined voice');

  for (;;) {
    if ((await hears(first)) && (await hears(second))) break;
    if (Date.now() > deadline) throw new Error('the two browsers did not hear each other');
    await new Promise((settle) => setTimeout(settle, 500));
  }
  step("each browser received the other one's audio through LiveKit");
} finally {
  await browser.close();
  for (const stop of forwarders) stop();
}
