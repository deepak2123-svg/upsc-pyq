import { randomUUID } from 'node:crypto';
import { closeSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isDeepStrictEqual, parseArgs } from 'node:util';
import { THEMATIC_TARGETS, verifyThematicEvidence } from './verify-thematic-coverage.mjs';

const views = new Set(THEMATIC_TARGETS);
const eligible = new Set(['official-final', 'official-provisional', 'reasoned-verified']);
const revisionPattern = /^[a-z0-9-]+$/;
const sha256Pattern = /^[a-f0-9]{64}$/;
const defaultReleasePath = fileURLToPath(new URL('../content/thematic-placement-releases.json', import.meta.url));
const key = (...parts) => JSON.stringify(parts);
const readJson = path => JSON.parse(readFileSync(path, 'utf8'));

function check(condition, message) {
  if (!condition) throw new Error(message);
}

function loadLayout(label, evidence, baseline, verifierOptions) {
  const { errors, approved } = verifyThematicEvidence({ ...evidence, leaves: baseline?.leaves }, { ...verifierOptions, requirePaperScope: true });
  const { correctionScope } = verifierOptions;
  check(errors.length === 0, `${label} evidence failed verification:\n${errors.join('\n')}`);
  check(Array.isArray(baseline?.runtime), `Missing ${label} baseline runtime memberships.`);
  const leaves = new Set(baseline.leaves.map(row => key(row.viewId, row.leafId)));
  const occurrences = new Map();
  const identities = new Map();
  for (const { paperId, exam, year, questionSlots } of evidence.papers) {
    for (const { number, questionId, disposition } of questionSlots) {
      occurrences.set(key(paperId, number), key(exam, year, questionId ?? null, disposition));
      if (questionId) identities.set(questionId, { exam, year, disposition });
    }
  }
  const hashes = new Map();
  for (const { questionId, expectedSourceTextHash, expectedOptionsHash, expectedAnswerHash } of evidence.questions) {
    check(typeof expectedSourceTextHash === 'string' && sha256Pattern.test(expectedSourceTextHash),
      `Invalid expected source text hash for ${questionId} in ${label} evidence.`);
    check(typeof expectedOptionsHash === 'string' && sha256Pattern.test(expectedOptionsHash),
      `Invalid expected options hash for ${questionId} in ${label} evidence.`);
    check(typeof expectedAnswerHash === 'string' && sha256Pattern.test(expectedAnswerHash),
      `Invalid expected accepted-answer hash for ${questionId} in ${label} evidence.`);
    hashes.set(questionId, { expectedSourceTextHash, expectedOptionsHash, expectedAnswerHash });
  }
  const previous = new Map();
  for (const row of baseline.runtime) {
    const identity = identities.get(row?.questionId);
    check(eligible.has(identity?.disposition) && identity.exam === row.exam && identity.year === row.year
      && (!correctionScope || correctionScope.get(row.questionId)?.has(row.viewId))
      && leaves.has(key(row.viewId, row.leafId)), `Invalid ${label} baseline membership: ${key(row?.questionId, row?.viewId, row?.leafId)}.`);
    const id = key(row.questionId, row.viewId);
    const set = previous.get(id) ?? new Set();
    check(!set.has(row.leafId), `Duplicate ${label} baseline membership: ${key(row.questionId, row.viewId, row.leafId)}.`);
    set.add(row.leafId);
    previous.set(id, set);
  }
  const placements = new Map();
  for (const { questionId, viewId, leafId, role } of approved) {
    const id = key(questionId, viewId);
    const row = placements.get(id) ?? { primaryLeafId: null, additionalLeafIds: [] };
    if (role === 'primary') row.primaryLeafId = leafId;
    else row.additionalLeafIds.push(leafId);
    placements.set(id, row);
  }
  return { occurrences, hashes, previous, placements };
}

/** Compile release rows exclusively from verified semantic evidence. */
export function buildThematicPlacementRelease({ revision, officialEvidence, officialBaseline, legacyEvidence, legacyBaseline }, verifierOptions = {}) {
  check(typeof revision === 'string' && revisionPattern.test(revision), 'Invalid thematic release revision.');
  const official = loadLayout('PDF syllabus', officialEvidence, officialBaseline, verifierOptions);
  const legacy = loadLayout('Legacy syllabus', legacyEvidence, legacyBaseline, verifierOptions);
  check(isDeepStrictEqual(official.occurrences, legacy.occurrences), 'The two layouts disagree on source slots or dispositions.');
  check(isDeepStrictEqual(official.hashes, legacy.hashes), 'The two layouts disagree on source question IDs or hashes.');
  if (verifierOptions.preserveTargetApplicability) {
    check(verifierOptions.correctionScope instanceof Map, 'Layout-specific applicability requires a bounded correction scope.');
    const targetMembership = rows => new Set([...rows.keys()].map(id => {
      const [questionId, viewId] = JSON.parse(id);
      return key(questionId, viewId.split('-', 1)[0]);
    }));
    for (const [name, layout] of [['PDF syllabus', official], ['Legacy syllabus', legacy]]) {
      check(isDeepStrictEqual(targetMembership(layout.previous), targetMembership(layout.placements)),
        `Corrections change existing exam applicability in the ${name}.`);
    }
  } else {
    for (const id of new Set([...official.placements.keys(), ...legacy.placements.keys()])) {
      check(official.placements.has(id) && legacy.placements.has(id), `The layouts disagree on syllabus applicability for ${id}.`);
    }
  }
  const decisions = new Set([...official.placements.keys(), ...legacy.placements.keys(), ...official.previous.keys(), ...legacy.previous.keys()]);
  const placements = [];
  for (const id of [...decisions].sort()) {
    const [questionId, viewId] = JSON.parse(id);
    check(views.has(viewId) && official.hashes.has(questionId), `No complete placement evidence for ${id}.`);
    const defaultPlacement = { primaryLeafId: null, additionalLeafIds: [] };
    placements.push({
      questionId,
      target: viewId.split('-', 1)[0].toUpperCase(),
      viewId,
      ...official.hashes.get(questionId),
      ...(official.placements.get(id) ?? defaultPlacement),
      previousLeafIds: [...(official.previous.get(id) ?? [])].sort(),
      legacy: {
        ...(legacy.placements.get(id) ?? defaultPlacement),
        previousLeafIds: [...(legacy.previous.get(id) ?? [])].sort(),
      },
    });
  }
  check(placements.length > 0, 'There are no approved or previously published memberships in this release scope.');
  return { revision, placements };
}

export function updateThematicPlacementReleases(current, next, { checkOnly = false } = {}) {
  check(current?.version === 1 && Array.isArray(current.releases), 'Invalid thematic runtime release file.');
  const seen = new Set();
  for (const entry of current.releases) {
    check(typeof entry?.revision === 'string' && revisionPattern.test(entry.revision) && !seen.has(entry.revision)
      && Array.isArray(entry.placements) && entry.placements.length, 'Invalid or duplicate revision in thematic runtime release file.');
    seen.add(entry.revision);
  }
  const prior = current.releases.find(release => release.revision === next.revision);
  if (prior) {
    if (isDeepStrictEqual(prior, next)) return current;
    const priorShape = next.placements.map((row, index) => {
      const placement = { ...row };
      if (prior.placements[index]?.expectedAnswerHash === undefined) delete placement.expectedAnswerHash;
      return placement;
    });
    check(!checkOnly && next.placements.every(row => sha256Pattern.test(row.expectedAnswerHash ?? ''))
      && isDeepStrictEqual(prior, { ...next, placements: priorShape }),
    `Thematic release ${next.revision} differs from its reviewed evidence.`);
    return { ...current, releases: current.releases.map(release => release === prior ? next : release) };
  }
  check(!checkOnly, `Thematic release ${next.revision} is missing from the runtime release file.`);
  return { ...current, releases: [...current.releases, next] };
}

export function writeThematicPlacementRelease(release, { path = defaultReleasePath, checkOnly = false } = {}) {
  if (checkOnly) {
    updateThematicPlacementReleases(readJson(path), release, { checkOnly });
    return;
  }
  const lockPath = path + '.lock';
  const lock = openSync(lockPath, 'wx');
  try {
    const current = readJson(path);
    const updated = updateThematicPlacementReleases(current, release);
    if (updated === current) return;
    const temporaryPath = path + '.' + randomUUID() + '.tmp';
    try {
      writeFileSync(temporaryPath, JSON.stringify(updated, null, 2) + '\n', { flag: 'wx' });
      renameSync(temporaryPath, path);
    } finally {
      rmSync(temporaryPath, { force: true });
    }
  } finally {
    closeSync(lock);
    rmSync(lockPath);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { positionals, values } = parseArgs({ allowPositionals: true, options: { check: { type: 'boolean' } } });
    const [revision, officialEvidencePath, officialBaselinePath, legacyEvidencePath, legacyBaselinePath, output] = positionals;
    check(positionals.length === 5 || positionals.length === 6,
      'Usage: node scripts/build-thematic-placement-release.mjs [--check] REVISION PDF-EVIDENCE.json PDF-BASELINE.json LEGACY-EVIDENCE.json LEGACY-BASELINE.json [RELEASE-FILE.json]');
    const release = buildThematicPlacementRelease({
      revision,
      officialEvidence: readJson(officialEvidencePath), officialBaseline: readJson(officialBaselinePath),
      legacyEvidence: readJson(legacyEvidencePath), legacyBaseline: readJson(legacyBaselinePath),
    });
    writeThematicPlacementRelease(release, { path: output ? resolve(output) : undefined, checkOnly: values.check });
    process.stdout.write(JSON.stringify({ revision, placements: release.placements.length, checkOnly: values.check === true }) + '\n');
  } catch (error) {
    process.stderr.write(error.message + '\n');
    process.exitCode = 1;
  }
}
