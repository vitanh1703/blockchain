const test = require('node:test');
const assert = require('node:assert/strict');
const { nextSync } = require('../src/syncPlan');

const pub = { isPublic: true, deployBlock: 1000, latest: 5000, lastBlock: 4000, lastHash: '0xa', blockHash: '0xa' };
const local = { isPublic: false, latest: 50, lastBlock: 40, lastHash: '0xa', blockHash: '0xa' };

test('công cộng: lần đầu đọc từ block deploy, chừa 5 block xác nhận', () => {
  assert.deepEqual(nextSync({ ...pub, lastBlock: null }), { action: 'scan', from: 1000, target: 4995 });
});
test('công cộng: đọc tiếp từ block sau block cuối', () => {
  assert.deepEqual(nextSync(pub), { action: 'scan', from: 4001, target: 4995 });
});
test('công cộng: reorg chỉ lùi 100 block, không reset', () => {
  assert.deepEqual(nextSync({ ...pub, blockHash: '0xb' }), { action: 'rewind', from: 3900, target: 4995 });
});
test('công cộng: reorg không lùi quá block deploy', () => {
  assert.equal(nextSync({ ...pub, lastBlock: 1010, blockHash: '0xb' }).from, 1000);
});
test('công cộng: node RPC chưa có block thì đợi, không xoá dữ liệu', () => {
  assert.equal(nextSync({ ...pub, blockHash: undefined }).action, 'wait');
});
test('local: đọc tới block mới nhất', () => {
  assert.deepEqual(nextSync(local), { action: 'scan', from: 41, target: 50 });
});
test('local: Ganache khởi động lại (hash khác hoặc mất block) thì reset', () => {
  assert.deepEqual(nextSync({ ...local, blockHash: '0xb' }), { action: 'reset', from: 0, target: 50 });
  assert.equal(nextSync({ ...local, blockHash: undefined }).action, 'reset');
});
