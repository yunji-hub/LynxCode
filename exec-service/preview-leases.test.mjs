import test from 'node:test';
import assert from 'node:assert/strict';
import { PreviewLeases } from './preview-leases.mjs';

test('one of multiple open documents keeps the project alive', () => {
  let now = 0;
  const leases = new PreviewLeases({ now: () => now });
  leases.update('project', 'tab-a', 1);
  leases.update('project', 'tab-b', 1);
  now = 1000; leases.update('project', 'tab-a', 2, true);
  now = 12000; assert.equal(leases.reclaimable('project', 0), false);
  leases.update('project', 'tab-b', 2);
  now = 61000; assert.equal(leases.reclaimable('project', 0), false);
  now = 72000; assert.equal(leases.reclaimable('project', 0), true);
});

test('last explicit release has ten seconds grace, including iframe-to-code switches', () => {
  let now = 0;
  const leases = new PreviewLeases({ now: () => now });
  leases.update('project', 'parent', 1);
  leases.update('project', 'iframe', 1);
  leases.update('project', 'iframe', 2, true);
  now = 11000; assert.equal(leases.reclaimable('project', 0), false);
  leases.update('project', 'parent', 2, true);
  now = 20999; assert.equal(leases.reclaimable('project', 0), false);
  now = 21000; assert.equal(leases.reclaimable('project', 0), true);
});

test('delayed requests cannot reverse a release; restoring a page renews it', () => {
  let now = 0;
  const leases = new PreviewLeases({ now: () => now });
  leases.update('project', 'tab', 2, true);
  now = 100; assert.equal(leases.update('project', 'tab', 1), false);
  now = 10000; assert.equal(leases.reclaimable('project', 0), true);
  leases.update('project', 'tab', 3);
  assert.equal(leases.reclaimable('project', 0), false);
});

test('orphaned startup expires at sixty seconds and inactive records are pruned', () => {
  let now = 59999;
  const leases = new PreviewLeases({ now: () => now });
  assert.equal(leases.reclaimable('project', 0), false);
  now = 60000; assert.equal(leases.reclaimable('project', 0), true);
  leases.update('old', 'tab', 1);
  now = 180001; leases.prune(new Map());
  assert.equal(leases.projects.has('old'), false);
});
