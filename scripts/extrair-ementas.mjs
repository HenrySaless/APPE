import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PDF_PATH = path.join(ROOT, 'docs', 'ementas', 'PLANOS_UNIFICADOS.pdf');
const OUT_PATH = path.join(ROOT, 'data', 'cursos.json');

async function loadPdfJs() {
  const candidates = [
    process.env.PDFJS_PATH,
    path.join(ROOT, 'node_modules', 'pdfjs-dist', 'legacy', 'build', 'pdf.mjs'),
    'C:/Users/HENRIQUE/.gemini/antigravity/brain/1ae66940-5664-43ff-ba10-f9db63af9325/scratch/pdf-tools/node_modules/pdfjs-dist/legacy/build/pdf.mjs',
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return import(pathToFileURL(candidate).href);
    }
  }

  try {
    return await import('pdfjs-dist/legacy/build/pdf.mjs');
  } catch {
    throw new Error(
      'pdfjs-dist nao encontrado. Instale com "npm install --no-save pdfjs-dist" ou defina PDFJS_PATH.',
    );
  }
}

function slugify(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function joinWrappedLines(lines) {
  let result = '';
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (!result) {
      result = line;
      continue;
    }
    if (result.endsWith('-') && !result.endsWith(' -')) {
      result += line;
    } else {
      result += ' ' + line;
    }
  }
  return result.trim();
}

async function extractPdfLines(pdfPath) {
  const pdfjs = await loadPdfJs();
  const data = new Uint8Array(fs.readFileSync(pdfPath));
  const doc = await pdfjs.getDocument({ data, verbosity: 0 }).promise;
  const allLines = [];

  for (let pageNum = 1; pageNum <= doc.numPages; pageNum++) {
    const page = await doc.getPage(pageNum);
    const content = await page.getTextContent();
    const rows = [];

    for (const item of content.items) {
      if (!item.str) continue;
      const x = item.transform[4];
      const y = item.transform[5];
      let row = rows.find((r) => Math.abs(r.y - y) < 2.5);
      if (!row) {
        row = { y, items: [] };
        rows.push(row);
      }
      row.items.push({ x, str: item.str, width: item.width });
    }

    rows.sort((a, b) => b.y - a.y);

    for (const row of rows) {
      row.items.sort((a, b) => a.x - b.x);
      let line = '';
      let prevEnd = null;
      for (const it of row.items) {
        if (prevEnd !== null && it.x - prevEnd > 2 && !line.endsWith(' ') && !it.str.startsWith(' ')) {
          line += ' ';
        }
        line += it.str;
        prevEnd = it.x + it.width;
      }
      const normalized = line.replace(/\s+/g, ' ').trim();
      if (normalized) {
        allLines.push(normalized);
      }
    }
  }

  return allLines;
}

function parseObjectivesSection(objLines) {
  let objetivoGeral = '';
  let intro = '';
  const itens = [];

  const idx81 = objLines.findIndex((l) => /^8\.1\.?\s*/i.test(l));
  const idx82 = objLines.findIndex((l) => /^8\.2\.?\s*/i.test(l));

  if (idx81 !== -1) {
    const end81 = idx82 !== -1 ? idx82 : objLines.length;
    const raw81 = objLines.slice(idx81, end81);
    raw81[0] = raw81[0].replace(/^8\.1\.?\s*(?:Objetivo\s+geral\s*:?\s*)?/i, '').trim();
    objetivoGeral = joinWrappedLines(raw81);
  }

  if (idx82 !== -1) {
    const raw82 = objLines.slice(idx82);
    raw82[0] = raw82[0].replace(/^8\.2\.?\s*(?:Objetivos\s+espec[íi]ficos\s*:?\s*)?/i, '').trim();

    const clean82 = raw82.filter((l) => l.length > 0);
    const firstBulletIdx = clean82.findIndex((l) => /^[•●▪\-]/.test(l));

    if (firstBulletIdx > 0) {
      intro = joinWrappedLines(clean82.slice(0, firstBulletIdx));
    } else if (firstBulletIdx === -1 && clean82.length > 0) {
      intro = joinWrappedLines(clean82);
    }

    if (firstBulletIdx !== -1) {
      let currentLines = [];
      for (const line of clean82.slice(firstBulletIdx)) {
        if (/^[•●▪]/.test(line)) {
          if (currentLines.length > 0) {
            itens.push(joinWrappedLines(currentLines));
          }
          currentLines = [line.replace(/^[•●▪]\s*/, '')];
        } else {
          currentLines.push(line);
        }
      }
      if (currentLines.length > 0) {
        itens.push(joinWrappedLines(currentLines));
      }
    }
  }

  return {
    objetivoGeral,
    objetivosEspecificos: {
      intro,
      itens,
    },
  };
}

function parseCourses(allLines) {
  const starts = [];
  allLines.forEach((line, idx) => {
    if (line.trim() === 'PLANO DE CURSO') {
      starts.push(idx);
    }
  });

  const usedIds = new Set();
  const courses = [];

  for (let i = 0; i < starts.length; i++) {
    const start = starts[i];
    const end = starts[i + 1] ?? allLines.length;
    const block = allLines.slice(start, end);

    const sec1 = block.findIndex((l) => /^1\.\s*Nome do curso/i.test(l));
    const sec2 = block.findIndex((l) => /^2\.\s*/i.test(l));
    const sec5 = block.findIndex((l) => /^5\.\s*Ementa/i.test(l));
    const sec6 = block.findIndex((l) => /^6\.\s*/i.test(l));
    const sec8 = block.findIndex((l) => /^8\.\s*Objetivos/i.test(l));
    const sec9 = block.findIndex((l) => /^9\.\s*/i.test(l));

    let nome = '';
    if (sec1 !== -1) {
      const end1 = sec2 !== -1 ? sec2 : sec1 + 2;
      nome = joinWrappedLines(block.slice(sec1 + 1, end1)).replace(/\.+$/, '').trim();
    }

    let id = slugify(nome) || `curso-${i + 1}`;
    if (usedIds.has(id)) {
      let suffix = 2;
      while (usedIds.has(`${id}-${suffix}`)) suffix++;
      id = `${id}-${suffix}`;
    }
    usedIds.add(id);

    let ementa = '';
    if (sec5 !== -1) {
      const end5 = sec6 !== -1 ? sec6 : sec8 !== -1 ? sec8 : block.length;
      ementa = joinWrappedLines(block.slice(sec5 + 1, end5));
    }

    let objetivoGeral = '';
    let objetivosEspecificos = { intro: '', itens: [] };
    if (sec8 !== -1) {
      const end8 = sec9 !== -1 ? sec9 : block.length;
      const parsedObj = parseObjectivesSection(block.slice(sec8 + 1, end8));
      objetivoGeral = parsedObj.objetivoGeral;
      objetivosEspecificos = parsedObj.objetivosEspecificos;
    }

    courses.push({
      id,
      nome,
      ementa,
      objetivoGeral,
      objetivosEspecificos,
    });
  }

  return courses;
}

async function main() {
  if (!fs.existsSync(PDF_PATH)) {
    throw new Error(`PDF nao encontrado em: ${PDF_PATH}`);
  }

  const allLines = await extractPdfLines(PDF_PATH);
  const courses = parseCourses(allLines);

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify(courses, null, 2) + '\n', 'utf8');

  console.log('=== RELATORIO DE VALIDACAO ===');
  console.log(`Total de cursos extraidos: ${courses.length} (esperado: 32)`);
  console.log('');

  const incomplete = [];
  courses.forEach((c, idx) => {
    const hasEmenta = Boolean(c.ementa);
    const hasGeral = Boolean(c.objetivoGeral);
    const hasEspec = Boolean(c.objetivosEspecificos?.itens?.length);
    const status = [
      hasEmenta ? 'ementa:OK' : 'ementa:VAZIO',
      hasGeral ? 'objGeral:OK' : 'objGeral:VAZIO',
      hasEspec ? `objEspec:OK(${c.objetivosEspecificos.itens.length})` : 'objEspec:VAZIO',
    ].join(' | ');
    console.log(`${String(idx + 1).padStart(2, '0')}. [${c.id}] ${c.nome} -> ${status}`);
    if (!hasEmenta || !hasGeral || !hasEspec) {
      incomplete.push(c.nome);
    }
  });

  console.log('');
  if (incomplete.length === 0) {
    console.log('Todos os 32 cursos possuem ementa, objetivo geral e objetivos especificos completos.');
  } else {
    console.log('Cursos com campos vazios para conferencia manual:', incomplete);
  }
  console.log(`Arquivo gerado: ${OUT_PATH}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
