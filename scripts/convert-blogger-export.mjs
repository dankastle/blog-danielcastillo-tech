#!/usr/bin/env node
/**
 * Convierte el export de Blogger (backup clásico .xml o feed.atom de
 * Google Takeout) en archivos Markdown con frontmatter, listos para
 * src/content/posts/.
 *
 * IMPORTANTE: el schema de Blogger cambió en algún punto. Los exports
 * recientes (confirmado con un feed.atom real de Takeout, 2026) NO usan
 * <category scheme=".../kind#post">, usan <blogger:type>POST</blogger:type>
 * y <blogger:status>LIVE|DRAFT</blogger:status>. Si tu export es viejo y
 * trae el schema clásico, este script ya no lo reconocerá — avísame si
 * es tu caso.
 *
 * Uso:
 *   node scripts/convert-blogger-export.mjs "ruta/al/feed.atom"
 *   (o sin argumento, busca scripts/blogger-export.xml)
 *
 * Genera un slug nuevo y limpio a partir del título (decidiste no
 * mantener las URLs viejas /2022/05/nombre.html). Los posts en estado
 * DRAFT en Blogger se migran igual, pero marcados draft:true en el
 * frontmatter — Astro los excluye del listado/build por defecto, así
 * no se pierden pero tampoco se publican por accidente.
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, isAbsolute } from 'node:path';
import { XMLParser } from 'fast-xml-parser';
import TurndownService from 'turndown';

const __dirname = dirname(fileURLToPath(import.meta.url));

// Dominio original, para reconstruir legacyUrl a partir de
// blogger:filename (el <link rel="alternate"> viene vacío en el
// export real que revisamos, así que no podemos usar ese campo).
const OLD_BLOG_DOMAIN = 'https://blog.danielcastillo.tech';

const EXPORT_FILE = process.argv[2]
  ? (isAbsolute(process.argv[2]) ? process.argv[2] : join(process.cwd(), process.argv[2]))
  : join(__dirname, 'blogger-export.xml');

const OUTPUT_DIR = join(__dirname, '..', 'src', 'content', 'posts');

if (!existsSync(EXPORT_FILE)) {
  console.error(`\n❌ No encuentro ${EXPORT_FILE}`);
  console.error('   Backup clásico de Blogger: guárdalo como scripts/blogger-export.xml');
  console.error('   Google Takeout: node scripts/convert-blogger-export.mjs "ruta/a/feed.atom"\n');
  process.exit(1);
}

if (!existsSync(OUTPUT_DIR)) {
  mkdirSync(OUTPUT_DIR, { recursive: true });
}

const turndown = new TurndownService({
  headingStyle: 'atx',
  codeBlockStyle: 'fenced',
});

// El editor de código viejo de Blogger genera <pre> con <p>/<div>/<pre>
// anidados dentro (posts de 2015-2022, varios rediseños del editor).
// node.textContent aplana TODO sin insertar saltos de línea en los
// límites de bloque, así que "Procedimiento:" y el comando siguiente
// quedaban pegados en una sola línea ilegible. Esta función respeta
// esos límites.
const BLOCK_TAGS = new Set([
  'P', 'DIV', 'PRE', 'LI', 'UL', 'OL', 'TABLE', 'TR', 'TD', 'TH',
  'BLOCKQUOTE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
]);

function blockAwareText(node) {
  let out = '';
  for (const child of node.childNodes) {
    if (child.nodeType === 3) {
      out += child.nodeValue;
    } else if (child.nodeName === 'BR') {
      out += '\n';
    } else if (BLOCK_TAGS.has(child.nodeName)) {
      const inner = blockAwareText(child).trim();
      if (inner) {
        if (out && !out.endsWith('\n')) out += '\n';
        out += inner + '\n';
      }
    } else {
      out += blockAwareText(child);
    }
  }
  return out;
}

turndown.addRule('preBlock', {
  filter: 'pre',
  replacement: (content, node) => {
    const text = blockAwareText(node).trim();
    if (!text) return ''; // omite los <pre><code><br/></code></pre> vacíos de Blogger
    return `\n\`\`\`\n${text}\n\`\`\`\n`;
  },
});

function slugify(title) {
  return title
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '') // quitar tildes
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

function toYamlString(str) {
  // Escapa comillas dobles para que el frontmatter YAML no se rompa
  return `"${String(str).replace(/"/g, '\\"')}"`;
}

const raw = readFileSync(EXPORT_FILE, 'utf-8');
const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  // El límite por defecto (1000 expansiones de entidades &lt;/&gt;/&amp;
  // en todo el documento) lo dispara sin problema un blog con años de
  // HTML técnico. Lo subimos porque este es TU export, no XML de un
  // tercero no confiable — si este script fuera a parsear XML ajeno,
  // este límite de seguridad no se debería tocar así.
  processEntities: { enabled: true, maxTotalExpansions: 200000 },
});
const feed = parser.parse(raw);

const entries = feed?.feed?.entry;
if (!entries) {
  console.error('❌ No se encontraron entradas en el XML. ¿Es un export válido de Blogger?');
  process.exit(1);
}

const entryList = Array.isArray(entries) ? entries : [entries];

let migrated = 0;
let draftsMigrated = 0;
let skipped = 0;

for (const entry of entryList) {
  const isPost = entry['blogger:type'] === 'POST';
  if (!isPost) {
    continue; // omite COMMENT y PAGE
  }

  const status = entry['blogger:status']; // LIVE | DRAFT (para posts)
  const isDraft = status === 'DRAFT';
  if (status !== 'LIVE' && status !== 'DRAFT') {
    console.log(`  ⏸️  Post con status inesperado (${status}), se omite: revisa a mano si hace falta`);
    skipped++;
    continue;
  }

  const title = typeof entry.title === 'object' ? entry.title['#text'] : entry.title;
  if (!title) {
    skipped++;
    continue;
  }

  const contentHtml = typeof entry.content === 'object' ? entry.content['#text'] : entry.content;
  const markdown = turndown.turndown(contentHtml || '');

  const published = entry.published; // ISO 8601

  const categories = Array.isArray(entry.category) ? entry.category : [entry.category].filter(Boolean);
  const tags = categories.map((c) => c?.['@_term']).filter(Boolean);

  // El export real trae blogger:filename (ruta relativa), no un <link
  // rel="alternate"> usable — reconstruimos la URL vieja con eso.
  const filename = entry['blogger:filename'];
  const legacyUrl = filename ? `${OLD_BLOG_DOMAIN}${filename}` : undefined;

  const slug = slugify(title);
  const outPath = join(OUTPUT_DIR, `${slug}.md`);

  const frontmatterLines = [
    '---',
    `title: ${toYamlString(title)}`,
    `pubDate: ${published}`,
    tags.length ? `tags: [${tags.map(toYamlString).join(', ')}]` : 'tags: []',
    legacyUrl ? `legacyUrl: ${toYamlString(legacyUrl)}` : null,
    `draft: ${isDraft}`,
    '---',
  ].filter(Boolean); // aquí es seguro filtrar: solo quita campos opcionales null

  // La línea en blanco entre el frontmatter y el contenido se agrega
  // SIEMPRE, fuera del filter (si va dentro del array, filter(Boolean)
  // se la come por ser '' → falsy, y el contenido queda pegado al
  // '---' de cierre, rompiendo el parseo YAML de Astro).
  const frontmatter = frontmatterLines.join('\n') + '\n\n';

  writeFileSync(outPath, frontmatter + markdown + '\n', 'utf-8');
  migrated++;
  if (isDraft) draftsMigrated++;
  console.log(`✅ ${slug}.md${isDraft ? '  (DRAFT — no se publica hasta que cambies draft:false)' : ''}`);
}

console.log(`\n📦 Migración completa: ${migrated} posts convertidos (${draftsMigrated} en borrador), ${skipped} omitidos.`);
console.log('⚠️  Revisa cada .md a mano, especialmente los posts largos con muchos bloques de código:');
console.log('   el editor de código viejo de Blogger a veces generaba <pre> anidados o texto suelto');
console.log('   metido dentro de <code> — el script lo aplana a texto plano razonablemente, pero');
console.log('   vale la pena confirmar visualmente que ningún comando quedó cortado o mezclado con prosa.');
