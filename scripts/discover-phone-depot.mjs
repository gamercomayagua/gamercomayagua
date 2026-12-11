import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const origin = 'https://www.phonedepothn.com';
const index = origin + '/shop/categorias';
const file = process.argv[2] || 'data/phone-depot-referencias.json';
const browser = await chromium.launch();
const page = await browser.newPage();
const categories = new Map();
const references = new Set();

async function load(url) {
  const response = await page.goto(url, {waitUntil: 'domcontentloaded', timeout: 30000});
  if (!response?.ok()) throw new Error('Phone Depot respondió ' + (response?.status() || 'sin respuesta'));
}

async function capture(pageNumber, expectedTotal) {
  const summary = page.getByText(new RegExp('Viendo \\d+ - \\d+ de \\d+ productos.*Página ' + pageNumber + ' de \\d+'));
  await summary.waitFor({timeout: 18000});
  const [, start, end, total, lastPage] = /Viendo (\d+) - (\d+) de (\d+) productos.*Página \d+ de (\d+)/.exec(await summary.innerText()) || [];
  if (!lastPage || (expectedTotal && Number(total) !== expectedTotal)) throw new Error('Cambió la paginación del proveedor');
  const ids = await page.locator('main a[href*="/shop/product-details/"]').evaluateAll(links => [
    ...new Set(links.map(link => new URL(link.href).pathname.match(/^\/shop\/product-details\/(\d+)$/)?.[1]).filter(Boolean))
  ]);
  if (ids.length !== Number(end) - Number(start) + 1) throw new Error('Listado incompleto del proveedor');
  ids.forEach(id => references.add(id));
  return {total: Number(total), lastPage: Number(lastPage)};
}

try {
  await load(index);
  const cards = page.locator('#outlet div[tabindex="0"]');
  await cards.first().waitFor({timeout: 18000});
  const count = await cards.count();
  if (!count || count > 80) throw new Error('No se pudo identificar el índice de categorías');
  for (let position = 0; position < count; position++) {
    if (position) await load(index);
    await cards.nth(position).click();
    await page.waitForURL(/\/shop\/categoria\/\d+/, {timeout: 15000});
    const url = new URL(page.url());
    if (url.origin !== origin || categories.has(url.pathname)) throw new Error('Categoría inesperada');
    categories.set(url.pathname, await capture(1));
  }

  for (const [path, {total, lastPage}] of categories) {
    for (let n = 2; n <= lastPage; n++) {
      const url = new URL(path, origin);
      url.searchParams.set('page', String(n));
      await load(url.href);
      await capture(n, total);
    }
  }
  const ids = [...references].sort((first, second) => Number(first) - Number(second));
  let previous;
  try { previous = JSON.parse(await readFile(file, 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  if (!ids.length || (previous && ids.length < previous.ids.length * .8)) {
    throw new Error('Cobertura insuficiente. Se conservó el último listado completo.');
  }
  await mkdir('data', {recursive: true});
  await writeFile(file, JSON.stringify({
    checkedAt: new Date().toISOString(), categories: categories.size, ids
  }) + '\n');
  console.log(categories.size + ' categorías; ' + ids.length + ' referencias verificadas');
} finally {
  await browser.close();
}
