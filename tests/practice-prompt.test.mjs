import assert from "node:assert/strict";
import test from "node:test";
import { formatPracticePrompt, formatPracticeText } from "../lib/practice-prompt.ts";
import { combinedQuestions } from "../lib/combined-question-bank.ts";
import fs from 'node:fs';

test("restores both lists in the compact geomorphology question", () => {
  const paper = JSON.parse(fs.readFileSync("content/nda-2014-ii-official-paper.json"));
  const question = paper.questions.find(question => question.id === "nda-2014-ii-75");
  const original = JSON.stringify(question);
  const [intro, table, code] = formatPracticePrompt(question.promptLines);
  assert.match(intro.text, /^Match List-I with List-II/);
  assert.equal(table.kind, "match-table");
  assert.equal(table.left.heading, "List-I");
  assert.equal(table.left.title, "Geographical feature");
  assert.equal(table.right.heading, "List-II");
  assert.equal(table.right.title, "Type of geographic process");
  assert.deepEqual(table.left.items.map(item => [item.label, item.punctuation, item.text]), [
    ["A", ".", "Cirque"],
    ["B", ".", "Yardang"],
    ["C", ".", "Barkhan"],
    ["D", ".", "Drumlin"],
  ]);
  assert.deepEqual(table.right.items.map(item => [item.label, item.text]), [
    ["1", "Erosional feature of wind"],
    ["2", "Depositional feature of glacier"],
    ["3", "Depositional feature of wind"],
    ["4", "Erosional feature of glacier"],
  ]);
  assert.deepEqual(code, { kind: "text", text: "Code:" });
  assert.equal(JSON.stringify(question), original);
});

test("reads stacked headings, delimited rows, and titles from the directions", () => {
  const cases = [
    ["nda-2015-i", 63, ["Compound", "Nature"], ["Sodium hydroxide", "Strong acid"]],
    ["nda-2015-ii", 83, ["Place", "Normal vegetation type"], ["Western Ghats", "Tropical Moist Deciduous"]],
    ["nda-2016-ii", 61, ["River", "Mouth of the river"], ["Danube", "North sea"]],
    ["nda-2017-i", 99, ["", ""], ["Manganese", "Uttarakhand"]],
  ];
  for (const [paperId, number, titles, firstItems] of cases) {
    const paper = JSON.parse(fs.readFileSync("content/" + paperId + "-official-paper.json"));
    const question = paper.questions.find(question => question.questionNumber === number);
    const table = formatPracticePrompt(question.promptLines).find(block => block.kind === "match-table");
    assert.ok(table, question.id);
    assert.deepEqual([table.left.title, table.right.title], titles, question.id);
    assert.deepEqual([table.left.items[0].text, table.right.items[0].text], firstItems, question.id);
    assert.deepEqual(table.left.items.map(item => item.label), ["A", "B", "C", "D"], question.id);
    assert.deepEqual(table.right.items.map(item => item.label), ["1", "2", "3", "4"], question.id);
  }
});

test("preserves parenthesis markers and leaves a malformed match written as supplied", () => {
  const input = "List I: List II: A) Alpha 1) One B) Beta 2) Two C) Gamma 3) Three";
  const [table] = formatPracticePrompt([input]);
  assert.equal(table.kind, "match-table");
  assert.deepEqual(table.left.items[1], { label: "B", punctuation: ")", text: "Beta" });
  assert.deepEqual(table.right.items[1], { label: "2", punctuation: ")", text: "Two" });
  const ambiguous = input.replace("B) Beta", "D) Beta");
  assert.deepEqual(formatPracticePrompt([ambiguous]), [{ kind: "text", text: ambiguous }]);
});

test("every text-to-text matching question renders both lists in source order", () => {
  const mapQuestions = new Set(["capf-2017-i-120", "capf-2019-i-113", "capf-2019-i-120", "cds-2015-1-10"]);
  let checked = 0;
  for (const question of combinedQuestions) {
    const source = question.promptLines.map(formatPracticeText).join(" ").replace(/\s+/g, " ");
    const hasTwoLists = /\bList\s*[-–—]?\s*(?:I|1)\b.*\bList\s*[-–—]?\s*(?:II|2)\b/i.test(source);
    if (!hasTwoLists || mapQuestions.has(question.id)) continue;
    const table = formatPracticePrompt(question.promptLines, { options: question.options })
      .find(block => block.kind === "match-table");
    assert.ok(table, question.id);
    for (const list of [table.left, table.right]) {
      let end = 0;
      assert.ok(list.items.length >= 2, question.id);
      for (const { label, punctuation, text } of list.items) {
        const item = label + punctuation + " " + text;
        const start = source.indexOf(item, end);
        assert.ok(text && start >= end, question.id + ": " + item);
        end = start + item.length;
      }
    }
    checked++;
  }
  assert.ok(checked >= 98);
});

test("a matching map keeps the left list and source directions beside the figure", () => {
  const cases = [
    ["capf-2017-i-120", "National Park", "Location in map", ["Code:"]],
    ["capf-2019-i-113", "River", "Location in map", ["① ② ③ ④", "Code: A B C D"]],
    ["capf-2019-i-120", "Border of Sikkim", "Location in map", ["Use the numbered locations shown in the original map.", "Code: A B C D"]],
    ["cds-2015-1-10", "Ocean current", "Location in Мар", []],
  ];
  for (const [id, leftTitle, rightTitle, directions] of cases) {
    const question = combinedQuestions.find(question => question.id === id);
    const [intro, map, ...trailing] = formatPracticePrompt(question.promptLines, { hasFigure: true });
    assert.match(intro.text, /^Match List I with List II/, id);
    assert.equal(map.kind, "match-figure", id);
    assert.equal(map.left.title, leftTitle, id);
    assert.deepEqual(map.left.items.map(item => item.label), ["A", "B", "C", "D"], id);
    assert.deepEqual(map.right, { heading: "List II", title: rightTitle }, id);
    assert.deepEqual(trailing.map(block => block.text), directions, id);
    assert.deepEqual(
      formatPracticePrompt(question.promptLines, { hasFigure: false }),
      question.promptLines.map(text => ({ kind: "text", text: formatPracticeText(text).trim() })),
      id,
    );
  }
});

test('NDA II 2026 preserves chemical tables and Roman-to-letter matching lists',()=>{
  const questions=JSON.parse(fs.readFileSync('content/reviewed-prelims-imports.json')).questions;
  for(const number of [84,90]) {
    const q=questions.find(q=>q.id===`nda-2026-ii-${number}`),before=JSON.stringify(q);
    const table=formatPracticePrompt(q.promptLines).find(b=>b.kind==='pair-table');
    assert.ok(table);assert.equal(table.rows.length,4);
    assert.deepEqual(table.rows.map(r=>r.marker),['I.','II.','III.','IV.']);
    assert.equal(JSON.stringify(q),before);
  }
  const q=questions.find(q=>q.id==='nda-2026-ii-126');
  const blocks=formatPracticePrompt(q.promptLines),table=blocks.find(b=>b.kind==='match-table');
  assert.ok(table);assert.deepEqual(table.left.items.map(r=>r.label),['I','II','III','IV']);
  assert.deepEqual(table.right.items.map(r=>r.label),['A','B','C','D']);
  assert.equal(table.right.items[3].text,'1891');
  assert.equal(blocks.at(-1).text,'Select the answer using the code given below:');
});

test('explicit source pairs become two columns without losing long descriptions or instructions',()=>{
  const imports=JSON.parse(fs.readFileSync('content/reviewed-prelims-imports.json')).questions;
  for(const n of [85,89,97]) {
    const question=imports.find(q=>q.id===`cse-2014-gs-i-${n}`),before=JSON.stringify(question.promptLines);
    const blocks=formatPracticePrompt(question.promptLines),table=blocks.find(b=>b.kind==='pair-table');
    assert.ok(table);assert.equal(table.rows.length,3);
    assert.deepEqual(table.rows.map(r=>r.marker),['1.','2.','3.']);
    assert.equal(blocks.at(-1).text,'Which of the pairs given above is/are correctly matched?');
    assert.equal(JSON.stringify(question.promptLines),before);
    for(const row of table.rows)assert.ok(question.promptLines.some(line=>formatPracticeText(line).includes(`${row.left}: ${row.right}`)));
  }
  const sculpture=formatPracticePrompt(imports.find(q=>q.id==='cse-2014-gs-i-85').promptLines).find(b=>b.kind==='pair-table');
  assert.equal(sculpture.leftTitle,'Famous work of sculpture');assert.equal(sculpture.rightTitle,'Site');
  assert.ok(sculpture.rows[0].left.includes('sorrowful figures of his followers below'));
  assert.equal(sculpture.rows[1].right,'Mount Abu');
});

test('paired-row formatting refuses guessed headings, incomplete pairs and broken numbering',()=>{
  const cases=[
    ['Consider the following:','1. Claim: explanation','2. Claim: explanation'],
    ['Consider the following pairs:','Vitamin : Deficiency disease','1. C : Scurvy','3. D : Rickets'],
    ['Consider the following pairs:','Vitamin : Deficiency disease','1. C : Scurvy','2. D'],
    ['Consider the following pairs:','1. Garba : Gujarat','2. Mohiniattam : Odisha'],
  ];
  for(const lines of cases)assert.ok(!formatPracticePrompt(lines).some(b=>b.kind==='pair-table'));
});

test('source-reviewed pilgrimage heading restores its two columns without editing the legacy transcript',()=>{
  const q=JSON.parse(fs.readFileSync('content/question-bank.json')).questions.find(q=>q.id==='cse-2015-gs-i-15');
  const before=JSON.stringify(q),blocks=formatPracticePrompt(q.promptLines),table=blocks.find(b=>b.kind==='pair-table');
  assert.equal(table.leftTitle,'Place of Pilgrimage');assert.equal(table.rightTitle,'Location');
  assert.deepEqual(table.rows.map(r=>[r.left,r.right]),[['Srisailam','Nallamala Hills'],['Omkareshwar','Satmala Hills'],['Pushkar','Mahadeo Hills']]);
  assert.equal(blocks.at(-1).text,'Which of the above pairs is/are correctly matched?');
  assert.equal(JSON.stringify(q),before);
});

test("prints legacy coordinate notation as conventional paper symbols", () => {
  assert.equal(
    formatPracticeText(String.raw`\\(15^{\circ}48^{\prime}00^{\prime\prime}\\) N`),
    "15°48′00″ N",
  );
  assert.equal(formatPracticeText(String.raw`\\(180^{\circ}\\) angle`), "180° angle");
  assert.equal(formatPracticeText(String.raw`\\(\\vec r + \\hat i\\)`), 'r⃗ + î');
});

test("separates statements even when dates contain numbered punctuation", () => {
  const blocks = formatPracticePrompt([
    "Which statements are correct? 1. Vernal equinox occurs on March 21. 2. Summer solstice occurs on December 22. 3. Autumnal equinox occurs on September 23. 4. Winter solstice occurs on June 21. Select the correct answer using the code given below:",
  ]);
  assert.deepEqual(blocks.map((block) => block.kind), ["text", "statement", "statement", "statement", "statement", "text"]);
  assert.deepEqual(blocks.filter((block) => block.kind === "statement").map((block) => block.marker), ["1.", "2.", "3.", "4."]);
  assert.equal(blocks[1].text, "Vernal equinox occurs on March 21.");
});

test('starts Statement I and Statement II on separate paper lines throughout the corpus',()=>{
  const files=fs.readdirSync('content').filter(file=>file.endsWith('-official-paper.json'));
  let checked=0;
  for(const file of files){
    const paper=JSON.parse(fs.readFileSync(`content/${file}`));
    for(const question of paper.questions??[]){
      const text=(question.promptLines??[]).join(' ');
      if(!/\bStatement\s*[-–—]?\s*I\s*:/i.test(text)||!/\bStatement\s*[-–—]?\s*II\s*:/i.test(text))continue;
      const statements=formatPracticePrompt(question.promptLines,{options:question.options}).filter(block=>block.kind==='statement');
      assert.deepEqual(statements.slice(0,2).map(block=>block.marker),['Statement I:','Statement II:'],question.id);
      assert.ok(statements[0].text&&statements[1].text,question.id);
      checked+=1;
    }
  }
  assert.ok(checked>=20,'the corpus gate must retain all paired Statement I/II questions');

  const paper=JSON.parse(fs.readFileSync('content/nda-2016-ii-official-paper.json'));
  const question=paper.questions.find(question=>question.promptLines?.some(line=>line.includes('Too much salt content')));
  const statements=formatPracticePrompt(question.promptLines,{options:question.options}).filter(block=>block.kind==='statement');
  assert.deepEqual(statements.map(({marker,text})=>({marker,text})),[
    {marker:'Statement I:',text:'Too much salt content in diet could be one of the reasons for kidney failure.'},
    {marker:'Statement II:',text:'High salt may cause high blood pressure.'},
  ]);
});

test("restores spot-the-error fragments as one labelled sentence without changing source text", () => {
  const question=JSON.parse(fs.readFileSync('content/nda-2015-i-official-paper.json')).questions.find(q=>q.id==='nda-2015-i-3');
  const before=JSON.stringify(question.promptLines);
  const blocks=formatPracticePrompt(question.promptLines);
  assert.equal(blocks.length,1);
  assert.equal(blocks[0].kind,'error-line');
  assert.deepEqual(blocks[0].segments.map(segment=>segment.marker),['(a)','(b)','(c)']);
  assert.deepEqual(blocks[0].segments.map(segment=>segment.text),[
    'Since it was his first election campaign, the candidate was confused;',
    'none could clearly understand',
    'either the principles he stood for or the benefits he promised.',
  ]);
  assert.equal(JSON.stringify(question.promptLines),before);
});

test("restores flattened inline spot-the-error fragments for every completed source paper", () => {
  const files=fs.readdirSync('content').filter(file=>file.endsWith('-official-paper.json'));
  let checked=0;
  for(const file of files) {
    const paper=JSON.parse(fs.readFileSync(`content/${file}`));
    for(const question of paper.questions??[]) {
      const line=(question.promptLines??[]).join(' ');
      const markerOptions=Object.values(question.options??{}).filter(value=>/^\([abc]\)$/i.test(String(value).trim()));
      if(markerOptions.length!==3 || !/\(a\).*\(b\).*\(c\)/i.test(line))continue;
      const before=JSON.stringify(question);
      const blocks=formatPracticePrompt(question.promptLines);
      assert.equal(blocks.length,1,question.id);
      assert.equal(blocks[0].kind,'error-line',question.id);
      assert.deepEqual(blocks[0].segments.map(segment=>segment.marker),['(a)','(b)','(c)'],question.id);
      assert.ok(blocks[0].segments.every(segment=>segment.text&&!/\([a-d]\)/i.test(segment.text)),question.id);
      assert.equal(JSON.stringify(question),before,question.id);
      checked+=1;
    }
  }
  assert.ok(checked>=25,'the corpus gate must retain all remaining marker-only inline error-spotting records');
});

test('NDA II 2015 Q42-Q50 retain the exact printed error fragments',()=>{
  const paper=JSON.parse(fs.readFileSync('content/nda-2015-ii-official-paper.json'));
  const expected={
    42:['I am told','John is ill','since Monday.'],
    43:['I shall leave school','as soon as','I shall find a job.'],
    44:['He is a rich man:','he is owning','a number of buildings in Bombay.'],
    45:['We were able to make it','in spite of','a bad weather.'],
    46:['Neither of the two letters of credit','were useful','when he needed it.'],
    47:['Little he realized',"that he wouldn't live",'to see his grandson married.'],
    48:['A difficult syllabus','is supposed to hurt','juvenile mind.'],
    49:['The voice of sanity and patriotism','are important to dispel','the prevailing confusion.'],
    50:['You were going to explain','your late arrival,',"isn't it?"],
  };
  for(const [number,fragments] of Object.entries(expected)){
    const question=paper.questions.find(question=>question.questionNumber===Number(number));
    assert.ok(question,`Q${number}`);
    assert.deepEqual(['A','B','C'].map(key=>question.options[key]),fragments,question.id);
    const blocks=formatPracticePrompt(question.promptLines,{options:question.options});
    assert.equal(blocks[0].kind,'error-line',question.id);
    assert.deepEqual(blocks[0].segments.map(segment=>segment.text),fragments,question.id);
  }
});

test("inline error formatting is conservative and preserves ordinary option-like prose",()=>{
  assert.deepEqual(formatPracticePrompt(['Choose (a) Alpha (b) Beta (c) Gamma']),[
    {kind:'text',text:'Choose (a) Alpha (b) Beta (c) Gamma'},
  ]);
});

test('restores ordering-of-words fragments with paper-style P Q R S labels',()=>{
  const sequenceOptions={A:'PQRS',B:'QPRS',C:'RQPS',D:'SRQP'};
  const inline=formatPracticePrompt(['His uncle for success in life, (P) always advised his son, (Q) who was a self-made man (R) to depend on his own efforts (S) The proper sequence should be:'],{options:sequenceOptions});
  assert.equal(inline[0].kind,'word-order');
  assert.deepEqual(inline[0].segments.map(segment=>segment.marker),['P','Q','R','S']);
  assert.equal(inline[0].segments[0].text,'His uncle for success in life,');
  assert.equal(inline[1].text,'The proper sequence should be:');
  const labelled=formatPracticePrompt(['The following parts are jumbled. Select the proper sequence.','P : participate in the function','Q : many of the people who had come to','R : the auditorium was over-crowded','S : could not find a seat because'],{options:sequenceOptions});
  assert.equal(labelled[1].kind,'word-order');
  assert.deepEqual(labelled[1].segments.map(segment=>segment.text),['participate in the function','many of the people who had come to','the auditorium was over-crowded','could not find a seat because']);
});

test('completed NDA sentence-improvement items retain every source-reviewed underline',()=>{
  const files=['nda-2014-ii','nda-2015-i','nda-2015-ii','nda-2016-ii','nda-2017-i'];
  let checked=0;
  for(const id of files){
    const paper=JSON.parse(fs.readFileSync(`content/${id}-official-paper.json`));
    for(const question of paper.questions){
      if(!/^no improvement\.?$/i.test(String(question.options?.D??'').trim()))continue;
      assert.ok(question.underlined?.length,question.id);
      const prompt=question.promptLines.join(' ');
      for(const span of question.underlined)assert.ok(prompt.includes(span),`${question.id}: ${span}`);
      checked+=1;
    }
  }
  assert.equal(checked,58);
});

test('every completed error-spotting record reconstructs its printed labelled fragments',()=>{
  let checked=0;
  for(const file of fs.readdirSync('content').filter(file=>file.endsWith('-official-paper.json'))){
    const paper=JSON.parse(fs.readFileSync(`content/${file}`));
    for(const question of paper.questions??[]){
      const directions=question.promptLines.join(' ');
      const noError=/^no\s+error\.?$/i.test(String(question.options?.D??'').trim());
      const fourParts=/underlined parts? label|sentence (?:is )?given in (?:three|four) parts/i.test(directions);
      if(!noError&&!fourParts)continue;
      const block=formatPracticePrompt(question.promptLines,{options:question.options}).find(block=>block.kind==='error-line');
      assert.ok(block,question.id);
      assert.ok(block.segments.length===3||block.segments.length===4,question.id);
      assert.deepEqual(block.segments.map(segment=>segment.text),Object.values(question.options).slice(0,block.segments.length),question.id);
      checked+=1;
    }
  }
  assert.ok(checked>=166);
});

test('every completed ordering-of-words record reconstructs four paper strips',()=>{
  let checked=0;
  for(const file of fs.readdirSync('content').filter(file=>file.endsWith('-official-paper.json'))){
    const paper=JSON.parse(fs.readFileSync(`content/${file}`));
    for(const question of paper.questions??[]){
      const sequences=Object.values(question.options??{}).map(value=>String(value).replace(/[^PQRS]/g,''));
      const prompt=question.promptLines.join(' ');
      if(sequences.length!==4||!sequences.every(value=>value.length===4)||!/jumbled|proper sequence|rearrange/i.test(prompt)||/S1\s*:/i.test(prompt))continue;
      const block=formatPracticePrompt(question.promptLines,{options:question.options}).find(block=>block.kind==='word-order');
      assert.ok(block,question.id);
      assert.deepEqual(block.segments.map(segment=>segment.marker),['P','Q','R','S'],question.id);
      assert.ok(block.segments.every(segment=>segment.text),question.id);
      checked+=1;
    }
  }
  assert.ok(checked>=100);
});

test('whole-sentence ordering keeps S1 S6 and P Q R S as labelled statements, not underlined strips',()=>{
  let checked=0;
  for(const file of fs.readdirSync('content').filter(file=>file.endsWith('-official-paper.json'))){
    const paper=JSON.parse(fs.readFileSync(`content/${file}`));
    for(const question of paper.questions??[]){
      const prompt=question.promptLines.join(' ');
      if(!/S1\s*:/i.test(prompt)||!/S6\s*:/i.test(prompt))continue;
      const blocks=formatPracticePrompt(question.promptLines,{options:question.options});
      const markers=blocks.filter(block=>block.kind==='statement').map(block=>block.marker);
      for(const marker of ['S1','S6','P','Q','R','S'])assert.ok(markers.includes(marker),`${question.id}: ${marker}`);
      assert.ok(!blocks.some(block=>block.kind==='word-order'),question.id);
      checked+=1;
    }
  }
  assert.ok(checked>=18);
});

test('reviewed vocabulary and improvement underlines point to visible source text',()=>{
  let checked=0;
  for(const file of fs.readdirSync('content').filter(file=>file.endsWith('-official-paper.json'))){
    const paper=JSON.parse(fs.readFileSync(`content/${file}`));
    for(const question of paper.questions??[]){
      for(const span of question.underlined??[]){
        assert.ok(question.promptLines.some(line=>line.includes(span))||Object.values(question.options).includes(span),`${question.id}: ${span}`);
        checked+=1;
      }
    }
  }
  assert.ok(checked>=570);
});
