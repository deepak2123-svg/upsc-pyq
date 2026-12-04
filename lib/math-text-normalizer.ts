// A dollar span must contain TeX notation. Plain currency stays in the prose.
const delimitedLatex = /(\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]|(?<![\\$])\$(?=\S)(?=[^$\r\n]*(?:\\[A-Za-z]+|[_^][{\w]))[^$\r\n]*[^\s$](?<!\\)\$(?!\$))/g;
const rawScript = /(?:\([^()\n]+\)|\{[^{}\n]+\}|\|[^|\n]+\||[A-Za-z0-9πθαβγΔωΣ∫∞√]+)(?:\^\{[^{}\n]+\}|_\{[^{}\n]+\})+/gu;

/** Add inline-math delimiters around imported TeX scripts without altering existing math spans. */
export function normalizeMathDelimiters(value:string) {
  return value.split(delimitedLatex).map((token, index) => {
    if (index % 2 === 0) return token.replace(rawScript, expression => `\\(${expression}\\)`);
    return token.startsWith('$') ? `\\(${token.slice(1, -1)}\\)` : token;
  }).join('');
}
