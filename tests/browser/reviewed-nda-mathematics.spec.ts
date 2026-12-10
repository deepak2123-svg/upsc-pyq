import { expect, test } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { migrateNdaMathematicsQuestion } from '../../lib/nda-mathematics-taxonomy';

type Release={
  paperId:string;
  source:{year:number;session:string;originalPdfUrl:string};
  evidence:{scored:number;droppedQuestions:number[]};
  questions:{
    id:string;questionNumber:number;acceptedAnswers:string[];figureKey?:string;figureAfter?:string;optionFigures?:Record<string,string>;
    promptLines:string[];sharedContext?:{id:string;promptLines:string[]};source:{originalPage:number;originalPages?:number[];editorialCaveat?:string};
  }[];
};
const selected=process.env.NDA_MATH_PAPER;
const files=readdirSync('content/staging').filter(file=>/^nda-(?:201[4-9]|202[0-2])-(?:i{1,2}|i-ii)-mathematics-reviewed\.json$/.test(file));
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
    const tableQuestions=questions.filter(q=>
      q.promptLines.slice(q.sharedContext?.promptLines.length??0).some(line=>line.startsWith('|')));
    for (const tableQuestion of tableQuestions) {
      const tableItem=printed.nth(tableQuestion.questionNumber-1);
      await expect(tableItem.locator('.question-data-table')).toBeVisible();
      await expect(tableItem).toHaveAttribute('data-keep-together','true');
    }
    const hasSharedFrequencyTable = paperId === 'nda-2014-i-mathematics';
    if (hasSharedFrequencyTable) {
      const first = printed.nth(114);
      const frequencyTable = first.locator('.question-data-table');
      await expect(first).toHaveAttribute('data-keep-together','true');
      await expect(frequencyTable.locator('th')).toHaveText(['Number of calls','0','1','2','3','4','5','6','7']);
      await expect(frequencyTable.locator('td')).toHaveText(['Frequency','14','21','25','43','51','40','39','12']);
      await expect(printed.nth(115).locator('.question-data-table')).toHaveCount(0);
      await expect(printed.nth(116).locator('.question-data-table')).toHaveCount(0);
    }
    for(const number of evidence.droppedQuestions) await expect(printed.nth(number-1)).toContainText('Dropped by UPSC');
    const figureQuestions=questions.filter(q=>q.figureKey);
    const printedFigureContexts=new Set<string>();
    for(const q of figureQuestions) {
      const figure=printed.nth(q.questionNumber-1).getByRole('img');
      const sharedFigure=q.sharedContext?.promptLines.includes(q.figureAfter??'') ? q.sharedContext.id : undefined;
      if(sharedFigure&&printedFigureContexts.has(sharedFigure)) await expect(figure).toHaveCount(0);
      else await expect(figure).toBeVisible();
      if(sharedFigure) printedFigureContexts.add(sharedFigure);
    }
    const visualOptionQuestions=questions.filter(q=>q.optionFigures);
    for(const question of visualOptionQuestions){
      const item=printed.nth(question.questionNumber-1);
      for(const [letter,path] of Object.entries(question.optionFigures!)){
        await expect(item.locator('[data-option-key="'+letter+'"] img')).toHaveAttribute('src',path);
      }
      await expect(item).toHaveAttribute('data-keep-together','true');
    }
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
    for(const question of figureQuestions) {
      await navigate(question.questionNumber);
      const figure=page.locator('.practice-question').getByRole('img');
      await expect(figure).toHaveAttribute('src',question.figureKey!);
      await expect.poll(()=>figure.evaluate(element=>element instanceof HTMLImageElement&&element.complete&&element.naturalWidth>0)).toBe(true);
    }
    if(figureQuestions.length){
      await page.setViewportSize({width:390,height:844});
      await expect(page.locator('.practice-question').getByRole('img')).toBeVisible();
      await page.setViewportSize({width:1600,height:1000});
    }
    for(const question of visualOptionQuestions){
      await navigate(question.questionNumber);
      await page.setViewportSize({width:390,height:844});
      for(const [letter,path] of Object.entries(question.optionFigures!)){
        const buttons=page.getByRole('group',{name:'Answer options'}).getByRole('button');
        const option=buttons.nth('ABCD'.indexOf(letter)).getByRole('img');
        await expect(option).toHaveAttribute('src',path);
        await expect.poll(()=>option.evaluate(element=>element instanceof HTMLImageElement&&element.complete&&element.naturalWidth>0)).toBe(true);
      }
      await page.setViewportSize({width:1600,height:1000});
    }
    const crossPageContext=questions.find(q=>q.sharedContext&&q.source.originalPages?.some(number=>number<q.source.originalPage));
    const shared=crossPageContext??questions.findLast(q=>q.sharedContext);
    if(shared){
      await navigate(shared.questionNumber);
      await page.setViewportSize({width:390,height:844});
      await expect(page.locator('.practice-question')).toContainText(/following|next|questions/i);
    }
    for (const tableQuestion of tableQuestions) {
      await page.setViewportSize({width:1600,height:1000});
      await navigate(tableQuestion.questionNumber);
      await page.setViewportSize({width:390,height:844});
      await expect(page.locator('.practice-question .question-data-table')).toBeVisible();
    }
    if (hasSharedFrequencyTable) {
      await page.setViewportSize({width:1600,height:1000});
      await navigate(117);
      await page.setViewportSize({width:390,height:844});
      await expect(page.locator('.practice-question .question-data-table th')).toHaveCount(9);
    }
    await page.setViewportSize({width:1600,height:1000});
    await page.getByRole('button',{name:'Finish',exact:true}).click();
    await page.getByRole('button',{name:'Finish and view results'}).click();
    const maximumMarks=evidence.scored*2.5;
    const displayedMaximum=Number.isInteger(maximumMarks)?String(maximumMarks):maximumMarks.toFixed(2);
    await expect(page.locator('.result-final-score strong')).toHaveText('2.50 / '+displayedMaximum);
    const caveatExample=questions.find(q=>q.source.editorialCaveat);
    if(caveatExample){
      await page.getByRole('button',{name:'Review question '+caveatExample.questionNumber,exact:true}).click();
      await expect(page.locator('.result-answer-detail-row')).toContainText('Editorial note.');
    }
    if (hasSharedFrequencyTable) {
      await page.getByRole('button',{name:'Review question 117',exact:true}).click();
      await expect(page.locator('.result-answer-detail-row .question-data-table td')).toHaveText(
        ['Frequency','14','21','25','43','51','40','39','12'],
      );
    }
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
    if(source.session==='I & II'){
      await expect(page.getByRole('columnheader',{name:String(source.year),exact:true})).toHaveAttribute('colspan','1');
      const chartCounts=await page.locator('.trends-rank-point[data-year="'+source.year+'"]').evaluateAll(points=>points.map(point=>Number(point.getAttribute('data-count'))));
      expect(chartCounts.reduce((sum,count)=>sum+count,0)).toBe(evidence.scored);
      await page.goto('/papers');
      const combined=page.getByRole('button',{name:/NDA I & II · Mathematics 2020, 120 questions/});
      await expect(combined).toBeEnabled();
      await combined.click();
      await expect(page.getByRole('complementary',{name:'Selected paper'})).toContainText('Attempt I & II');
    }
    await page.goto('/pyqs/NDA/'+source.year+'/'+scored.id);
    await expect(page.getByRole('link',{name:/Original question booklet/})).toHaveAttribute('href',source.originalPdfUrl+'#page='+scored.source.originalPage);
    const sharedFigureQuestion=figureQuestions.find(q=>q.sharedContext&&q!==figureQuestions[0]);
    if(sharedFigureQuestion){
      await page.goto('/pyqs/NDA/'+source.year+'/'+sharedFigureQuestion.id);
      await expect(page.locator('img[src="'+sharedFigureQuestion.figureKey+'"]')).toBeVisible();
    }
    if (paperId === 'nda-2016-ii-mathematics') {
      await page.goto('/pyqs/NDA/2016/nda-2016-ii-maths-87');
      const stem = page.locator('.pyq-stem');
      await expect(stem).toContainText('Consider the parabola');
      await expect(stem).toContainText(/(?:nearest|closest) to the (?:straight )?line/i);
      await expect(stem).toContainText('above point');
    }
  });
}

if (!selected || selected === 'nda-2016-ii-mathematics') {
  test('NDA Mathematics Trends uses the primary chapter and links all published 2023–2026 papers', async ({page}) => {
    await page.goto('/trends?exam=NDA&view=nda-maths');
    const table=page.locator('.trends-table');
    await table.getByRole('button',{name:/NDA Mathematics/}).click();
    await expect(table.locator('.trend-subcomponent-row').first()).toBeVisible();
    await expect(table.getByRole('link',{name:'Sequence and Series',exact:true})).toHaveAttribute(
      'href', '/prepare/NDA?view=nda-maths&scope=topic%3Anda-mathematics%3Anda-mathematics%3Asequence-and-series',
    );
    for (const year of [2023,2024,2025,2026]) {
      for (const session of ['i','ii']) {
        const slug='nda-'+year+'-'+session+'-mathematics';
        const header=table.locator('thead tr').nth(1).locator('th').filter({
          has: page.locator('a[href="/papers/'+slug+'"]'),
        });
        await expect(header).toContainText('/ 120');
        if (year!==2025) continue;
        const column=await header.evaluate(th=>(th as HTMLTableCellElement).cellIndex);
        const questions=JSON.parse(readFileSync('content/'+slug+'-official-paper.json','utf8')).questions;
        const expected:Record<string,number>={};
        for (const question of questions) {
          if (!question.answer) continue;
          const chapter=migrateNdaMathematicsQuestion(question).taxonomyChapter;
          expected[chapter]=(expected[chapter]??0)+1;
        }
        const entries=await table.locator('.trend-subcomponent-row').evaluateAll((rows,index)=>rows.flatMap(row=>{
          const count=Number(row.querySelectorAll('td')[index].textContent);
          return count?[[row.querySelector('.trend-subcomponent-title strong')!.textContent,count] as const]:[];
        }),column);
        expect(Object.fromEntries(entries)).toEqual(expected);
      }
    }
  });
}
