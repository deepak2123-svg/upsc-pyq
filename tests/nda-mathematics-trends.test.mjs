import assert from 'node:assert/strict';
import test from 'node:test';
import {ndaMathematicsChapters} from '../lib/nda-mathematics-taxonomy.ts';
import {NDA_COMBINED_SESSION} from '../lib/pyq-exams.ts';
import {getPaperPracticeRows,resolvePaperKeys} from '../lib/paper-practice-catalog.ts';
import {getPreparationInventory,preparationPathResolver} from '../lib/preparation-catalog.ts';
import {questionEligible} from '../lib/question-review.ts';
import {getTrendQuestions} from '../lib/trends-catalog.ts';

test('NDA Mathematics Trends matches the scored papers and their primary syllabus leaves', () => {
  const inventory = getPreparationInventory('NDA');
  const nodes = new Map(inventory.nodes.map(node => [node.id, node]));
  const resolve = preparationPathResolver(inventory);
  const scopeKey = (year, term, chapter, subtopic) => JSON.stringify([year, term, chapter, subtopic]);
  const expectedCounts = new Map();
  const scoredIds = new Set();
  let printed = 0;
  let paperCount = 0;
  for (const paper of getPaperPracticeRows().filter(row => row.exam === 'NDA' && row.id.endsWith(':Mathematics'))) {
    const [, term] = paper.id.split(':');
    for (const [year, coverage] of Object.entries(paper.coverage ?? {})) {
      const scored = resolvePaperKeys([`${paper.id}:${year}`]).filter(question => questionEligible(question.id));
      assert.equal(scored.length, coverage.available, `${year} ${term}`);
      paperCount++;
      printed += coverage.printed;
      for (const question of scored) {
        assert.ok(!scoredIds.has(question.id), question.id);
        scoredIds.add(question.id);
        const path = resolve(question);
        assert.ok(nodes.get(path?.subtopicId)?.questionIdsByExam?.NDA.includes(question.id), question.id);
        const key = scopeKey(Number(year), term, path.topicId, path.subtopicId);
        expectedCounts.set(key, (expectedCounts.get(key) ?? 0) + 1);
      }
    }
  }
  assert.equal(paperCount, 25);
  assert.equal(printed, 3000);
  assert.equal(scoredIds.size, 2986);

  function scopeId(href) {
    const url = new URL(href, 'http://localhost');
    assert.equal(url.pathname, '/prepare/NDA');
    assert.equal(url.searchParams.get('view'), 'nda-maths');
    return url.searchParams.get('scope');
  }
  const counts = new Map();
  const trends = getTrendQuestions().filter(row => row.exam === 'NDA' && row.paper === 'Mathematics');
  for (const row of trends) {
    const chapter = nodes.get(scopeId(row.componentStudyPath));
    const subtopic = nodes.get(scopeId(row.studyPath));
    assert.equal(chapter?.label, row.component);
    assert.equal(chapter.kind, 'topic');
    assert.equal(subtopic?.label, row.subcomponent);
    assert.equal(subtopic.kind, 'subtopic');
    assert.equal(subtopic.parentId, chapter.id);
    assert.equal(row.taxonomyId, subtopic.id);
    const key = scopeKey(row.year, row.term, chapter.id, subtopic.id);
    counts.set(key, (counts.get(key) ?? 0) + row.count);
  }
  assert.deepEqual(counts, expectedCounts);
  assert.deepEqual([...new Set(trends.map(row => row.component))].sort(),
    ndaMathematicsChapters.map(([chapter]) => chapter).sort());

  const combined = trends.filter(row => row.year === 2020);
  assert.deepEqual([...new Set(combined.map(row => row.term))], [NDA_COMBINED_SESSION]);
  assert.equal(combined.reduce((sum, row) => sum + row.count, 0), 119);
  const lastTen = trends.filter(row => row.year >= 2017 && row.year <= 2026);
  assert.equal(lastTen.reduce((sum, row) => sum + row.count, 0), 2267);
  assert.equal(lastTen.filter(row => row.component === 'Trigonometry — Ratios, Identities and Equations')
    .reduce((sum, row) => sum + row.count, 0), 191);
});
