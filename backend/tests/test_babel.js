import fs from 'fs';

const html = fs.readFileSync('../frontend/index.html', 'utf-8');
const scriptMatch = html.match(/<script type="text\/babel">([\s\S]*?)<\/script>/);
const code = scriptMatch[1];

// Let's check for common JSX / Babel stumbling blocks:
// 1. Unclosed tags
// 2. Class vs className
const classMatches = code.match(/class="/g);
if (classMatches) {
  console.log('WARNING: Found raw class="" in React code:', classMatches.length);
} else {
  console.log('No raw class="" in React code.');
}

// 3. Unescaped < or > in text
console.log('Code length:', code.length);
