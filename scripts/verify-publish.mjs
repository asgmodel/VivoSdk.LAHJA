import { access } from 'node:fs/promises';

const required = [
  'dist/index.js',
  'dist/index.d.ts',
  'dist/global.js',
  'README.md',
  'LICENSE'
];

for (const file of required) {
  try {
    await access(new URL(`../${file}`, import.meta.url));
  } catch {
    console.error(`Missing required publish file: ${file}`);
    process.exit(1);
  }
}

console.log('Publish verification passed.');
