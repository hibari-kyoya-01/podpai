import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pickLungMood } from '../../src/config/lung-mood.config.ts';
import { childrenToClear, isQuestionVisible } from '../../src/data/question-branching.ts';
import { EMPTY_ANSWERS } from '../../src/types/questionnaire.ts';

const A = (p: object) => ({ ...EMPTY_ANSWERS, ...p });

test('mood thresholds', () => {
  assert.equal(pickLungMood(1.1, A({ mask_type: 'n95' })), 'grateful');
  assert.equal(pickLungMood(1.1, A({})), 'happy');
  assert.equal(pickLungMood(1.2, A({})), 'happy');
  assert.equal(pickLungMood(1.3, A({})), 'silly');
  assert.equal(pickLungMood(1.61, A({})), 'angry');
  assert.equal(pickLungMood(1.0, A({ mask_type: 'n95', indoor_sources: ['incense'] })), 'angry');
});

test('branching questions', () => {
  assert.equal(isQuestionVisible('commute_duration', A({})), false);
  assert.equal(isQuestionVisible('commute_duration', A({ commute_mode: 'wfh' })), false);
  assert.equal(isQuestionVisible('commute_duration', A({ commute_mode: 'motorcycle' })), true);
  assert.equal(isQuestionVisible('exercise_time', A({ outdoor_exercise_freq: 'never' })), false);
  assert.equal(isQuestionVisible('exercise_type', A({ outdoor_exercise_freq: '1_2' })), true);
  assert.equal(isQuestionVisible('mask_fit', A({ mask_type: 'none' })), false);
  assert.equal(isQuestionVisible('mask_fit', A({ mask_type: 'cloth' })), true);
  assert.equal(isQuestionVisible('age', A({})), true);
  assert.deepEqual(childrenToClear(A({ commute_mode: 'wfh', outdoor_exercise_freq: '3_4', mask_type: 'n95' })), ['commute_duration']);
});
