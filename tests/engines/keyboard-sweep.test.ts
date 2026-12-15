import { test } from 'node:test';
import assert from 'node:assert/strict';
import { closedFocusCycles } from '../../lib/barrierlens/engines/keyboard-sweep';

const tab = (fromId: string, toId: string) => ({ fromId, toId, key: 'Tab' });
const back = (fromId: string, toId: string) => ({ fromId, toId, key: 'Shift+Tab' });

test('a field that refocuses itself is a closed self-loop', () => {
  assert.deepEqual(closedFocusCycles([tab('#zip', '#zip'), back('#zip', '#zip')]), [['#zip']]);
});

test('a dialog that cycles Tab between two controls is a closed cycle', () => {
  const cycles = closedFocusCycles([tab('#open', '#email'), tab('#email', '#send'), tab('#send', '#email')]);
  assert.equal(cycles.length, 1);
  assert.deepEqual([...cycles[0]].sort(), ['#email', '#send']);
});

test('a cycle with a way out is not closed', () => {
  assert.deepEqual(closedFocusCycles([tab('#a', '#b'), tab('#b', '#a'), tab('#b', '#c')]), []);
});

test('a plain forward walk has no cycle', () => {
  assert.deepEqual(closedFocusCycles([tab('#a', '#b'), tab('#b', '#c')]), []);
});

test('an ordinary page walked with Tab then Shift+Tab also forms a closed component', () => {
  // This is why the sweep only treats a closed cycle as a trap when the forward walk never left
  // the document and some controls were never reached.
  const cycles = closedFocusCycles([tab('#a', '#b'), tab('#b', '#c'), back('#c', '#b'), back('#b', '#a')]);
  assert.equal(cycles.length, 1);
});

test('arrow-key edges are ignored', () => {
  assert.deepEqual(closedFocusCycles([{ fromId: '#t1', toId: '#t2', key: 'ArrowRight' }, { fromId: '#t2', toId: '#t1', key: 'ArrowLeft' }]), []);
});
