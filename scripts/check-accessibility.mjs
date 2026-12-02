import { readdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';

const routes = join(process.cwd(), 'app');
const failures = [];

function visit(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const file = join(directory, entry.name);
    if (entry.isDirectory()) {
      visit(file);
      continue;
    }
    if (extname(file) !== '.tsx') continue;
    const source = readFileSync(file, 'utf8');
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

visit(routes);
if (failures.length) {
  console.error(failures.join('\n'));
  process.exitCode = 1;
} else {
  console.log('Accesibilidad estática: todos los campos tienen nombre y todos los controles tienen rol.');
}
