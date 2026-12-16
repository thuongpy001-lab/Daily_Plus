import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const distDir = path.resolve(rootDir, 'dist');
const assetsDir = path.resolve(distDir, 'assets');
const publicDir = path.resolve(rootDir, 'public');

if (!fs.existsSync(distDir)) {
  console.error('dist directory does not exist. Run npm run build first.');
  process.exit(1);
}

if (!fs.existsSync(publicDir)) {
  fs.mkdirSync(publicDir, { recursive: true });
}

const htmlPath = path.resolve(distDir, 'index.html');
let html = fs.readFileSync(htmlPath, 'utf8');

const assetFiles = fs.readdirSync(assetsDir);
const cssFile = assetFiles.find((f) => f.endsWith('.css'));
const jsFile = assetFiles.find((f) => f.endsWith('.js'));

if (cssFile) {
  const cssContent = fs.readFileSync(path.resolve(assetsDir, cssFile), 'utf8');
  const cssTag = `<link rel="stylesheet" crossorigin href="/assets/${cssFile}">`;
  // Use function replacer to avoid special $-pattern interpretation in replacement string
  html = html.replace(cssTag, () => `<style>\n${cssContent}\n</style>`);
}

if (jsFile) {
  const jsContent = fs
    .readFileSync(path.resolve(assetsDir, jsFile), 'utf8')
    .replace(/<\/script>/gi, '<\\/script>');
  const jsTag = `<script type="module" crossorigin src="/assets/${jsFile}"></script>`;
  // Remove tag from <head> and inject at end of <body> using function replacer
  html = html.replace(jsTag, () => '');
  html = html.replace('</body>', () => `<script type="module">\n${jsContent}\n</script>\n</body>`);
}

// Write standalone HTML to dist and public
fs.writeFileSync(path.resolve(distDir, 'index-standalone.html'), html);
fs.writeFileSync(path.resolve(publicDir, 'index-standalone.html'), html);

console.log('Successfully generated standalone HTML:');
console.log(' - dist/index-standalone.html');
console.log(' - public/index-standalone.html');
