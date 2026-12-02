const assert = require('node:assert/strict');
const test = require('node:test');
const { describeChanges } = require('../course-data.js');

test('describes changed fields with explicit labels for cleared values', () => {
  assert.deepEqual(
    describeChanges(
      { name: 'Programming Lab', credits: 1, examDay: 'D4', examSlot: 't2', prerequisites: ['CSE 1111'] },
      { name: 'Programming Lab', examDay: 'In-Class', prerequisites: ['None'] }
    ),
    [
      { field: 'Credits', oldVal: '1', newVal: 'Not listed' },
      { field: 'Exam routine', oldVal: 'Day 4 · T2', newVal: 'In-class / lab viva' },
      { field: 'Prerequisites', oldVal: 'CSE 1111', newVal: 'No prerequisites' }
    ]
  );
});

test('reports a curriculum-only change and retains both source values', () => {
  const first = { prerequisites: ['CSE 1111'], source: 'https://example.test/original' };
  const second = { prerequisites: ['CSE 1111'], source: 'https://example.test/revised' };
  const record = variant => ({ name: 'Data Structures', prerequisiteVariants: { 'BSDS-233': variant } });
  assert.deepEqual(describeChanges(record(first), record(second)), [{
    field: 'Prerequisites · BSDS-233',
    oldVal: 'CSE 1111\nSource: https://example.test/original',
    newVal: 'CSE 1111\nSource: https://example.test/revised'
  }]);
  assert.deepEqual(describeChanges(record(first), record(first)), []);
  assert.equal(describeChanges(record(first), 'Data Structures')[0].newVal, 'No separate rule');
});
