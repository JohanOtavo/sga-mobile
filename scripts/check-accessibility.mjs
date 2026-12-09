import { readdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';

const scanned = ['app', 'components'].map((folder) => join(process.cwd(), folder));
const failures = [];

// WCAG 2.4.7: quien navega con teclado tiene que ver en que campo esta. En react-native-web,
// outlineStyle 'none' u outlineWidth 0 borran el anillo de foco del navegador y la app no
// dibuja ninguno propio, asi que el recorrido con teclado se vuelve invisible.
function checkFocusVisible(file, source) {
  for (const match of source.matchAll(/outline(?:Style\s*:\s*'none'|Width\s*:\s*0)(?![.\d])/g)) {
    const line = source.slice(0, match.index).split(/\r?\n/).length;
    failures.push(`${file}:${line}: suprime el anillo de foco (${match[0]}); el teclado se queda sin indicador visible`);
  }
}

function visit(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const file = join(directory, entry.name);
    if (entry.isDirectory()) {
      visit(file);
      continue;
    }
    if (extname(file) !== '.tsx') continue;
    const source = readFileSync(file, 'utf8');
    checkFocusVisible(file, source);
    for (const [tag, expression] of [
      ['TextInput', /<TextInput\b[^>]*>/gs],
      ['Pressable', /<Pressable\b[^>]*>/gs],
    ]) {
      for (const match of source.matchAll(expression)) {
        const openingTag = match[0];
        const requirement = tag === 'TextInput' ? /\baccessibilityLabel\s*=/ : /\baccessibilityRole\s*=/;
        if (!requirement.test(openingTag)) {
          const line = source.slice(0, match.index).split('\n').length;
          failures.push(`${file}:${line}: <${tag}> falta ${tag === 'TextInput' ? 'accessibilityLabel' : 'accessibilityRole'}`);
        }
      }
    }
  }
}

for (const folder of scanned) visit(folder);
if (failures.length) {
  console.error(failures.join('\n'));
  process.exitCode = 1;
} else {
  console.log('Accesibilidad estática: campos con nombre, controles con rol y foco visible con teclado.');
}
