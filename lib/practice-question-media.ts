import type {PracticeQuestion} from './practice-types';

type FigureSource = {
  requiresFigure?: boolean;
  figureKey?: string | null;
  figureAlt?: string | null;
  figureAfter?: string;
  optionFigures?: Record<string, string>;
};

export function practiceQuestionMedia(question:FigureSource):Pick<PracticeQuestion,'figure'|'optionFigures'> {
  return {
    ...(question.requiresFigure && question.figureKey && {figure:{
      src:question.figureKey,
      alt:question.figureAlt || 'Original figure supplied with this question',
      ...(question.figureAfter && {after:question.figureAfter}),
    }}),
    ...(question.optionFigures && {optionFigures:question.optionFigures}),
  };
}
