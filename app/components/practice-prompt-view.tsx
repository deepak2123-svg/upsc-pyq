import type { ReactNode, Ref } from "react";
import {formatPracticeText,type PracticePromptBlock} from "../../lib/practice-prompt";
import type {PracticeQuestionFigure} from '../../lib/practice-types';
import {MathText} from './math-text';
import { PracticeFigure, PracticeTable } from "./practice-media";

function PromptText({ value, underlined = [], boldItalic = [], interactive }: {
  value: string;
  underlined?: string[];
  boldItalic?: string[];
  interactive: boolean;
}) {
  const emphasis = boldItalic.filter(Boolean).map(word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (emphasis.length) {
    const pattern = new RegExp(`((?<![\\p{L}\\p{N}])(?:${emphasis.join('|')})(?![\\p{L}\\p{N}]))`, 'gu');
    return <>{value.split(pattern).map((part, index) => index % 2
      ? <strong key={index}><em>{part}</em></strong>
      : <PromptText key={index} value={part} underlined={underlined} interactive={interactive}/>)}</>;
  }
  const words=underlined.filter(Boolean).sort((a,b)=>b.length-a.length);
  if(!words.length)return <MathText value={value} interactive={interactive}/>;
  const expression=new RegExp(`(${words.map(word=>word.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')})`,'g');
  return <>{value.split(expression).map((part,index)=>words.includes(part)?<u key={index}><MathText value={part} interactive={interactive}/></u>:<MathText key={index} value={part} interactive={interactive}/>)}</>;
}

function PromptTable({ interactive, label, children }: { interactive: boolean; label: string; children: ReactNode }) {
  return interactive ? <PracticeTable label={label}>{children}</PracticeTable> : <div className="matching-list-scroll">{children}</div>;
}

export function PracticePromptView({ blocks, className, figure, underlined, boldItalic, codeColumns, interactive = false, containerRef, accessibleName }: {
  blocks: PracticePromptBlock[];
  className: string;
  figure?: PracticeQuestionFigure;
  underlined?: string[];
  boldItalic?: string[];
  codeColumns?: string[];
  interactive?: boolean;
  containerRef?: Ref<HTMLDivElement>;
  accessibleName?: string;
}) {
  const content = blocks.map((block, index) => {
      if (block.kind === "statement") return <p className={block.marker.length>5?"paper-statement paper-statement-labelled":"paper-statement"} key={index}><b>{block.marker}</b><span><PromptText value={block.text} underlined={underlined} boldItalic={boldItalic} interactive={interactive}/></span></p>;
      if (block.kind === "text") return <p key={index}><PromptText value={block.text} underlined={underlined} boldItalic={boldItalic} interactive={interactive}/></p>;
      if (block.kind === "error-line") return <div className="paper-error-line" key={index}>
        {block.prefix && <span><PromptText value={block.prefix} interactive={interactive}/></span>}
        {block.segments.map(segment=><span className="paper-error-segment" key={segment.marker}><span><PromptText value={segment.text} underlined={underlined} interactive={interactive}/></span><b>{segment.marker}</b></span>)}
      </div>;
      if (block.kind === "word-order") return <div className="paper-word-order" key={index}>{block.segments.map(segment=><span className="paper-word-order-segment" key={segment.marker}><span><PromptText value={segment.text} interactive={interactive}/></span><b>({segment.marker})</b></span>)}</div>;
      if (block.kind === "data-table") return <PromptTable interactive={interactive} label="Question table" key={index}>
        <table className={block.headings[0]?"matching-list-table question-data-table":"matching-list-table question-data-table has-row-labels"}>
          <caption>Question table</caption>
          {block.headings.length > 0 && <thead><tr>{block.headings.map((heading, column) => <th scope="col" key={column}><PromptText value={heading} underlined={underlined} interactive={interactive}/></th>)}</tr></thead>}
          <tbody>{block.rows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, column) =>
            <td key={column}><PromptText value={cell} underlined={underlined} interactive={interactive}/></td>
          )}</tr>)}</tbody>
        </table>
      </PromptTable>;
      if (block.kind === "pair-table") return <PromptTable interactive={interactive} label="Pairs to assess" key={index}>
        <table className="matching-list-table paired-row-table">
          <caption>Pairs to assess</caption>
          <thead><tr><th scope="col">{block.leftTitle}</th><th scope="col">{block.rightTitle}</th></tr></thead>
          <tbody>{block.rows.map(row => <tr key={row.marker}>
            <td><b>{row.marker}</b><span><MathText value={row.left} interactive={interactive}/></span></td><td><MathText value={row.right} interactive={interactive}/></td>
          </tr>)}</tbody>
        </table>
      </PromptTable>;
      const rowCount = Math.max(block.left.items.length, block.right.items.length);
      return <PromptTable interactive={interactive} label="Items to match between List I and List II" key={index}>
        <table className="matching-list-table">
          <caption>Items to match between List I and List II</caption>
          <thead><tr>
            <th scope="col"><small>List I</small><strong>{block.left.title}</strong></th>
            <th scope="col"><small>List II</small><strong>{block.right.title}</strong></th>
          </tr></thead>
          <tbody>{Array.from({ length: rowCount }, (_, rowIndex) => {
            const left = block.left.items[rowIndex];
            const right = block.right.items[rowIndex];
            return <tr key={rowIndex}>
              <td>{left ? <><b>{left.label}.</b><span><MathText value={left.text} interactive={interactive}/></span></> : null}</td>
              <td>{right ? <><b>{right.label}.</b><span><MathText value={right.text} interactive={interactive}/></span></> : null}</td>
            </tr>;
          })}</tbody>
        </table>
      </PromptTable>;
  });
  if (figure) {
    const anchor = figure.after && formatPracticeText(figure.after).trim();
    const anchorIndex = blocks.findIndex(block => block.kind === 'text' && block.text === anchor);
    const figureContent = interactive
      ? <PracticeFigure key="source-figure" src={figure.src} alt={figure.alt}/>
      : <figure className="question-figure" key="source-figure"><img src={figure.src} alt={figure.alt}/></figure>;
    content.splice(anchorIndex < 0 ? content.length : anchorIndex + 1, 0, figureContent);
  }
  return <div className={className} ref={containerRef} tabIndex={-1} role={accessibleName ? "group" : undefined} aria-label={accessibleName}>
    {content}
    {codeColumns?.length ? <p className="paper-code-columns">
      <span className="visually-hidden">Code columns </span>{codeColumns.join('\u2003')}
    </p> : null}
  </div>;
}
