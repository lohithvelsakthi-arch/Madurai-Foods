import fs from 'fs';

const html = fs.readFileSync('../frontend/index.html', 'utf-8');
const scriptMatch = html.match(/<script type="text\/babel">([\s\S]*?)<\/script>/);
const code = scriptMatch[1];
console.log('Script total lines:', code.split('\n').length);

let braces = 0, parens = 0, brackets = 0;
for (let i = 0; i < code.length; i++) {
  const char = code[i];
  if (char === '{') braces++;
  if (char === '}') braces--;
  if (char === '(') parens++;
  if (char === ')') parens--;
  if (char === '[') brackets++;
  if (char === ']') brackets--;
}
console.log('Braces delta:', braces);
console.log('Parens delta:', parens);
console.log('Brackets delta:', brackets);

// Check if CDN links are valid
console.log('Tailwind CDN:', html.includes('https://cdn.tailwindcss.com'));
console.log('React CDN:', html.includes('react.development.js'));
console.log('ReactDOM CDN:', html.includes('react-dom.development.js'));
console.log('Babel CDN:', html.includes('@babel/standalone'));
console.log('Axios CDN:', html.includes('axios.min.js'));
