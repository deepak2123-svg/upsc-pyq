import { randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

// Read the public wire contract here so an app decoder regression cannot
// change both the published inventory and the expected membership comparison.
const sources = ['CSE', 'CAPF', 'CDS', 'NDA'];
const viewsByExam = {
  NDA: ['nda-maths', 'nda-english', 'nda-gs', 'nda-science'],
  CDS: ['cds-english', 'cds-gk', 'cds-maths'],
  CSE: ['cse-gs', 'cse-csat'],
};
const kinds = ['head', 'topic', 'subtopic'];
const fullCommit = /^[a-f\d]{40}(?:[a-f\d]{24})?$/i;
const hasText = value => typeof value === 'string' && value.trim().length > 0;
const bySource = values => Object.fromEntries(sources.map((exam, index) => [exam, values[index]]));
const membershipKey = ({ viewId, leafId, questionId, exam, year }) => JSON.stringify([viewId, leafId, questionId, exam, year]);

function check(condition, message) {
  if (!condition) throw new Error(message);
}

function uniqueSet(values, label) {
  check(Array.isArray(values) && values.every(hasText), `Invalid ${label}.`);
  const set = new Set(values);
  check(set.size === values.length, `Duplicate ${label}.`);
  return set;
}

function compareSets(first, second, label) {
  for (const value of first) check(second.has(value), `${label} is missing ${value}.`);
  for (const value of second) check(first.has(value), `${label} unexpectedly includes ${value}.`);
}

function indexOfRows(rows, label) {
  check(Array.isArray(rows), `Missing ${label}.`);
  const ids = uniqueSet(rows.map(row => row?.id), label);
  return new Map([...ids].map((id, index) => [id, rows[index]]));
}

function readCompact(inventory, label) {
  if (!Object.hasOwn(inventory, 'packedNodes')) return inventory;
  const { scopeIds, packedNodes, subjects } = inventory;
  uniqueSet(scopeIds, `${label} scope IDs`);
  check(Array.isArray(subjects) && Array.isArray(packedNodes) && scopeIds.length === subjects.length + packedNodes.length,
    `Incorrect compact index length for ${label}.`);
  for (const [index, subject] of subjects.entries()) {
    check(subject?.id === scopeIds[index], `Incorrect compact subject index for ${label}.`);
  }
  function scopeId(index) {
    check(Number.isInteger(index) && index >= 0 && index < scopeIds.length, `Invalid compact scope index for ${label}: ${index}.`);
    return scopeIds[index];
  }
  const nodes = packedNodes.map((row, index) => {
    check(Array.isArray(row) && (row.length === 8 || row.length === 9), `Malformed compact node in ${label}.`);
    const [, kindIndex, subjectIndex, parentIndex, , rawCounts, rawMembers, legacyOnly, questionCount] = row;
    const id = scopeIds[subjects.length + index];
    const kind = kinds[kindIndex];
    check(Number.isInteger(kindIndex) && kind && Number.isInteger(subjectIndex) && subjectIndex < subjects.length
      && typeof legacyOnly === 'boolean' && Array.isArray(rawCounts) && rawCounts.length === sources.length,
    `Malformed compact node ${id} in ${label}.`);
    check(rawMembers === null && kind !== 'subtopic' || kind === 'subtopic' && Array.isArray(rawMembers) && rawMembers.length === sources.length,
      `Invalid compact members for ${id} in ${label}.`);
    return {
      id, label: row[0], kind, subjectId: scopeId(subjectIndex),
      parentId: parentIndex === null ? undefined : scopeId(parentIndex),
      order: row[4], legacyOnly, examCounts: bySource(rawCounts),
      questionCount: row.length === 9 ? questionCount : rawCounts.reduce((sum, value) => sum + value, 0),
      ...(rawMembers ? { questionIdsByExam: bySource(rawMembers) } : {}),
    };
  });
  return { ...inventory, nodes };
}

function evidenceIdentities(evidence) {
  check(Array.isArray(evidence?.papers) && evidence.papers.length > 0 && Array.isArray(evidence.questions), 'Expected an evidence register with source papers and questions.');
  const identities = new Map();
  for (const paper of evidence.papers) {
    const { paperId, exam, year, questionSlots } = paper;
    check(hasText(paperId) && sources.includes(exam) && Number.isInteger(year) && Array.isArray(questionSlots),
      `Invalid source paper in evidence: ${paperId}.`);
    for (const { questionId, number, disposition } of questionSlots) {
      if (questionId === null || questionId === undefined) continue;
      check(hasText(questionId) && Number.isInteger(number) && !identities.has(questionId), `Invalid or duplicate source slot in evidence: ${questionId}.`);
      identities.set(questionId, { paperId, exam, year, number, disposition });
    }
  }
  check(identities.size > 0, 'No canonical question IDs found in the evidence register.');
  for (const question of evidence.questions) {
    const identity = identities.get(question.questionId);
    check(identity?.paperId === question.paperId && identity.number === question.number,
      `Question does not match an evidence slot: ${question.questionId}.`);
  }
  return identities;
}

function countSources(ids) {
  const counts = bySource([0, 0, 0, 0]);
  for (const exam of ids.values()) counts[exam]++;
  return counts;
}

function verifyCounts(scope, expected, label) {
  for (const exam of sources) {
    check(scope.examCounts?.[exam] === expected[exam], `Wrong ${exam} count for ${scope.id} in ${label}. Expected ${expected[exam]}, received ${scope.examCounts?.[exam]}.`);
  }
  const total = Object.values(expected).reduce((sum, count) => sum + count, 0);
  check(scope.questionCount === total, `Wrong total for ${scope.id} in ${label}. Expected ${total}, received ${scope.questionCount}.`);
}

function inspectView(inventory, viewId, targets, evidence, { allCounts, allMemberships, scoped }, label) {
  const subjects = indexOfRows(inventory.subjects, `${label} subjects`);
  const nodes = indexOfRows(inventory.nodes, `${label} nodes`);
  if (scoped) {
    compareSets(targets, new Set(subjects.keys()), `${label} subjects`);
    for (const node of nodes.values()) check(targets.has(node.subjectId), `Unexpected subject for ${node.id} in ${label}.`);
  }
  const scopes = new Map();
  for (const id of targets) {
    const subject = subjects.get(id);
    check(subject && !subject.legacyOnly, `Missing visible subject ${id} in ${label}.`);
    scopes.set(id, subject);
  }
  const leaves = new Map();
  for (const node of nodes.values()) {
    if (node.legacyOnly || !targets.has(node.subjectId)) continue;
    check(kinds.includes(node.kind) && !scopes.has(node.id), `Invalid visible scope ${node.id} in ${label}.`);
    scopes.set(node.id, node);
    if (node.kind === 'subtopic') leaves.set(node.id, node);
  }
  check(leaves.size > 0, `No visible leaves for ${label}.`);

  function ancestors(node) {
    const seen = new Set([node.id]);
    for (let id = node.parentId; id; id = scopes.get(id).parentId) {
      check(scopes.has(id) && !seen.has(id), `Broken parent chain for ${node.id} in ${label}.`);
      seen.add(id);
    }
    const path = [...seen];
    check(path.at(-1) === node.subjectId, `Wrong subject parent for ${node.id} in ${label}.`);
    return path;
  }
  const ancestry = new Map([...scopes.values()].filter(scope => scope.kind).map(node => [node.id, ancestors(node)]));
  const scopeMembers = new Map([...scopes.keys()].map(id => [id, new Map()]));
  const visibleIds = new Map();
  const runtime = [];
  for (const leaf of leaves.values()) {
    const idsByExam = leaf.questionIdsByExam;
    check(idsByExam && Object.keys(idsByExam).length === sources.length, `Invalid source memberships for ${leaf.id} in ${label}.`);
    for (const exam of sources) {
      const ids = uniqueSet(idsByExam[exam], `${label} ${leaf.id} ${exam} memberships`);
      for (const questionId of ids) {
        const year = inventory.questionYearsById?.[questionId];
        check(Number.isInteger(year), `Missing year for question ${questionId} in ${label}.`);
        check(!visibleIds.has(questionId) || visibleIds.get(questionId) === exam, `Conflicting sources for question ${questionId} in ${label}.`);
        visibleIds.set(questionId, exam);
        for (const id of ancestry.get(leaf.id)) scopeMembers.get(id).set(questionId, exam);
        const source = evidence.get(questionId);
        if (source) {
          check(source.exam === exam && source.year === year, `Wrong source or year for question ${questionId} in ${label}.`);
        }
        if (source || allMemberships) runtime.push({ questionId, exam, year, viewId, leafId: leaf.id });
      }
    }
    verifyCounts(leaf, countSources(scopeMembers.get(leaf.id)), label);
  }
  for (const [id, scope] of scopes) {
    if (scope.kind === 'subtopic') continue;
    const ids = scopeMembers.get(id);
    if (allCounts || [...ids.keys()].some(questionId => evidence.has(questionId))) verifyCounts(scope, countSources(ids), label);
  }
  if (scoped) {
    check(inventory.totalCount === visibleIds.size && inventory.mappedCount === visibleIds.size,
      `Wrong compact total for ${label}. Expected ${visibleIds.size}, received ${inventory.totalCount}/${inventory.mappedCount}.`);
  }
  return { scopes, leaves, scopeMembers, runtime };
}

/** Compare the same public view across API responses and collect reviewed IDs. */
export function compareThematicInventories(inventories, evidence, { allCounts = false, allMemberships = false } = {}) {
  const identities = evidenceIdentities(evidence);
  const leaves = [];
  const runtime = [];
  const taxonomyVersions = {};
  for (const [exam, expectedViews] of Object.entries(viewsByExam)) {
    const inputs = inventories[exam];
    const full = inputs?.full;
    check(full?.preparationExam === exam && hasText(full.taxonomyVersion), `Wrong examination or missing taxonomy revision for ${exam} full inventory.`);
    taxonomyVersions[exam] = full.taxonomyVersion;
    const views = indexOfRows(full.preparationViews, `${exam} preparation views`);
    compareSets(new Set(expectedViews), new Set(views.keys()), `${exam} preparation views`);
    for (const viewId of expectedViews) {
      const scopedBody = inputs.compact?.[viewId];
      check(scopedBody?.preparationExam === exam && scopedBody.taxonomyVersion === full.taxonomyVersion,
        `Wrong examination or inconsistent taxonomy revision for ${viewId} compact inventory.`);
      const scoped = readCompact(scopedBody, viewId);
      const viewLabels = uniqueSet(views.get(viewId).subjectIds, `${viewId} subjects`);
      const compactView = scoped.preparationViews?.find(view => view?.id === viewId);
      compareSets(viewLabels, uniqueSet(compactView?.subjectIds, `${viewId} compact view subjects`), `${viewId} compact view subjects`);
      const fullOutput = inspectView(full, viewId, viewLabels, identities, { allCounts, allMemberships, scoped: false }, `${viewId} full`);
      const scopedOutput = inspectView(scoped, viewId, viewLabels, identities, { allCounts, scoped: true }, `${viewId} compact`);
      compareSets(new Set(fullOutput.scopes.keys()), new Set(scopedOutput.scopes.keys()), `${viewId} compact visible scopes`);
      for (const [id, scope] of fullOutput.scopes) {
        const other = scopedOutput.scopes.get(id);
        check(scope.kind === other.kind && scope.subjectId === other.subjectId && scope.parentId === other.parentId && scope.label === other.label,
          `Different scope path for ${id} in ${viewId} compact inventory.`);
        const left = fullOutput.scopeMembers.get(id);
        const right = scopedOutput.scopeMembers.get(id);
        compareSets(new Set(left.keys()), new Set(right.keys()), `${viewId} compact scope ${id}`);
        for (const [questionId, source] of left) {
          check(source === right.get(questionId) && full.questionYearsById[questionId] === scoped.questionYearsById[questionId],
            `Different source or year for ${questionId} in ${viewId} compact scope ${id}.`);
        }
      }
      for (const leafId of fullOutput.leaves.keys()) leaves.push({ viewId, leafId });
      runtime.push(...fullOutput.runtime);
    }
  }
  return { leaves, runtime, taxonomyVersions };
}

export async function captureThematicInventory(origin, evidence, options = {}) {
  const endpoint = new URL(origin);
  check(['http:', 'https:'].includes(endpoint.protocol) && !endpoint.username && !endpoint.password,
    'Enter a public HTTP or HTTPS site origin.');
  const { commit } = options;
  check(commit === undefined || typeof commit === 'string' && fullCommit.test(commit),
    'Enter the full Git commit hash for catalogue verification.');
  const expectedCommit = commit?.toLowerCase();
  const nonce = randomUUID();
  async function getInventory(exam, viewId) {
    const url = new URL('/api/pyqs/inventory', endpoint);
    url.searchParams.set('preparationExam', exam);
    url.searchParams.set('refresh', '1');
    url.searchParams.set('capture', nonce);
    if (viewId) {
      url.searchParams.set('format', 'compact');
      url.searchParams.set('viewId', viewId);
    }
    const response = await fetch(url, {
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache' },
      redirect: 'error',
      signal: AbortSignal.timeout(30_000),
    });
    check(response.ok, `Inventory ${viewId ?? exam} returned HTTP ${response.status}.`);
    if (expectedCommit) {
      const reported = response.headers.get('x-catalogue-commit');
      check(reported?.toLowerCase() === expectedCommit,
        `Wrong deployment commit for ${viewId ?? exam} inventory. Expected ${expectedCommit}, received ${reported ?? 'no X-Catalogue-Commit header'}.`);
    }
    return response.json();
  }
  const entries = await Promise.all(Object.entries(viewsByExam).map(async ([exam, views]) => {
    const [full, ...scoped] = await Promise.all([getInventory(exam), ...views.map(viewId => getInventory(exam, viewId))]);
    return [exam, { full, compact: Object.fromEntries(views.map((viewId, index) => [viewId, scoped[index]])) }];
  }));
  const report = compareThematicInventories(Object.fromEntries(entries), evidence, options);
  return expectedCommit ? { ...report, catalogueCommit: expectedCommit } : report;
}

/** Verify that the reviewed release accounts for the entire change between two full captures. */
export function verifyThematicInventoryDelta(before, after, releases, evidence, layout = 'pdf') {
  check(layout === 'pdf' || layout === 'legacy', 'Expected pdf or legacy inventory layout.');
  const identities = evidenceIdentities(evidence);
  const original = uniqueSet(before.runtime.map(membershipKey), 'baseline memberships');
  const published = uniqueSet(after.runtime.map(membershipKey), 'published memberships');
  const leafKey = ({ viewId, leafId }) => JSON.stringify([viewId, leafId]);
  const originalLeaves = uniqueSet(before.leaves.map(leafKey), 'baseline leaves');
  const leaves = uniqueSet(after.leaves.map(leafKey), 'published leaves');
  const expected = new Set(original);
  const currentByViewAndQuestion = new Map();
  const scopeKey = ({ viewId, questionId }) => JSON.stringify([viewId, questionId]);
  for (const row of before.runtime) {
    if (!identities.has(row.questionId)) continue;
    const id = scopeKey(row);
    const members = currentByViewAndQuestion.get(id) ?? [];
    members.push(row.leafId);
    currentByViewAndQuestion.set(id, members);
  }
  for (const { questionId } of after.runtime) {
    const disposition = identities.get(questionId)?.disposition;
    check(!['withdrawn', 'quarantined', 'duplicate'].includes(disposition), `Ineligible source slot ${questionId} reached thematic practice.`);
  }
  for (const row of releases) {
    const { target, viewId, questionId } = row;
    const source = identities.get(questionId);
    check(source && viewsByExam[target]?.includes(viewId), `Invalid source or view in the reviewed release for ${questionId}.`);
    const placement = layout === 'legacy' ? row.legacy ?? row : row;
    const id = scopeKey(row);
    const previous = uniqueSet(placement.previousLeafIds, `previous leaves for ${id}`);
    compareSets(previous, new Set(currentByViewAndQuestion.get(id) ?? []), `Recorded before-state for ${id}`);
    const next = uniqueSet([...(placement.primaryLeafId ? [placement.primaryLeafId] : []), ...placement.additionalLeafIds], `final leaves for ${id}`);
    const key = leafId => membershipKey({ viewId, leafId, questionId, ...source });
    for (const leafId of previous) check(expected.delete(key(leafId)), `Expected baseline membership for ${id} in ${leafId}.`);
    for (const leafId of next) {
      check(leaves.has(JSON.stringify([viewId, leafId])), `Missing released leaf ${leafId} in ${viewId}.`);
      expected.add(key(leafId));
    }
    currentByViewAndQuestion.set(id, [...next]);
  }
  compareSets(expected, published, 'Published membership');
  return {
    before: original.size, after: published.size,
    additions: [...published].filter(key => !original.has(key)).length,
    removals: [...original].filter(key => !published.has(key)).length,
    addedLeaves: after.leaves.filter(row => !originalLeaves.has(leafKey(row))),
    removedLeaves: before.leaves.filter(row => !leaves.has(leafKey(row))),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { positionals, values } = parseArgs({
      allowPositionals: true,
      options: { 'all-counts': { type: 'boolean' }, 'all-memberships': { type: 'boolean' }, commit: { type: 'string' },
        before: { type: 'string' }, release: { type: 'string' }, layout: { type: 'string', default: 'pdf' } },
    });
    const [origin, evidencePath, outputPath] = positionals;
    check(origin && evidencePath && positionals.length <= 3,
      'Usage: node scripts/capture-thematic-inventory.mjs [--all-counts] [--all-memberships] [--commit FULL_SHA] [--before INVENTORY.json --release REVISION --layout pdf|legacy] ORIGIN EVIDENCE.json [OUTPUT.json]');
    check(Boolean(values.before) === Boolean(values.release), 'Inventory comparison requires both --before and --release.');
    const evidence = JSON.parse(readFileSync(evidencePath, 'utf8'));
    const result = await captureThematicInventory(origin, evidence, {
      allCounts: Boolean(values.release) || values['all-counts'], allMemberships: Boolean(values.release) || values['all-memberships'], commit: values.commit,
    });
    if (values.release) {
      const released = JSON.parse(readFileSync(new URL('../content/thematic-placement-releases.json', import.meta.url), 'utf8'));
      const revision = released.releases.find(row => row.revision === values.release);
      check(revision, `Unknown thematic release ${values.release}.`);
      const before = JSON.parse(readFileSync(values.before, 'utf8'));
      result.verifiedDelta = verifyThematicInventoryDelta(before, result, revision.placements, evidence, values.layout);
      if (outputPath) process.stdout.write(JSON.stringify(result.verifiedDelta) + '\n');
    }
    const serialized = JSON.stringify(result, null, 2) + '\n';
    if (outputPath) writeFileSync(outputPath, serialized);
    else process.stdout.write(serialized);
  } catch (error) {
    process.stderr.write(error.message + '\n');
    process.exitCode = 1;
  }
}
