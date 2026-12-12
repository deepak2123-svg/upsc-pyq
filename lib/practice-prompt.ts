export type PracticePromptBlock =
  | { kind: "text"; text: string }
  | { kind: "statement"; marker: string; text: string }
  | { kind: "error-line"; prefix?: string; segments: { marker: string; text: string }[] }
  | { kind: "word-order"; segments: { marker: string; text: string }[] }
  | { kind: "data-table"; headings: string[]; rows: string[][] }
  | { kind: "pair-table"; leftTitle: string; rightTitle: string; rows: { marker: string; left: string; right: string }[] }
  | {
    kind: "match-table";
    left: { title: string; items: { label: string; text: string }[] };
    right: { title: string; items: { label: string; text: string }[] };
  };

const numberedMarker = /(?<!\S)(\d{1,2})([.)])\s+/g;
const romanMarker = /(?<!\S)(?<!\bbox\s)(I|II|III|IV|V|VI|VII|VIII|IX|X)([.)])\s+/gi;
const instructionMarker = /\s+(?=(?:Select|Choose) the (?:correct )?answer\b|Which (?:one )?of the (?:following|statements|above)\b|How many of the (?:above|following)\b)/i;
const leadingArabicMarker = /^\s*(\d{1,2})([.)])\s+(.+)$/;
const leadingRomanMarker = /^\s*(I|II|III|IV|V|VI|VII|VIII|IX|X)([.)])\s+(.+)$/i;
const listOneMarker = /\bList\s*[-–—]?\s*(?:I|1)\s*\(([^)]*)\)/i;
const listTwoMarker = /\bList\s*[-–—]?\s*(?:II|2)\s*\(([^)]*)\)/i;
const letteredItemMarker = /(?<!\S)([A-Z])[.)]\s+/g;
const errorMarker = /^\(([a-z])\)$/i;
const inlineErrorMarker = /\(([a-d])\)/gi;
const inlineWordOrderMarker = /\(([PQRS])\)/g;
const leadingWordOrderMarker = /^([PQRS])\s*[.:]\s*(.+)$/;
const labelledStatementMarker = /\bStatement\s*[-–—]?\s*([IVX]{1,4})\s*:\s*/gi;
const errorDirections = /(?:underlined parts? label|spot the error|sentence (?:is )?given in (?:three|four) parts|find out which part .* error)/i;
const wordOrderDirections = /(?:parts? .*jumbled|jumbled parts?|proper sequence|rearrange .* parts?)/i;
const sentenceBoundary = /[.!?:;]["'”’)\]]*$/u;
const continuationLead = /^\p{Ll}/u;
const unfinishedPhrase = /\b(?:a|an|the|of|for|from|to|with|and|or|is|are|was|were|be|has|have|by|in|on|at|than)$/i;
const structuralLine = /^(?:[•*–—-]\s|(?:[A-Z]|\d{1,2}|[IVX]{1,4})[.):]\s|\([a-z0-9]+\)(?:\s|$)|(?:List\s*[-–—]?\s*(?:I{1,2}|[12])\b|Code\s*:|Statements?\s*[-–—]?\s*[IVX]+\s*:)|(?:Select|Choose) the (?:correct )?answer\b)/i;
const standaloneMath = /^(?:(?:[IVX]+|\d{1,2})[.)]\s+)?\\\(.*\\\)$/i;

function reflowPromptLines(lines: string[]): string[] {
  const result: string[] = [];
  let paragraphOpen = false;
  for (const line of lines) {
    if (!line) {
      paragraphOpen = false;
      continue;
    }
    const previous = result[result.length - 1];
    if (paragraphOpen && previous && !sentenceBoundary.test(previous)
      && !structuralLine.test(line) && !/[|\n\r]/.test(previous + line)
      && !previous.includes("\\[") && !line.includes("\\[") && !standaloneMath.test(previous)
      && (continuationLead.test(line) || (unfinishedPhrase.test(previous) && /^\p{L}/u.test(line)))) {
      result[result.length - 1] = previous + " " + line;
    } else {
      result.push(line);
    }
    paragraphOpen = true;
  }
  return result;
}

function romanValue(value: string) {
  const numerals: Record<string, number> = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10 };
  return numerals[value.toUpperCase()];
}

/**
 * Spot-the-error papers print one continuous sentence with (a), (b), (c)
 * directly below the corresponding underlined fragments. Some transcripts
 * preserve that geometry as alternating text and marker lines. Restore only
 * that explicit sequence; the locked source wording remains untouched.
 */
function errorLineBlock(lines: string[]): PracticePromptBlock | null {
  if (lines.length < 4 || lines.length % 2 !== 0) return null;
  const segments: { marker: string; text: string }[] = [];
  for (let index = 0; index < lines.length; index += 2) {
    const match = lines[index + 1]?.match(errorMarker);
    const expected = String.fromCharCode(97 + index / 2);
    if (!lines[index] || !match || match[1].toLowerCase() !== expected) return null;
    segments.push({ marker: `(${match[1].toLowerCase()})`, text: lines[index] });
  }
  return segments.length >= 2 ? { kind: "error-line", segments } : null;
}

/**
 * Older source transcripts place each spot-the-error marker after the printed
 * fragment on one flattened line: "first fragment (a) second fragment (b)…".
 * Reconstruct the paper geometry for every such record at display time.  The
 * source text remains locked and unchanged, and a terminal "No error (d)" is
 * left to the answer options just as it is in the printed paper.
 */
function inlineErrorLineBlock(lines: string[]): PracticePromptBlock | null {
  if (lines.length !== 1) return null;
  const line = lines[0];
  const matches = [...line.matchAll(inlineErrorMarker)];
  if (matches.length < 3 || matches.length > 4) return null;
  if (!matches.every((match, index) => match[1].toLowerCase() === String.fromCharCode(97 + index))) return null;
  // A marker at the beginning describes a following option; these paper
  // markers instead sit below (and therefore after) their sentence fragment.
  if (!line.slice(0, matches[0].index).trim()) return null;

  let start = 0;
  const segments = matches.map(match => {
    const text = line.slice(start, match.index).trim();
    start = match.index! + match[0].length;
    return { marker: `(${match[1].toLowerCase()})`, text };
  });
  if (line.slice(start).trim() || segments.some(segment => !segment.text)) return null;
  const last = segments[segments.length - 1];
  if (last?.marker === "(d)" && /^no\s+error\.?$/i.test(last.text)) segments.pop();
  return segments.length >= 3 ? { kind: "error-line", segments } : null;
}

/** Restore the underlined P/Q/R/S strips used by ordering-of-words items. */
function hasWordOrderOptions(options?:Record<string,string>) {
  const optionValues=Object.values(options??{});
  return optionValues.length===4&&optionValues.every(value=>/^[PQRS](?:\s*[-–—]?\s*[PQRS]){3}$/i.test(value.trim()));
}

function wordOrderBlocks(lines: string[],options?:Record<string,string>): PracticePromptBlock[] | null {
  if(!hasWordOrderOptions(options))return null;
  if(!wordOrderDirections.test(lines.join(' '))||lines.some(line=>/^S[16]\s*:/i.test(line)))return null;
  const labelled=lines.map(line=>line.match(leadingWordOrderMarker));
  const first=labelled.findIndex(match=>match?.[1]==='P');
  if(first>=0&&['P','Q','R','S'].every((label,index)=>labelled[first+index]?.[1]===label)) {
    const segments=labelled.slice(first,first+4).map(match=>({marker:match![1],text:match![2].trim()}));
    return [...lines.slice(0,first).map(text=>({kind:'text' as const,text})),{kind:'word-order' as const,segments},...lines.slice(first+4).map(text=>({kind:'text' as const,text}))];
  }
  const candidateIndex=lines.findIndex(line=>[...line.matchAll(/(?:\(([PQRS])\)|\s([PQRS])[.:]\s+|\b([PQRS])\s*:\s*)/g)].length>=4);
  if(candidateIndex<0)return null;
  const line=lines[candidateIndex],prefix=lines.filter((_,index)=>index!==candidateIndex).map(text=>({kind:'text' as const,text}));
  const quoted=[...line.matchAll(/\b([PQRS])\s*:\s*"([^"]+)"/g)];
  if(quoted.length===4&&quoted.every((match,index)=>match[1]==='PQRS'[index])){
    const introduction=line.slice(0,line.search(/\bwith parts?\b/i)).replace(/[,\s]+$/,'').trim();
    return [...prefix,...(introduction?[{kind:'text' as const,text:introduction}]:[]),{kind:'word-order',segments:quoted.map(match=>({marker:match[1],text:match[2].trim()}))}];
  }
  const prefixed=[...line.matchAll(/\b([PQRS])\s*:\s*/g)];
  if(prefixed.length===4&&prefixed.every((match,index)=>match[1]==='PQRS'[index])){
    const introduction=line.slice(0,prefixed[0].index).trim();
    const segments=prefixed.map((match,index)=>({marker:match[1],text:line.slice(match.index!+match[0].length,prefixed[index+1]?.index??line.length).trim()}));
    const instructionAt=segments[3].text.search(/\s+(?:Arrange|The (?:correct|proper) sequence)/i);
    const instruction=instructionAt>=0?segments[3].text.slice(instructionAt).trim():'';
    if(instructionAt>=0)segments[3].text=segments[3].text.slice(0,instructionAt).trim();
    return [...prefix,...(introduction?[{kind:'text' as const,text:introduction}]:[]),{kind:'word-order',segments},...(instruction?[{kind:'text' as const,text:instruction}]:[])];
  }
  const dotted=[...line.matchAll(/\s([PQRS])[.:]\s+/g)];
  if(dotted.length===4&&dotted.every((match,index)=>match[1]==='PQRS'[index])){
    let start=0;
    const segments=dotted.map(match=>{const text=line.slice(start,match.index).trim();start=match.index!+match[0].length;return{marker:match[1],text};});
    let trailing=line.slice(start).trim();
    const lastInstruction=segments[3].text.search(/\s+(?:The )?(?:correct|proper) sequence should be/i);
    let instruction='';
    const trailingInstruction=trailing.search(/\s+(?:The )?(?:correct|proper) sequence should be/i);
    if(trailingInstruction>=0){instruction=trailing.slice(trailingInstruction).trim();trailing=trailing.slice(0,trailingInstruction).trim();}
    if(lastInstruction>=0){instruction=segments[3].text.slice(lastInstruction).trim();segments[3].text=segments[3].text.slice(0,lastInstruction).trim();}
    return [...prefix,{kind:'word-order',segments},...(trailing?[{kind:'text' as const,text:trailing}]:[]),...(instruction?[{kind:'text' as const,text:instruction}]:[])];
  }
  const matches=[...line.matchAll(inlineWordOrderMarker)];
  if(matches.length!==4||!matches.every((match,index)=>match[1]==='PQRS'[index]))return null;
  let start=0;
  const segments=matches.map(match=>{const text=line.slice(start,match.index).trim();start=match.index!+match[0].length;return{marker:match[1],text};});
  if(segments.some(segment=>!segment.text))return null;
  const trailing=line.slice(start).trim();
  return [...prefix,{kind:'word-order',segments},...(trailing?[{kind:'text' as const,text:trailing.replace(/^[.:;\s]+/,'')}]:[])];
}

function optionErrorLineBlocks(lines:string[],options?:Record<string,string>):PracticePromptBlock[]|null{
  if(!options)return null;
  const entries=Object.entries(options).filter(([key])=>/^[A-D]$/.test(key));
  if(entries.length!==4)return null;
  const noError=entries.findIndex(([,value])=>/^no\s+error\.?$/i.test(value.trim()));
  if(noError<0&&!errorDirections.test(lines.join(' ')))return null;
  const fragmentEntries=noError>=0?entries.slice(0,noError):entries;
  if(fragmentEntries.length<3||fragmentEntries.length>4)return null;
  const segments=fragmentEntries.map(([key,text])=>({marker:`(${key.toLowerCase()})`,text:text.trim()}));
  if(segments.some(segment=>!segment.text))return null;
  const directions=lines.filter(line=>errorDirections.test(line));
  const firstMarkerIndex = lines.findIndex(line => /^\(a\)$/i.test(line));
  const firstFragment = formatPracticeText(segments[0].text);
  const printedFirst = lines[firstMarkerIndex - 1] ?? '';
  const prefix = printedFirst.endsWith(` ${firstFragment}`)
    ? printedFirst.slice(0, -firstFragment.length).trimEnd() : undefined;
  return [...directions.map(text=>({kind:'text' as const,text})),{kind:'error-line',segments,...(prefix ? { prefix } : {})}];
}

function sentenceOrderBlocks(lines:string[]):PracticePromptBlock[]|null{
  if(!lines.join(' ').match(/\bS1\s*:/i)||!lines.join(' ').match(/\bS6\s*:/i))return null;
  const marker=/\b(S1|S6|P|Q|R|S)\s*:\s*/g;
  const blocks:PracticePromptBlock[]=[];
  for(const line of lines){
    const matches=[...line.matchAll(marker)];
    if(!matches.length){blocks.push({kind:'text',text:line});continue;}
    const intro=line.slice(0,matches[0].index).trim();
    if(intro)blocks.push({kind:'text',text:intro});
    matches.forEach((match,index)=>{
      const text=line.slice(match.index!+match[0].length,matches[index+1]?.index??line.length).trim();
      if(text)blocks.push({kind:'statement',marker:match[1].toUpperCase()+':',text});
    });
  }
  return blocks.some(block=>block.kind==='statement'&&block.marker==='P:')?blocks:null;
}

/** Keep consecutive Statement I, II and later assertions on separate lines. */
function labelledStatementBlocks(lines:string[]):PracticePromptBlock[]|null {
  const value=lines.join(' ').replace(/\s+/g,' ').trim();
  const matches=[...value.matchAll(labelledStatementMarker)];
  if(matches.length<2||matches.some((match,index)=>romanValue(match[1])!==index+1))return null;
  const introduction=value.slice(0,matches[0].index).trim();
  const statements=matches.map((match,index)=>value.slice(match.index+match[0].length,matches[index+1]?.index).trim());
  const last=statements.length-1;
  const instructionAt=statements[last].search(instructionMarker);
  const instruction=instructionAt>=0?statements[last].slice(instructionAt).trim():'';
  if(instructionAt>=0)statements[last]=statements[last].slice(0,instructionAt).trim();
  if(statements.some(text=>!text))return null;
  return [
    ...(introduction?[{kind:'text' as const,text:introduction}]:[]),
    ...statements.map((text,index)=>({kind:'statement' as const,marker:'Statement '+matches[index][1].toUpperCase()+':',text})),
    ...(instruction?[{kind:'text' as const,text:instruction}]:[]),
  ];
}

/** Convert the limited TeX notation found in legacy imports for display. */
export function formatPracticeText(value: string) {
  // Older imports escaped TeX delimiters twice and were intentionally stored
  // as display-ready Unicode. Preserve that established conversion while
  // leaving correctly delimited TeX intact for the shared KaTeX renderer.
  if (/\\\\(?:\(|\[)/.test(value)) return value
    .replace(/\\{1,2}\(/g, "")
    .replace(/\\{1,2}\)/g, "")
    .replace(/\^\{\\prime\\prime\}/g, "″")
    .replace(/\^\{\\prime\}/g, "′")
    .replace(/\^\{\\circ\}/g, "°")
    .replace(/\\{1,2}vec\s*\{?([A-Za-z])\}?/g, "$1⃗")
    .replace(/\\{1,2}hat\s*\{?([A-Za-z])\}?/g, "$1̂")
    .replace(/\s+([,.;:?!])/g, "$1");
  return value
    .replace(/\s+([,.;:?!])/g, "$1");
}

function orderedMatches(line: string, marker: RegExp, valueOf: (value: string) => number) {
  const candidates = [...line.matchAll(marker)];
  const first = candidates.findIndex((match) => valueOf(match[1]) === 1);
  if (first < 0) return [];
  const matches = [candidates[first]];
  let expected = 2;
  for (let index = first + 1; index < candidates.length; index += 1) {
    if (valueOf(candidates[index][1]) === expected) {
      matches.push(candidates[index]);
      expected += 1;
    }
  }
  return matches.length >= 2 ? matches : [];
}

function splitSequence(line: string, marker: RegExp, valueOf: (value: string) => number) {
  const matches = orderedMatches(line, marker, valueOf);
  if (matches.length < 2) return null;
  const blocks: PracticePromptBlock[] = [];
  const firstIndex = matches[0].index! + (matches[0][0].startsWith(" ") ? 1 : 0);
  const introduction = line.slice(0, firstIndex).trim();
  if (introduction) blocks.push({ kind: "text", text: introduction });

  matches.forEach((match, index) => {
    const markerStart = match.index! + (match[0].startsWith(" ") ? 1 : 0);
    const contentStart = markerStart + match[0].trimStart().length;
    const contentEnd = matches[index + 1]?.index ?? line.length;
    let statement = line.slice(contentStart, contentEnd).trim();
    if (index === matches.length - 1) {
      const instructionAt = statement.search(instructionMarker);
      if (instructionAt >= 0) {
        const instruction = statement.slice(instructionAt).trim();
        statement = statement.slice(0, instructionAt).trim();
        blocks.push({ kind: "statement", marker: `${match[1]}${match[2]}`, text: statement });
        blocks.push({ kind: "text", text: instruction });
        return;
      }
    }
    blocks.push({ kind: "statement", marker: `${match[1]}${match[2]}`, text: statement });
  });
  return blocks;
}

function listItems(value: string, marker: RegExp, expectedLabels: string[]) {
  const matches = [...value.matchAll(marker)];
  if (matches.length < 2 || !matches.every((match, index) => match[1].toUpperCase() === expectedLabels[index])) return null;
  return matches.map((match, index) => {
    const markerStart = match.index! + (match[0].startsWith(" ") ? 1 : 0);
    const contentStart = markerStart + match[0].trimStart().length;
    const contentEnd = matches[index + 1]?.index ?? value.length;
    return { label: match[1].toUpperCase(), text: value.slice(contentStart, contentEnd).trim() };
  });
}

/** Recognise imported match-the-list stems without changing their stored wording. */
function matchingListBlocks(lines: string[]): PracticePromptBlock[] | null {
  const value = lines.join(" ").replace(/\s+/g, " ").trim();
  const first = listOneMarker.exec(value);
  if (!first) return null;
  const afterFirst = first.index + first[0].length;
  const second = listTwoMarker.exec(value.slice(afterFirst));
  if (!second) return null;
  const secondStart = afterFirst + second.index;
  const afterSecond = secondStart + second[0].length;
  const codeStart = value.slice(afterSecond).search(/\s+(?:Code\s*:|Select the (?:correct )?answer\b)/i);
  const leftText = value.slice(afterFirst, secondStart);
  const rightText = value.slice(afterSecond, codeStart >= 0 ? afterSecond + codeStart : value.length);
  const romanLeft = /^\s*I[.)]\s/.test(leftText);
  const leftItems = romanLeft ? listItems(leftText, romanMarker, ["I","II","III","IV","V"]) : listItems(leftText, letteredItemMarker, ["A", "B", "C", "D", "E"]);
  const rightItems = romanLeft ? listItems(rightText, letteredItemMarker, ["A","B","C","D","E"]) : listItems(rightText, numberedMarker, ["1", "2", "3", "4", "5"]) ?? listItems(rightText,romanMarker,["I","II","III","IV","V"]);
  if (!leftItems || !rightItems) return null;
  const introduction = value.slice(0, first.index).trim();
  const trailing = codeStart >= 0 ? value.slice(afterSecond + codeStart).trim() : "";
  return [
    ...(introduction ? [{ kind: "text" as const, text: introduction }] : []),
    {
      kind: "match-table" as const,
      left: { title: first[1]?.trim() || "List I", items: leftItems },
      right: { title: second[1]?.trim() || "List II", items: rightItems },
    },
    ...(trailing ? [{ kind: "text" as const, text: trailing }] : []),
  ];
}

/** Only explicit two-column headings and complete sequential paired rows qualify. */
function pairedRowBlocks(lines: string[]): PracticePromptBlock[] | null {
  if (!lines.some(line => /\bpairs\b|\bcorrectly matched\b/i.test(line))) return null;
  // NDA I 2026 Series A Q90: the original two-column headings were visually
  // checked on page 23. Restore layout only; keep stored source text unchanged.
  if (lines[0] === 'Consider the following pairs of reactions and properties:' && lines.length === 6) {
    const rows = lines.slice(1, 5).map((line, index) => {
      const marker = line.match(leadingRomanMarker);
      const cells = marker?.[3].match(/^(.+?):\s+(.+)$/);
      return marker && romanValue(marker[1]) === index + 1 && cells
        ? { marker: `${marker[1]}${marker[2]}`, left: cells[1], right: cells[2] } : null;
    });
    if (rows.every(row => row !== null)) return [
      { kind: 'text', text: lines[0] },
      { kind: 'pair-table', leftTitle: 'Reactions', rightTitle: 'Properties', rows: rows as {marker:string;left:string;right:string}[] },
      { kind: 'text', text: lines[5] },
    ];
  }
  for (let header = 0; header < lines.length - 2; header += 1) {
    // This legacy heading lost its column gap, not its words. The column split
    // was visually confirmed on CSE 2015 Series A page 6; do not guess others.
    const reviewedTitles = lines[header] === 'Place of Pilgrimage Location'
      ? ['Place of Pilgrimage', 'Location'] : null;
    const pipeTitles = lines[header].match(/^([^|]+)\|\s*([^|]+)$/);
    const titles = pipeTitles ?? lines[header].match(/^([^:]+):\s*([^:]+)$/)
      ?? (reviewedTitles ? [lines[header], ...reviewedTitles] : null);
    if (!titles || leadingArabicMarker.test(lines[header])) continue;
    const rows: { marker: string; left: string; right: string }[] = [];
    let end = header + 1;
    for (; end < lines.length; end += 1) {
      const numbered = lines[end].match(pipeTitles ? leadingRomanMarker : leadingArabicMarker);
      if (!numbered) break;
      const pair = numbered[3].match(pipeTitles ? /^(.+?)\|\s*(.+)$/ : /^(.+?):\s*(.+)$/);
      // Never turn just the well-formed prefix of a damaged table into a table.
      if ((pipeTitles ? romanValue(numbered[1]) : Number(numbered[1])) !== rows.length + 1 || !pair) return null;
      rows.push({ marker: `${numbered[1]}${numbered[2]}`, left: pair[1].trim(), right: pair[2].trim() });
    }
    if (rows.length < 2) continue;
    return [
      ...lines.slice(0, header).map(text => ({ kind: "text" as const, text })),
      { kind: "pair-table", leftTitle: titles[1].trim(), rightTitle: titles[2].trim(), rows },
      ...lines.slice(end).map(text => ({ kind: "text" as const, text })),
    ];
  }
  return null;
}

/** Recover the contiguous grid in a reviewed pipe-delimited transcription. */
function dataTableBlocks(lines: string[]): PracticePromptBlock[] | null {
  const separator = /\s+\|\s+/;
  const cells = (line: string) => (line.startsWith('|') && line.endsWith('|')
    ? line.slice(1, -1).split('|') : line.split(separator)).map(cell => cell.trim());
  const explicitRow = (line: string) => line.startsWith('|') && line.endsWith('|');
  const start = lines.findIndex(line => cells(line).length >= (explicitRow(line) ? 2 : 3));
  if (start < 0) return null;
  let end = start + 1;
  while (end < lines.length && cells(lines[end]).length > 1) end++;
  if (end === start + 1) return null;
  const tableLines = lines.slice(start, end);
  const [headings, ...tableRows] = tableLines.map(cells);
  const hasHeadings = headings.some(Boolean);
  if (hasHeadings && headings.slice(1).some(cell => !cell)) return null;
  const explicitGrid = tableLines.every(explicitRow);
  const hasSeparator = explicitGrid && tableRows[0]?.length === headings.length
    && tableRows[0].every(cell => /^:?-{3,}:?$/.test(cell));
  const rows = hasSeparator ? tableRows.slice(1) : tableRows;
  if (rows.length === 0) return null;
  if (!hasHeadings && (rows.length < 2 || (!explicitGrid && !rows.every(([marker], index) => marker === `${index + 1}.`)))) return null;
  if (rows.some(row => row.length !== headings.length || (!hasSeparator && row.some(cell => !cell)))) return null;
  return [
    ...lines.slice(0, start).map(text => ({ kind: 'text' as const, text })),
    { kind: 'data-table', headings: hasHeadings ? headings : [], rows },
    ...lines.slice(end).map(text => ({ kind: 'text' as const, text })),
  ];
}

/**
 * Reflows printed-column continuations and restores paper-style statement lines.
 * An unlabelled number becomes a marker only in a sequence starting at 1.
 */
export function formatPracticePrompt(lines: string[],meta?:{options?:Record<string,string>;sharedContext?:{promptLines:string[]}}): PracticePromptBlock[] {
  const context = meta?.sharedContext?.promptLines;
  if (context?.length && context.length < lines.length && context.every((line, index) => line === lines[index])) {
    return [
      ...(dataTableBlocks(context.map(formatPracticeText)) ?? context.map(line => ({kind:'text' as const, text:formatPracticeText(line)}))),
      ...formatPracticePrompt(lines.slice(context.length), {options:meta?.options}),
    ];
  }
  const sourceLines = lines.map((line) => formatPracticeText(line).trim());
  const cleanLines = sourceLines.filter(Boolean);
  const dataTable = dataTableBlocks(cleanLines);
  if (dataTable) return dataTable;
  const optionErrorLine=optionErrorLineBlocks(cleanLines,meta?.options);
  if(optionErrorLine)return optionErrorLine;
  const errorLine = errorLineBlock(cleanLines);
  if (errorLine) return [errorLine];
  const inlineErrorLine = inlineErrorLineBlock(cleanLines);
  if (inlineErrorLine) return [inlineErrorLine];
  const labelledStatements=labelledStatementBlocks(cleanLines);
  if(labelledStatements)return labelledStatements;
  const sentenceOrder=sentenceOrderBlocks(cleanLines);
  if(sentenceOrder)return sentenceOrder;
  const wordOrder = wordOrderBlocks(cleanLines,meta?.options);
  if (wordOrder) return wordOrder;
  const matchingLists = matchingListBlocks(cleanLines);
  if (matchingLists) return matchingLists;
  const pairedRows = pairedRowBlocks(cleanLines);
  if (pairedRows) return pairedRows;
  // Rejoin printed-column wraps after the structured formats have been resolved.
  // This changes the display blocks only and keeps statement markers intact.
  const reflowedLines = hasWordOrderOptions(meta?.options) ? cleanLines : reflowPromptLines(sourceLines);
  const leading = reflowedLines.map((line) => {
    const arabic = line.match(leadingArabicMarker);
    if (arabic) return { order: Number(arabic[1]), marker: `${arabic[1]}${arabic[2]}`, text: arabic[3] };
    const roman = line.match(leadingRomanMarker);
    return roman ? { order: romanValue(roman[1]), marker: `${roman[1]}${roman[2]}`, text: roman[3] } : null;
  });
  const sequenceIndexes = new Set<number>();
  for (let start = 0; start < leading.length; start += 1) {
    if (leading[start]?.order !== 1) continue;
    let end = start;
    while (leading[end + 1]?.order === leading[end]!.order + 1) end += 1;
    if (end > start) for (let index = start; index <= end; index += 1) sequenceIndexes.add(index);
  }

  return reflowedLines.flatMap((line, lineIndex) => {
    if (sequenceIndexes.has(lineIndex)) {
      const { marker, text } = leading[lineIndex]!;
      return [{ kind: "statement" as const, marker, text }];
    }
    return splitSequence(line, numberedMarker, Number)
      || splitSequence(line, romanMarker, romanValue)
      || [{ kind: "text" as const, text: line }];
  });
}
