import reviewedMatchingFigures from "../content/reviewed-matching-figures.json";

const barchanQuestionId = "nda-2014-ii-75";

export function reviewedMatchingFigure(id: string, lines: string[]) {
  const entry = reviewedMatchingFigures[id as keyof typeof reviewedMatchingFigures];
  return entry && lines.includes(entry.expectedPromptLine) ? entry : undefined;
}

export function questionDisplayPrompt(id: string, lines: string[]) {
  if (id !== barchanQuestionId) return { lines };

  let corrected = false;
  const displayLines = lines.map(line => line.replace(/\bBarkhan(?![A-Za-z])/g, () => {
    corrected = true;
    return "Barchan";
  }));
  return corrected
    ? { lines: displayLines, note: "The original paper spells Barchan as “Barkhan”." }
    : { lines };
}
