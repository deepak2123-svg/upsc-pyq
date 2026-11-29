import type { ReactNode, Ref } from "react";
import { formatPracticePrompt } from "../../lib/practice-prompt";
import { questionDisplayPrompt, reviewedMatchingFigure } from "../../lib/question-display";
import {MathText} from './math-text';
import { PracticeFigure, PracticeTable } from "./practice-media";

function PromptText({value,underlined=[],interactive}:{value:string;underlined?:string[];interactive:boolean}){
  const words=underlined.filter(Boolean).toSorted((a,b)=>b.length-a.length);
  if(!words.length)return <MathText value={value} interactive={interactive}/>;
  const expression=new RegExp(`(${words.map(word=>word.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')})`,'g');
  return <>{value.split(expression).map((part,index)=>words.includes(part)?<u key={index}><MathText value={part} interactive={interactive}/></u>:<MathText key={index} value={part} interactive={interactive}/>)}</>;
}

function PromptTable({ interactive, label, children }: { interactive: boolean; label: string; children: ReactNode }) {
  return interactive ? <PracticeTable label={label}>{children}</PracticeTable> : <div className="matching-list-scroll">{children}</div>;
}

export function PracticePromptView({ questionId, promptLines, options, className, figure, underlined, interactive = false, containerRef, accessibleName }: {
  questionId: string;
  promptLines: string[];
  options?: Record<string, string>;
  className: string;
  figure?: { src: string; alt: string };
  underlined?: string[];
  interactive?: boolean;
  containerRef?: Ref<HTMLDivElement>;
  accessibleName?: string;
}) {
  const display = questionDisplayPrompt(questionId, promptLines);
  const reviewedFigure = reviewedMatchingFigure(questionId, promptLines);
  const questionFigure = reviewedFigure ?? figure;
  const blocks = formatPracticePrompt(display.lines, { options, hasFigure: Boolean(questionFigure) });
  const figureView = questionFigure && (interactive
    ? <PracticeFigure src={questionFigure.src} alt={questionFigure.alt}/>
    : <figure className="question-figure"><img src={questionFigure.src} alt={questionFigure.alt}/><figcaption>Figure supplied with the original question</figcaption></figure>);

  return <div className={className} ref={containerRef} tabIndex={containerRef ? -1 : undefined} role={accessibleName ? "group" : undefined} aria-label={accessibleName}>
    {blocks.map((block, index) => {
      if (block.kind === "statement") return <p className="paper-statement" key={index}><b>{block.marker}</b><span><PromptText value={block.text} underlined={underlined} interactive={interactive}/></span></p>;
      if (block.kind === "text") return <p key={index}><PromptText value={block.text} underlined={underlined} interactive={interactive}/></p>;
      if (block.kind === "error-line") return <div className="paper-error-line" key={index}>{block.segments.map(segment=><span className="paper-error-segment" key={segment.marker}><span><PromptText value={segment.text} underlined={underlined} interactive={interactive}/></span><b>{segment.marker}</b></span>)}</div>;
      if (block.kind === "word-order") return <div className="paper-word-order" key={index}>{block.segments.map(segment=><span className="paper-word-order-segment" key={segment.marker}><span><PromptText value={segment.text} interactive={interactive}/></span><b>({segment.marker})</b></span>)}</div>;
      if (block.kind === "match-figure") return <div className="matching-figure" key={index}>
        <section aria-label={block.left.heading}>
          <p className="matching-figure-heading"><small>{block.left.heading}</small>{block.left.title && <strong>{block.left.title}</strong>}</p>
          <ul>
            {block.left.items.map(item => <li className="matching-list-item" key={item.label}>
              <b>{item.label}{item.punctuation}</b><span><PromptText value={item.text} underlined={underlined} interactive={interactive}/></span>
            </li>)}
          </ul>
        </section>
        <section aria-label={block.right.heading}>
          <p className="matching-figure-heading"><small>{block.right.heading}</small>{(reviewedFigure?.title || block.right.title) && <strong>{reviewedFigure?.title || block.right.title}</strong>}</p>
          {figureView}
        </section>
      </div>;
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
            <th scope="col"><small>{block.left.heading}</small>{block.left.title && <strong>{block.left.title}</strong>}</th>
            <th scope="col"><small>{block.right.heading}</small>{block.right.title && <strong>{block.right.title}</strong>}</th>
          </tr></thead>
          <tbody>{Array.from({ length: rowCount }, (_, rowIndex) => {
            const left = block.left.items[rowIndex];
            const right = block.right.items[rowIndex];
            return <tr key={rowIndex}>
              <td>{left && <span className="matching-list-item"><b>{left.label}{left.punctuation}</b><span><MathText value={left.text} interactive={interactive}/></span></span>}</td>
              <td>{right && <span className="matching-list-item"><b>{right.label}{right.punctuation}</b><span><MathText value={right.text} interactive={interactive}/></span></span>}</td>
            </tr>;
          })}</tbody>
        </table>
      </PromptTable>;
    })}
    {!blocks.some(block => block.kind === "match-figure") && figureView}
    {display.note && <p className="question-editorial-note">{display.note}</p>}
  </div>;
}
