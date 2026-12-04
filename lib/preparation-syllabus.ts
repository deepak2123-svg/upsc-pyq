/** Editorial concept expansion. These are practice topics, not additional official papers.
 * Stable concept keys can be shared; the exam view selects its appropriate depth.
 */
import {ndaMathematicsChapters} from './nda-mathematics-taxonomy.ts';
export type SyllabusSection = readonly [string, readonly (readonly [string, readonly string[]])[]];
export const defenceWorldHistory: readonly SyllabusSection[] = [
  ['World History',[
    ['American Revolution',['Declaration and independence','Colonial resistance and early congresses']],
    ['Industrial Revolution',['Conditions in Britain','Inventions and inventors','Labour movements','Phases and industries','Origins and terminology']],
    ['Russian Revolution',['1905 Revolution','1917 Revolution']],
    // Structural industrialisation, urbanisation, secularisation and bureaucracy;
    // excludes named-inventor recall and Indian constitutional reform chronology.
    ['Modern Society',['Modernity and social transformation']],
    // Defence-exam world history; no automatic CSE GS transfer.
    // European Enlightenment political authors/texts; excludes Indian philosophy
    // and colonial Indian constitutional development. Defence targets only.
    ['French Revolution',['Revolutionary government and the Terror','Enlightenment political thought']],
    ['Napoleonic Era',['Coalitions and wars']],
    ['First World War',['Economic and social consequences']],
    ['Cold War',['Containment and non-alignment']],
    ['Renaissance',['Art and artists']],
    ['Exploration and Conquest',['European overseas expansion']],
  ]],
];
export const englishSyllabus: readonly SyllabusSection[] = [
  ['Vocabulary', [
    ['Word meanings', ['Synonyms', 'Antonyms', 'Words in context']],
    ['Expressions', ['Idioms and phrases', 'One-word substitutions', 'Phrasal verbs', 'Foreign phrases']],
    ['Usage', ['Confusable words', 'Spelling', 'Collocations']],
  ]],
  ['Grammar', [
    ['Parts of speech', ['Nouns and pronouns', 'Articles and determiners', 'Adjectives and adverbs', 'Prepositions and conjunctions']],
    ['Verbs', ['Tenses and aspect', 'Subject–verb agreement', 'Modals and conditionals', 'Non-finite verbs']],
    ['Sentence structure', ['Clauses and conjunctions', 'Active and passive voice', 'Direct and indirect speech']],
  ]],
  ['Usage and Sentence Skills', [
    ['Error correction', ['Spotting errors', 'Sentence improvement', 'Fill in the blanks']],
    ['Sentence organisation', ['Ordering words', 'Ordering sentences', 'Sentence completion']],
  ]],
  ['Comprehension', [
    ['Reading passages', ['Main idea and purpose', 'Explicit information', 'Inference and tone', 'Vocabulary in passages']],
    ['Cloze passages', ['Grammar in context', 'Vocabulary in context', 'Logical connections']],
  ]],
];
const placeValueAndDigitConstraints = 'Place value and digit constraints';
export const elementaryMaths: readonly SyllabusSection[] = [
  ['Arithmetic', [
    ['Number system', ['Integers and fractions', 'HCF and LCM', 'Divisibility', 'Powers, roots and logarithms', placeValueAndDigitConstraints]],
    ['Commercial arithmetic', ['Ratio and proportion', 'Percentages', 'Profit and loss', 'Simple and compound interest']],
    ['Applied arithmetic', ['Time and work', 'Speed, time and distance', 'Averages and mixtures']],
  ]],
  ['Algebra', [
    ['Expressions and equations', ['Polynomials and identities', 'Linear equations', 'Quadratic equations', 'Simultaneous equations and inequalities']],
    ['Sequences', ['Arithmetic progressions', 'Geometric progressions']],
    ['Sets', ['Sets and Venn diagrams']],
  ]],
  ['Trigonometry', [
    ['Trigonometric functions', ['Ratios and identities', 'Standard angles', 'Heights and distances']],
  ]],
  ['Geometry and Mensuration', [
    ['Plane geometry', ['Lines and angles', 'Triangles and congruence', 'Similarity', 'Quadrilaterals and polygons', 'Circles and tangents', 'Loci']],
    ['Measurement', ['Perimeters and areas', 'Surface areas', 'Volumes of solids']],
  ]],
  ['Statistics', [
    ['Data summaries', ['Tables and charts', 'Mean, median and mode', 'Frequency distributions']],
  ]],
];
export const ndaMaths: readonly SyllabusSection[] = [
  ['NDA Mathematics', ndaMathematicsChapters],
];
export const csatSyllabus: readonly SyllabusSection[] = [
  ['Comprehension and Communication', [
    ['Reading comprehension', ['Central idea', 'Inference and assumptions', 'Conclusions', 'Tone and purpose', 'Explicit information', 'Paraphrasing and meaning in context']],
    ['Interpersonal and communication skills', ['Communication principles', 'Interpersonal situations', 'Written communication formats']],
  ]],
  ['Logical Reasoning and Analytical Ability', [
    ['Deductive reasoning', ['Statements and conclusions', 'Syllogisms', 'Assumptions and arguments', 'Logical connectives']],
    ['Analytical reasoning', ['Arrangements and puzzles', 'Directions and relations', 'Sequences and patterns', 'Data sufficiency', 'Sets and Venn diagrams', 'Ranking and order']],
  ]],
  ['Decision Making and Problem Solving', [
    ['Situational problems', ['Evaluating alternatives', 'Public-service decisions', 'Problem-solving strategies']],
  ]],
  ['General Mental Ability', [
    ['Mental ability', ['Coding and classification', 'Analogies', 'Logical and numerical patterns', 'Cubes and spatial reasoning', 'Clocks and calendars', 'Spatial reasoning', 'Figure series and pattern recognition', 'Embedded figures', 'Mirror and water images', 'Mathematical operations']],
  ]],
  ['Basic Numeracy', [
    ...elementaryMaths[0][1].map(([chapter, leaves]): [string, readonly string[]] => [chapter,
      chapter === 'Number system' ? [...leaves.filter(leaf => leaf !== placeValueAndDigitConstraints), 'Counting and arrangements', placeValueAndDigitConstraints]
        : chapter === 'Commercial arithmetic' ? [...leaves, 'Discount', 'Partnership']
        : chapter === 'Applied arithmetic' ? [...leaves, 'Probability', 'Pipes and cisterns', 'Boats and streams'] : leaves]),
    ['Expressions and equations', ['Simultaneous equations and inequalities', 'Algebraic expressions and simplification']],
    ['Measurement', ['Units and conversions', 'Area and tiling', 'Lengths and volumes', 'Measurement and rates']],
  ]],
  ['Data Interpretation', [
    ['Interpreting data', ['Tables', 'Bar and line charts', 'Pie charts', 'Graphs and data sufficiency', 'Summary statistics and distributions', 'Mixed graphs']],
  ]],
];
