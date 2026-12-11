/**
 * Re-run the copy blocks for the PICKL report.
 *
 * The Arabic edition of the copy needs a model that can hold the Arabic rules, and
 * that model has a daily allowance. When the allowance is gone this script fails
 * fast rather than writing weaker Arabic. Run it from the repo root:
 *
 *   npx vite-node scripts/copy/run-copy.mts 0 5      (all five blocks)
 *   npx vite-node scripts/copy/run-copy.mts 0 3      (the first three)
 *
 * The inputs it reads live outside the repo, in ~/grometrix-ops/copy/, because they
 * are a client's data and the repo is public.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { passCopy } from '/home/sandbox/grometrix/src/domain/brandCopy.ts'
import { readMenuItems } from '/home/sandbox/grometrix/src/domain/brandMaterial.ts'
const groqKey = readFileSync('/home/sandbox/.vault/groq-api-key-db96a8/password', 'utf8').trim()
const complete = async (prompt: string, maxTokens = 220) => {
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST', headers: { authorization: `Bearer ${groqKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'openai/gpt-oss-120b', temperature: 0.35, max_tokens: Math.max(maxTokens, 700), reasoning_effort: 'low', messages: [{ role: 'user', content: prompt }] }),
    })
    if (r.ok) { const t = String((await r.json()).choices?.[0]?.message?.content ?? '').trim(); if (t) return t }
    else { const body = await r.text(); console.log('  HTTP', r.status, body.slice(0, 200)) }
    await new Promise((s) => setTimeout(s, 4000))
  }
  throw new Error('no answer')
}
const passes = JSON.parse(readFileSync('/home/sandbox/grometrix-ops/copy/pickl-passes.json', 'utf8'))
const byArg = (id: string) => passes.find((p: any) => p.argumentId === id) ?? passes[0]
const facts = (id: string) => byArg(id).facts
const extract = JSON.parse(readFileSync('/home/sandbox/grometrix-ops/copy/pickl-extract.json', 'utf8'))
const menuItems = readMenuItems(readFileSync('/home/sandbox/grometrix-ops/copy/menu.html', 'utf8'))
const bindings = menuItems.flatMap((item) => item.prices.map((p) => ({ name: item.name, price: p.price })))
const menuPage = extract.find((p: any) => p.page === 'menu')
const menuPrices = bindings.slice(0, 24).map((b) => `${b.name} ${b.price} EGP`)
const menuLines = (menuPage?.headings ?? []).map((h: any) => h.text ?? String(h)).slice(0, 20)
const linesOf = (page: string, n = 14) => {
  const found = extract.find((p: any) => p.page === page)
  if (!found) return []
  const heads = (found.headings ?? []).map((h: any) => h.text ?? String(h))
  const meta = [found.meta?.description, found.meta?.['og:description']].filter(Boolean)
  return [...heads, ...meta].slice(0, n)
}
const blocks = [
  { block: 'Home page hero and its calls to action', current: 'We are immensely proud to be a homegrown DXB brand. The UAE is our home and it always will be.', finding: 'The home page leads with where the brand is from and lists nine mall locations; no line names the food.', facts: facts('shows-where-before-what'), sources: [...linesOf('home'), ...linesOf('menu', 6)], requires: 'One line saying what is on the plate and what it costs, then a call to action that starts an order. No claim about quality, no superlative, no origin story above it.' },
  { block: 'Menu intro and three named starter orders', current: 'Double chuck patty, cheese, dill pickles, white onion, mustard, ketchup and potato bun.', finding: 'The menu lists 63 headings and 37 prices with no recommended order and no start-here path.', facts: facts('first-order-is-the-barrier'), sources: [...menuPrices, ...menuLines], bindings, requires: 'A one-line menu intro, then three named starter orders, taken from the items listed above with the price printed beside each one. Write each as: the item name exactly as the page prints it, then its price in brackets, for example The Original Cheeseburger (220 EGP). Never move a price from one item to another. End with the brand line in quotes exactly as it is: "Simple. Not Basic."' },
  { block: 'Family and group section', current: 'Little Pickl main with a side and a drink.', finding: 'Nothing on the menu names a family or group format.', facts: facts('group-occasion-invisible'), sources: [...menuPrices], bindings, requires: 'One line and one bracket at most: what the table gets, taken from the items listed above, and how many people it feeds, which is the brand\'s decision so it is the only bracket. Never two brackets doing the same job.' },
  { block: 'About page, written from the customer side', current: 'The UAE is our home and it always will be.', finding: 'The Egypt site is in English only and tells the brand origin story, not the customer story.', facts: facts('local-expression-carried'), sources: [...linesOf('about'), ...linesOf('home', 6)], requires: 'Two sentences about what the customer gets, with the origin story used as the reason the food is the way it is, not as the subject. Bracket any founding fact.' },
  { block: 'The freshness claim and its proof', current: 'Our mantra is Fresh. Fast. Food. When it comes to serving up the freshest homemade ingredients, cooked to order, we are relentless in our pursuit. And we always will be.', finding: 'The claim names no ingredient, no source and no maker anywhere on the page.', facts: facts('claim-never-proved'), sources: [...linesOf('home'), ...linesOf('about', 6)], requires: 'The claim, then the proof beside it: which ingredient, where it comes from, who makes it. All three are the brand\'s facts to supply, so bracket each one.' },
]
const from = Number(process.argv[2] ?? 0)
const to = Number(process.argv[3] ?? blocks.length)
const result = await passCopy(complete, blocks.slice(from, to), 'Pickl Egypt')
const merged = existsSync('/home/sandbox/grometrix-ops/copy/pickl-copy-parts.json') ? JSON.parse(readFileSync('/home/sandbox/grometrix-ops/copy/pickl-copy-parts.json', 'utf8')) : { blocks: [], problems: [] }
const seen = new Set(merged.blocks.map((b: any) => b.block))
for (const block of result.blocks) if (!seen.has(block.block)) merged.blocks.push(block)
merged.problems = [...merged.problems.filter((p: string) => !result.problems.some((q) => q.split(':')[0] === p.split(':')[0])), ...result.problems]
writeFileSync('/home/sandbox/grometrix-ops/copy/pickl-copy-parts.json', JSON.stringify(merged, null, 1))
writeFileSync('/home/sandbox/grometrix-ops/copy/pickl-copy.json', JSON.stringify(merged, null, 1))
for (const b of result.blocks) {
  console.log('##', b.block)
  console.log('   TODAY :', b.current)
  console.log('   EN    :', b.english)
  console.log('   AR    :', b.arabic)
  console.log('   NEEDS :', b.placeholders.join(' | ') || 'none')
}
console.log('PROBLEMS:', result.problems)
