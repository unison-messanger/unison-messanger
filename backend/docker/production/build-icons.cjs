const { mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const path = require('node:path');

const [source, destination] = process.argv.slice(2);
const paths = JSON.parse(readFileSync(source, 'utf8'));
mkdirSync(destination, { recursive: true });

for (const [name, data] of Object.entries(paths)) {
    if (!/^[a-z0-9-]+$/.test(name) || !/^[a-zA-Z0-9., +\-]+$/.test(data)) {
        throw new Error(`Invalid icon name or SVG path for ${name}`);
    }
    for (const [theme, color] of Object.entries({ light: '#222222', dark: '#ededed' })) {
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${data}"/></svg>\n`;
        writeFileSync(path.join(destination, `${name}-${theme}.svg`), svg);
    }
}
