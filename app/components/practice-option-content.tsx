import {formatPracticeText} from '../../lib/practice-prompt';
import {MathText} from './math-text';

export function PracticeOptionContent({value,src}:{value:string;src?:string}){
  // Preserve the reviewed crop and let the print flow decode the same static asset.
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img className="practice-option-image" src={src} alt={value}/> : <MathText value={formatPracticeText(value)}/>;
}
