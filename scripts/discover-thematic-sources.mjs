import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const firstYear = 2013;
const lastYear = 2026;

// The queue is derived from examination sittings, independently of imported question IDs.
export function thematicSourceSlots() {
  const papers = [];
  function add(exam, year, sitting, paper, documentCandidate) {
    const paperId = [exam, year, sitting, paper].filter(Boolean).join('-').toLowerCase();
    papers.push({ paperId, exam, year, sitting, paper, documentCandidate });
  }

  for (let year = lastYear; year >= firstYear; year--) {
    for (const [paper, directory] of [['gs-i', 'GS'], ['gs-ii', 'CSAT']]) {
      add('CSE', year, null, paper, `CSE PYP/${year}/${directory}/Question Paper.pdf`);
    }
    add('CAPF', year, null, 'paper-i', `CAPF PYP/${year}.pdf`);
    for (const sitting of ['II', 'I']) {
      for (const [paper, directory] of [
        ['english', 'English'], ['gk', 'General Knowledge'], ['maths', 'Elementary Mathematics'],
      ]) {
        add('CDS', year, sitting, paper, `CDS PYP/${year}-${sitting === 'I' ? 1 : 2}/${directory}/Question Paper.pdf`);
      }
    }

    // UPSC held NDA I and II 2020 together with one Mathematics and one GAT paper.
    // https://www.upsc.gov.in/uploads/2026/06/71st-Annual-Report.pdf#page=86
    for (const sitting of year === 2020 ? ['I+II'] : ['II', 'I']) {
      const filePart = { I: '1', II: '2', 'I+II': '1 and 2' }[sitting];
      for (const [paper, directory] of [['maths', 'Math'], ['gat', 'GAT']]) {
        add('NDA', year, sitting, paper, `NDA PYP/${directory}/${year}-${filePart}.pdf`);
      }
    }
  }
  return papers;
}

export function discoverThematicSourceCandidates(sourceRoot) {
  return thematicSourceSlots().map(paper => {
    const path = join(sourceRoot, paper.documentCandidate);
    if (!existsSync(path)) return { ...paper, discovery: 'local-candidate-missing' };
    const bytes = readFileSync(path);
    if (!bytes.subarray(0, 1024).includes('%PDF-')) {
      return { ...paper, discovery: 'local-candidate-is-not-a-pdf' };
    }
    return {
      ...paper,
      discovery: 'unreviewed-local-pdf',
      bytes: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex'),
    };
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [sourceRoot, output] = process.argv.slice(2);
  if (!sourceRoot || !output) throw new Error('Usage: node scripts/discover-thematic-sources.mjs <source-root> <output.json>');
  const papers = discoverThematicSourceCandidates(sourceRoot);
  const totals = Object.fromEntries(['CSE', 'CAPF', 'CDS', 'NDA'].map(exam => {
    const queue = papers.filter(paper => paper.exam === exam);
    return [exam, { expected: queue.length, localCandidates: queue.filter(paper => paper.sha256).length }];
  }));
  const result = {
    version: 1, firstYear, lastYear,
    status: 'discovery-only',
    totals, papers,
  };
  writeFileSync(output, JSON.stringify(result, null, 2) + '\n');
  process.stdout.write(JSON.stringify(totals) + '\n');
}
