// blocks/ の9ブロックを結合して index.html を生成するビルドスクリプト
// 実行: bun run build.ts
const fs = Bun.file;
const write = Bun.write;

// 結合順（header-nav が先頭、footer は末尾で別処理）
const blocks = [
  'header-nav.html',
  'hero.html',
  'about.html',
  'skills.html',
  'experience.html',
  'projects.html',
  'education.html',
  'contact.html'
];

// 見出し(h1)がセクション外のローカル <header> にあるブロック
const needsHeadingRescue = ['about.html', 'contact.html', 'education.html', 'projects.html'];

const headContent = `
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>ポートフォリオ</title>
<script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>body { font-family: 'Inter', sans-serif; }</style>
`;

// body 部分（</head> 以降。なければ <body> 以降）だけを返す。
// head 内の Tailwind CDN <script> を誤って拾わないための限定。
function bodyPart(html: string): string {
  const headEnd = html.indexOf('</head>');
  if (headEnd !== -1) return html.slice(headEnd + '</head>'.length);
  const bodyStart = html.indexOf('<body');
  return bodyStart !== -1 ? html.slice(bodyStart) : html;
}

function fail(msg: string): never {
  console.error(msg);
  process.exit(1);
}

// section 開始タグの class に、統合ページで必要なレイアウトclassを補完する。
// - 中央寄せコンテナ: max-w-* が無ければ max-w-5xl mx-auto px-4
// - 縦余白: py-* が無ければ py-12
// - アンカー着地: sticky ヘッダーに隠れないよう scroll-mt-20
function normalizeSectionLayout(section: string): string {
  const openTag = section.match(/<section[^>]*>/)![0];
  const clsMatch = openTag.match(/class="([^"]*)"/);
  let cls = clsMatch ? clsMatch[1] : '';
  if (!/max-w-/.test(cls)) cls += ' max-w-5xl';
  if (!/mx-auto/.test(cls)) cls += ' mx-auto';
  if (!/px-\d/.test(cls)) cls += ' px-4';
  if (!/py-\d/.test(cls)) cls += ' py-12';
  if (!/scroll-mt-/.test(cls)) cls += ' scroll-mt-20';
  cls = cls.trim();
  const newOpen = clsMatch
    ? openTag.replace(/class="[^"]*"/, `class="${cls}"`)
    : openTag.replace(/<section/, `<section class="${cls}"`);
  return newOpen + section.slice(openTag.length);
}

const bodyContent = await Promise.all(blocks.map(async block => {
  const body = bodyPart(await fs(`blocks/${block}`).text());

  if (block === 'header-nav.html') {
    // sticky ナビの <header> と、body 内のハンバーガー開閉 <script> を取得
    const headerMatch = body.match(/<header[^>]*>[\s\S]*?<\/header>/);
    const scriptMatch = body.match(/<script[^>]*>[\s\S]*?<\/script>/);
    if (!headerMatch) fail(`${block}: <header> が見つからない`);
    return `${headerMatch[0]}${scriptMatch ? scriptMatch[0] : ''}`;
  }

  // 最初の <section ...>〜</section> を丸ごと保持（id・class を失わない）
  const sectionMatch = body.match(/<section[^>]*>[\s\S]*?<\/section>/);
  if (!sectionMatch) fail(`${block}: <section> が見つからない`);
  let section = sectionMatch[0];

  // レイアウト正規化: 単体ページでは中央寄せ(max-w-5xl mx-auto px-4)や縦余白が
  // <body>/外側divに付いていたブロックがあり、section抽出で脱落する。
  // 不足しているユーティリティを section の class に補完する。
  section = normalizeSectionLayout(section);

  if (needsHeadingRescue.includes(block)) {
    // ローカル <header> 内の h1 テキストのみ抽出し、h2 化してセクション開始タグ直後に挿入。
    // ローカル <header> 自体は出力しない（section 抽出の時点で自然に落ちる）。
    // col-span-full: section 自体が grid の場合（about/works/contact）に
    // h2 が1セル扱いにならず全幅を取るため。非grid では無害。
    const localHeader = body.match(/<header[^>]*>[\s\S]*?<\/header>/);
    const h1Match = localHeader?.[0].match(/<h1[^>]*>([\s\S]*?)<\/h1>/);
    if (!h1Match) fail(`${block}: ローカル <header> 内の <h1> が見つからない`);
    const h2 = `\n<h2 class="col-span-full text-2xl md:text-3xl font-bold mb-4">${h1Match[1].trim()}</h2>`;
    const openTag = section.match(/<section[^>]*>/)![0];
    section = openTag + h2 + section.slice(openTag.length);
  }
  return section;
}));

// footer.html の <footer> のみ採用（各ブロックのローカル footer は section 抽出で除外済み）
const footerBody = bodyPart(await fs('blocks/footer.html').text());
const footerMatch = footerBody.match(/<footer[^>]*>[\s\S]*?<\/footer>/);
if (!footerMatch) fail('footer.html: <footer> が見つからない');

const indexHtml = `<!DOCTYPE html>
<html lang="ja">
<head>${headContent}</head>
<body class="font-sans bg-slate-100 text-slate-900">
${bodyContent.join('\n')}
${footerMatch[0]}
</body>
</html>
`;

await write('index.html', indexHtml);

// 自己検証: CDN script 数 / ナビ対応 id / footer 数
const out = await fs('index.html').text();
const cdnCount = (out.match(/cdn\.tailwindcss\.com/g) ?? []).length;
if (cdnCount !== 1) fail(`検証失敗: Tailwind CDN が ${cdnCount} 箇所（1であるべき）`);
for (const id of ['about', 'skills', 'works', 'contact']) {
  if (!new RegExp(`<section[^>]*id="${id}"`).test(out)) fail(`検証失敗: section id="${id}" が無い`);
}
const footerCount = (out.match(/<footer/g) ?? []).length;
if (footerCount !== 1) fail(`検証失敗: <footer> が ${footerCount} 箇所（1であるべき）`);
console.log(`index.html 生成完了（${out.length} bytes, CDN=1, ids=OK, footer=1）`);
