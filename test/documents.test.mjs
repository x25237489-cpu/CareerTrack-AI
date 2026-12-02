import test from 'node:test';
import assert from 'node:assert/strict';
import { blocksFromText, safeFileStem } from '../documents.js';

const cv = '# Test Candidate\nContact details\n\n## Experience\n### Audit Analyst | Test Firm\n- Tested controls and reported findings.';

test('CV structure and filenames are safe', () => {
  assert.deepEqual(blocksFromText(cv).map(block => block.type), ['title', 'paragraph', 'heading', 'subheading', 'bullet']);
  assert.equal(safeFileStem({ company: 'A/B', title: 'Audit: Graduate' }, 'cv'), 'A-B-Audit-Graduate-CV-DRAFT');
});


