import { expect, test } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';

type Release={
  paperId:string;
  source:{year:number;session:string;originalPdfUrl:string};
  evidence:{scored:number;droppedQuestions:number[]};
  questions:{
    id:string;questionNumber:number;acceptedAnswers:string[];figureKey?:string;
    promptLines:string[];sharedContext?:{promptLines:string[]};source:{originalPage:number};
  }[];
};
const selected=process.env.NDA_MATH_PAPER;
const files=readdirSync('content/staging').filter(file=>/^nda-(?:201[6-9]|202[0-2])-i{1,2}-mathematics-reviewed\.json$/.test(file));
const releases: Release[]=files.filter(file=>!selected||file===selected+'-reviewed.json').map(file=>
  JSON.parse(readFileSync('content/'+file.replace(/-reviewed\.json$/,'-official-paper.json'),'utf8')),
);
for(const {paperId,source,evidence,questions} of releases) {
  test(paperId+' preserves published practice, print and Trends',async({page},testInfo)=>{
    await page.context().addInitScript(()=>{window.print=()=>{}});
    await page.goto('/papers/'+paperId);
    await expect(page.getByText(evidence.scored+' scored / 120 printed')).toBeVisible();
    if(evidence.droppedQuestions.length) await expect(page.getByText('UPSC dropped Q'+evidence.droppedQuestions.join(', Q')+'.')).toBeVisible();
    const exportPaper=page.getByRole('button',{name:'Offline - PDF paper'});
    await expect(exportPaper).toBeEnabled();
    const [print]=await Promise.all([page.waitForEvent('popup'),exportPaper.click()]);
    await expect(print.getByRole('button',{name:'Print / Save as PDF'})).toBeEnabled({timeout:40_000});
    const printed=print.locator('.print-question');
    await expect(printed).toHaveCount(120);
    const tableQuestion=questions.find(q=>q.promptLines.some(line=>line.startsWith('|')));
    if(tableQuestion) await expect(printed.nth(tableQuestion.questionNumber-1).locator('.question-data-table')).toBeVisible();
    for(const number of evidence.droppedQuestions) await expect(printed.nth(number-1)).toContainText('Dropped by UPSC');
    const figureQuestions=questions.filter(q=>q.figureKey);
    for(const q of figureQuestions) await expect(printed.nth(q.questionNumber-1).getByRole('img')).toBeVisible();
    const printedKey=await print.locator('.print-answer-key tbody tr').evaluateAll(rows=>rows.flatMap(row=>{
      const cells=Array.from(row.querySelectorAll('td'),cell=>cell.textContent.trim());
      return [0,3].filter(index=>Number(cells[index])).map(index=>[Number(cells[index]),cells[index+1]] as const);
    }));
    expect(new Map(printedKey)).toEqual(new Map(questions.map(q=>[q.questionNumber,q.acceptedAnswers.join(' / ')||'Dropped'])));
    await print.evaluate(()=>document.fonts.ready);
    await print.pdf({path:testInfo.outputPath(paperId+'.pdf'),format:'A4',printBackground:true});
    await print.close();

    await page.getByRole('button',{name:'Start 120-question test'}).click();
    const palette=page.getByRole('complementary',{name:'Question palette'});
    const navigate=(number:number)=>palette.getByRole('button',{name:new RegExp('^Question '+number+',')}).click();
    const scored=questions.find(q=>q.acceptedAnswers.length)!;
    await navigate(scored.questionNumber);
    const selectedOption=scored.acceptedAnswers[0];
    const answer=page.getByRole('group',{name:'Answer options'}).getByRole('button').nth('ABCD'.indexOf(selectedOption));
    await expect(answer.locator(':scope > span').first()).toHaveText(selectedOption);
    await answer.click();
    await page.reload();
    await expect(answer).toHaveAttribute('aria-pressed','true');
    for(const number of evidence.droppedQuestions) {
      await navigate(number);
      await expect(page.getByText('Dropped by UPSC',{exact:false}).first()).toBeVisible();
    }
    const shared=questions.find(q=>q.sharedContext);
    if(shared){
      const peer=questions.find(q=>q.id!==shared.id&&q.sharedContext?.promptLines.join('\n')===shared.sharedContext?.promptLines.join('\n'))??shared;
      await navigate(peer.questionNumber);
      await page.setViewportSize({width:390,height:844});
      await expect(page.locator('.practice-question')).toContainText(/following|next|questions/i);
    }
    if(tableQuestion){
      await page.setViewportSize({width:1600,height:1000});
      await navigate(tableQuestion.questionNumber);
      await page.setViewportSize({width:390,height:844});
      await expect(page.locator('.practice-question .question-data-table')).toBeVisible();
    }
    await page.setViewportSize({width:1600,height:1000});
    await page.getByRole('button',{name:'Finish',exact:true}).click();
    await page.getByRole('button',{name:'Finish and view results'}).click();
    const maximumMarks=evidence.scored*2.5;
    const displayedMaximum=Number.isInteger(maximumMarks)?String(maximumMarks):maximumMarks.toFixed(2);
    await expect(page.locator('.result-final-score strong')).toHaveText('2.50 / '+displayedMaximum);
    await page.goto('/trends?exam=NDA&view=nda-maths');
    await page.getByRole('button',{name:'All years',exact:true}).click();
    const headerName=source.session+' · '+evidence.scored+' / 120';
    const coverage=page.getByRole('columnheader',{name:headerName,exact:true}).filter({
      has:page.locator('a[href="/papers/'+paperId+'"]'),
    });
    await expect(coverage).toBeVisible();
    const column=await coverage.evaluate(th=>(th as HTMLTableCellElement).cellIndex);
    const counts=await page.locator('.trends-table .trend-component-row').evaluateAll((rows,index)=>rows.map(row=>Number(row.querySelectorAll('td')[index].textContent)||0),column);
    expect(counts.reduce((sum,count)=>sum+count,0)).toBe(evidence.scored);
    await page.goto('/pyqs/NDA/'+source.year+'/'+scored.id);
    await expect(page.getByRole('link',{name:/Original question booklet/})).toHaveAttribute('href',source.originalPdfUrl+'#page='+scored.source.originalPage);
  });
}
