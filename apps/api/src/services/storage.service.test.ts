import assert from 'node:assert/strict';
import { test } from 'node:test';

const boundary = require.resolve('../config/supabase');
let injectedStorage: any;
require.cache[boundary] = {
  id: boundary, filename: boundary, loaded: true,
  exports: { getSupabaseDbAdmin: () => ({ storage: injectedStorage }) },
} as NodeModule;
const { ensurePublicBusinessBucket, uploadImageToSupabase } = require('./storage.service') as typeof import('./storage.service');

function fixture(initial: 'public' | 'private' | 'absent' = 'public') {
  let state = initial;
  let readFailure = false;
  let creation: 'success' | 'public-race' | 'private-race' | 'failure' | 'throw' = 'success';
  const calls: string[] = [];
  const storage: any = {
    async listBuckets() {
      calls.push('list');
      return { data: state === 'absent' ? [] : [{ id: 'business-assets', name: 'business-assets', public: state === 'public' }],
        error: readFailure ? { message: 'Bearer private-storage-token' } : null };
    },
    async createBucket(name: string, options: unknown) {
      calls.push('create');
      assert.equal(name, 'business-assets');
      assert.deepEqual(options, { public: true });
      if (creation === 'success' || creation === 'public-race') state = 'public';
      if (creation === 'private-race') state = 'private';
      if (creation === 'throw') throw new Error('private-storage-token');
      return { data: null, error: creation === 'success' ? null : { message: 'private-storage-token' } };
    },
  };
  return { storage, calls, setState: (value: typeof state) => { state = value; },
    failRead: () => { readFailure = true; }, creation: (value: typeof creation) => { creation = value; } };
}

test('existing public bucket is validated on every call, not cached across a privacy change', async () => {
  const f = fixture();
  await ensurePublicBusinessBucket(f.storage);
  assert.deepEqual(f.calls, ['list']);
  f.setState('private');
  await assert.rejects(ensurePublicBusinessBucket(f.storage), /must be public; ask an operator/);
  assert.deepEqual(f.calls, ['list', 'list']);
});

for (const creation of ['success', 'public-race', 'private-race', 'failure', 'throw'] as const) {
  test(`missing bucket creation revalidates ${creation} without changing existing privacy`, async () => {
    const f = fixture('absent');
    f.creation(creation);
    if (creation === 'success' || creation === 'public-race') await ensurePublicBusinessBucket(f.storage);
    else await assert.rejects(ensurePublicBusinessBucket(f.storage), (error: any) => {
      assert.equal(error.statusCode, 500);
      assert.doesNotMatch(error.message, /private-storage-token/);
      return true;
    });
    assert.deepEqual(f.calls, ['list', 'create', 'list']);
  });
}

test('metadata failure never triggers creation or leaks raw storage text', async () => {
  const f = fixture('absent');
  f.failRead();
  await assert.rejects(ensurePublicBusinessBucket(f.storage), /Unable to prepare storage bucket business-assets/);
  assert.deepEqual(f.calls, ['list']);
  f.storage.listBuckets = async () => { throw new Error('Bearer private-storage-token'); };
  await assert.rejects(ensurePublicBusinessBucket(f.storage), (error: any) => !error.message.includes('private-storage-token'));
});

test('failed post-create metadata read is not treated as readiness', async () => {
  const f = fixture('absent');
  const create = f.storage.createBucket;
  f.storage.createBucket = async (...args: unknown[]) => {
    const result = await create(...args);
    f.failRead();
    return result;
  };
  await assert.rejects(ensurePublicBusinessBucket(f.storage), /Unable to prepare/);
  assert.deepEqual(f.calls, ['list', 'create', 'list']);
});

test('logo and cover uploads share injected readiness and retain one bounded missing-bucket retry', async () => {
  const f = fixture('absent');
  injectedStorage = f.storage;
  let uploads = 0;
  f.storage.from = (name: string) => {
    assert.equal(name, 'business-assets');
    return {
      async upload(path: string, _buffer: Buffer, options: unknown) {
        f.calls.push('upload');
        assert.match(path, /^(logos|covers)\/[0-9a-f-]+\.png$/);
        assert.deepEqual(options, { contentType: 'image/png', upsert: false });
        uploads += 1;
        return { error: uploads === 1 ? { message: 'Bucket not found' } : null };
      },
      getPublicUrl: (path: string) => ({ data: { publicUrl: `https://images.example/${path}` } }),
    };
  };
  const file = { buffer: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]) } as Express.Multer.File;
  assert.match(await uploadImageToSupabase(file, 'logos'), /^https:\/\/images.example\/logos\//);
  assert.deepEqual(f.calls, ['list', 'create', 'list', 'upload', 'list', 'upload']);
  assert.match(await uploadImageToSupabase(file, 'covers'), /^https:\/\/images.example\/covers\//);
  f.setState('private');
  await assert.rejects(uploadImageToSupabase(file, 'logos'), /must be public/);
  assert.equal(uploads, 3);
});
