import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import {
  forgetPlatformPush,
  rememberPlatformPush,
  shouldRestorePlatformPush,
  subscribePlatformPush,
} from '../src/lib/platformPush.ts';
import { claimPlatformNotice, shouldShowUpdatesNotice } from '../src/lib/updatesNoticeVisibility.ts';

class MemoryStorage {
  values = new Map();
  getItem(key) { return this.values.get(key) ?? null; }
  setItem(key, value) { this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
}

beforeEach(() => {
  globalThis.localStorage = new MemoryStorage();
  globalThis.sessionStorage = new MemoryStorage();
  globalThis.window = { atob };
});

test('only restores an authorized device for the user who enabled push', () => {
  rememberPlatformPush('alice');
  assert.equal(shouldRestorePlatformPush('alice', 'granted'), true);
  assert.equal(shouldRestorePlatformPush('alice', 'denied'), false);
  assert.equal(shouldRestorePlatformPush('bob', 'granted'), false);
  forgetPlatformPush('alice');
  assert.equal(shouldRestorePlatformPush('alice', 'granted'), false);
});

test('restores a subscription on login and remembers it after server acceptance', async () => {
  const subscription = { toJSON: () => ({ endpoint: 'https://push.example/device' }), unsubscribe: async () => true };
  const pushManager = {
    getSubscription: async () => null,
    subscribe: async () => subscription,
  };
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { serviceWorker: { register: async () => ({ pushManager }) } },
  });
  const client = { auth: { getSession: async () => ({ data: { session: { user: { id: 'alice' }, access_token: 'token' } }, error: null }) } };
  const requests = [];
  await subscribePlatformPush(client, 'alice', 'AQ', async (path, init) => {
    requests.push({ path, init });
    return new Response(null, { status: 200 });
  });
  assert.equal(requests.length, 1);
  assert.equal(requests[0].path, '/api/friends/push-subscriptions');
  assert.equal(localStorage.getItem('bia_friends_push_user_id'), 'alice');
  assert.equal(shouldRestorePlatformPush('alice', 'granted'), true);
});

test('failed registration does not mark push as active or unsubscribe an existing device', async () => {
  let unsubscribed = false;
  const subscription = { toJSON: () => ({}), unsubscribe: async () => { unsubscribed = true; return true; } };
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { serviceWorker: { register: async () => ({ pushManager: { getSubscription: async () => subscription } }) } },
  });
  const client = { auth: { getSession: async () => ({ data: { session: { user: { id: 'alice' }, access_token: 'token' } }, error: null }) } };
  await assert.rejects(
    subscribePlatformPush(client, 'alice', 'AQ', async () => new Response('{}', { status: 500 })),
    /Não foi possível ativar/
  );
  assert.equal(unsubscribed, false);
  assert.equal(localStorage.getItem('bia_friends_push_user_id'), null);
  assert.equal(shouldRestorePlatformPush('alice', 'granted'), false);
});

test('does not register another account and cleans up a newly created subscription', async () => {
  let unsubscribed = false;
  const subscription = { toJSON: () => ({}), unsubscribe: async () => { unsubscribed = true; return true; } };
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { serviceWorker: { register: async () => ({ pushManager: {
      getSubscription: async () => null,
      subscribe: async () => subscription,
    } }) } },
  });
  const client = { auth: { getSession: async () => ({ data: { session: { user: { id: 'bob' }, access_token: 'token' } }, error: null }) } };
  let requested = false;
  await assert.rejects(subscribePlatformPush(client, 'alice', 'AQ', async () => {
    requested = true;
    return new Response(null, { status: 200 });
  }), /sessão expirou/);
  assert.equal(requested, false);
  assert.equal(unsubscribed, true);
  assert.equal(shouldRestorePlatformPush('alice', 'granted'), false);
});

test('shows only active CEO publications once per user and again for a new publication', () => {
  const notice = { id: 'first', active: true, title: 'Update', body: 'Text', publishedAt: '2026-01-01' };
  assert.equal(claimPlatformNotice('alice', null), false);
  assert.equal(claimPlatformNotice('alice', { ...notice, active: false }), false);
  assert.equal(claimPlatformNotice('alice', notice), true);
  assert.equal(claimPlatformNotice('alice', notice), false);
  assert.equal(claimPlatformNotice('bob', notice), true);
  assert.equal(claimPlatformNotice('alice', { ...notice, id: 'second' }), true);
});

test('the home badge is shown for one browser session per publication', () => {
  const notice = { id: 'first', active: true, title: 'Update', body: 'Text', publishedAt: '2026-01-01' };
  assert.equal(shouldShowUpdatesNotice('alice', notice), true);
  assert.equal(shouldShowUpdatesNotice('alice', notice), true);
  globalThis.sessionStorage = new MemoryStorage();
  assert.equal(shouldShowUpdatesNotice('alice', notice), false);
  assert.equal(shouldShowUpdatesNotice('alice', { ...notice, id: 'second' }), true);
  assert.equal(shouldShowUpdatesNotice('alice', { ...notice, active: false }), false);
});
