import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { stripTypeScriptTypes } from 'node:module';

test('overlapping history reads keep the newest result and loading state', async () => {
  const source = fs.readFileSync('src/components/sidebar/Menu.client.tsx', 'utf8');
  const body = source.slice(source.indexOf('  const loadEntries ='), source.indexOf('  const loadProjectViewLimit'));
  const pending = [];
  let list, loading;
  const context = vm.createContext({
    historyRequest: { current: 0 }, db: {}, searchValue: '',
    getAll: () => new Promise((resolve, reject) => pending.push({ resolve, reject })),
    setIsLoading: value => { loading = value; }, setList: value => { list = value; },
    setTotalItems() {}, setTotalPages() {}, t: value => value, console,
  });
  vm.runInContext(stripTypeScriptTypes(body) + '\nglobalThis.load = loadEntries;', context);
  const first = context.load();
  const second = context.load();
  pending[0].resolve([{ id: 'old', title: 'Old' }]);
  await first;
  assert.equal(loading, true);
  assert.equal(list, undefined);
  pending[1].resolve([{ id: 'new', title: 'New' }]);
  await second;
  assert.equal(loading, false);
  assert.equal(list[0].id, 'new');
});
