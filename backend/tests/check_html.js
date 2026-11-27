import fs from 'fs';

const html = fs.readFileSync('../frontend/index.html', 'utf-8');
const scriptMatch = html.match(/<script type="text\/babel">([\s\S]*?)<\/script>/);

if (!scriptMatch) {
  console.log('Error: No Babel script tag found!');
} else {
  console.log('Script length:', scriptMatch[1].length);
  // Check for any unescaped quotes or bad characters
  const code = scriptMatch[1];
  console.log('Contains ReactDOM.createRoot:', code.includes('ReactDOM.createRoot'));
  console.log('Contains App component:', code.includes('function App'));
}
