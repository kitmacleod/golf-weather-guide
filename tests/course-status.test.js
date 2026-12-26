import assert from 'node:assert/strict';
import { test } from 'node:test';
import { feesChanged, NOTICE_READERS } from '../scripts/course-status.js';
import { BUILT_IN } from '../src/courses.js';

test('every club with a status page has a way to read it', () => {
  const clubs = BUILT_IN.filter((course) => course.statusPage).map((course) => course.name);
  assert.deepEqual(Object.keys(NOTICE_READERS).sort(), clubs.sort());
});

test('the Peterculter notice comes from its status box', () => {
  const html =
    '<a title="Course open, 16 holes">Course open, 16</a><div class="status-text coursestatus-text text-center">' +
    'Course open, 16 holes winter greens.\r\nFairway mats in use.\r\n24/12/2026</div>';
  assert.equal(
    NOTICE_READERS.Peterculter(html),
    'Course open, 16 holes winter greens. Fairway mats in use. 24/12/2026',
  );
});

test('the Cruden Bay notice stops before the practice areas', () => {
  const html =
    '<li><b>Championship &amp; St Olaf Course:</b> Frost Courses (Mats in use)</li><li>Chipping Greens: Closed</li>';
  assert.equal(NOTICE_READERS['Cruden Bay'](html), 'Championship & St Olaf Course: Frost Courses (Mats in use)');
  assert.equal(
    NOTICE_READERS['Cruden Bay']('<h3>Championship &amp; St Olaf Course</h3><p>Closed until noon</p><p>Shop open</p>'),
    'Championship & St Olaf Course Closed until noon',
  );
  assert.equal(NOTICE_READERS['Cruden Bay']('<p>Welcome</p>'), '');
});

test('fee changes are noticed', () => {
  assert.equal(feesChanged('Winter £120, summer £ 245', [120, 245]), false);
  assert.equal(feesChanged('Winter £130, summer £245', [120, 245]), true);
  assert.equal(feesChanged('£1200', [120]), true);
});
