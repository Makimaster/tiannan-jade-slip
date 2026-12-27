"""
Build Cang Jing Ge knowledge base (V7 - Pure NCX EPUB extraction + Anime dual-source support)

Features:
  - Extracts clean novel text directly from EPUB OEBPS/toc.ncx volume hierarchy:
      * mortal  : 卷一 七玄门风云 ~ 卷七 纵横人界
      * spirit  : 卷八 初入灵界 ~ 卷十一 真仙降世
      * immortal: 仙界篇 卷一 风起灵寰 ~ 卷五 大道归一
    Zero commentary, zero handbook/review pollution.
  - Supports fusing optional anime episode catalog (.json), anime notes (.jsonl),
    and cleaned subtitles (.jsonl) tagged as `src: "anime"`.

Usage:
  python scripts/build_kb.py --epub path/to/book.epub
  python scripts/build_kb.py --epub path/to/book.epub \\
                             --anime-catalog path/to/episodes.json \\
                             --anime-notes path/to/anime_notes.jsonl \\
                             --subtitles path/to/subtitles.jsonl
"""
from __future__ import annotations

import argparse
import gzip
import html as html_mod
import json
import os
import re
import sys
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

CHUNK_SIZE = 500

# Exact volume titles inside OEBPS/toc.ncx
NOVEL_VOLUMES: dict[str, tuple[str, str]] = {
    '第一卷 七玄门风云': ('mortal', ''),
    '第二卷 初踏修仙路': ('mortal', ''),
    '第三卷 魔道入侵': ('mortal', ''),
    '第四卷 风起海外': ('mortal', ''),
    '第五卷 名震一方': ('mortal', ''),
    '第六卷 通天灵宝': ('mortal', ''),
    '第七卷 纵横人界': ('mortal', ''),
    '第八卷 初入灵界': ('spirit', ''),
    '第九卷 灵界百族': ('spirit', ''),
    '第十卷 魔界之战': ('spirit', ''),
    '第十一卷 真仙降世': ('spirit', ''),
    '第一卷 风起灵寰': ('immortal', '仙界 '),
    '第二卷 重回仙界': ('immortal', '仙界 '),
    '第三卷 时空迷踪': ('immortal', '仙界 '),
    '第四卷 大罗之争': ('immortal', '仙界 '),
    '第五卷 大道归一': ('immortal', '仙界 '),
}

BLOCK_TAGS_RE = re.compile(
    r'</?(?:p|div|h[1-6]|li|tr|table|blockquote|section|hr)[^>]*>|<br\s*/?>',
    re.IGNORECASE,
)
SCRIPT_STYLE_RE = re.compile(r'<(?:script|style)[^>]*>.*?</(?:script|style)>', re.DOTALL | re.IGNORECASE)
ALL_TAGS_RE = re.compile(r'<[^>]+>')
CJK_RE = re.compile(r'[\u4e00-\u9fff]')


def char_set(text: str) -> str:
    return ''.join(sorted(set(CJK_RE.findall(text))))


def tokenize_count(text: str) -> int:
    n = len(CJK_RE.findall(text))
    return (n - 1) + n if n > 1 else n


def html_to_clean_text(raw_html: str) -> str:
    body_m = re.search(r'<body[^>]*>(.*?)</body>', raw_html, re.DOTALL | re.IGNORECASE)
    fragment = body_m.group(1) if body_m else raw_html
    text = SCRIPT_STYLE_RE.sub('', fragment)
    text = BLOCK_TAGS_RE.sub('\n', text)
    text = ALL_TAGS_RE.sub('', text)
    text = html_mod.unescape(text).replace('\u00a0', ' ').replace('\u3000', ' ')

    lines: list[str] = []
    prev_empty = False
    for raw_line in text.splitlines():
        line = re.sub(r'\s+', ' ', raw_line).strip()
        if not line:
            if not prev_empty and lines:
                lines.append('')
                prev_empty = True
        else:
            lines.append(line)
            prev_empty = False
    return '\n'.join(lines).strip()


def split_into_chunks(
    title: str,
    arc: str,
    src: str,
    content: str,
    start_id: int,
    chunk_size: int = CHUNK_SIZE,
) -> tuple[list[dict], int]:
    paragraphs = [p.strip() for p in re.split(r'\n+', content) if p.strip()]
    if not paragraphs:
        return [], 0

    chunks: list[dict] = []
    total_tc = 0
    chunk_id = start_id
    current = ''

    def flush(buf: str) -> None:
        nonlocal chunk_id, total_tc
        body = buf.strip()
        if not body:
            return
        full_text = f'[{title}] {body}'
        tc = tokenize_count(full_text)
        chunks.append({
            'id': chunk_id,
            'chapter': title,
            'arc': arc,
            'src': src,
            'text': full_text,
            'tc': tc,
            'cs': char_set(full_text),
        })
        total_tc += tc
        chunk_id += 1

    for para in paragraphs:
        if len(current) + len(para) + 1 <= chunk_size:
            current = f'{current}\n{para}' if current else para
        else:
            if current:
                flush(current)
            if len(para) > chunk_size * 1.4:
                sentences = re.split(r'(?<=[。！？!?])', para)
                sub = ''
                for s in sentences:
                    if len(sub) + len(s) <= chunk_size:
                        sub += s
                    else:
                        if sub:
                            flush(sub)
                        sub = s
                current = sub
            else:
                current = para

    if current:
        flush(current)

    return chunks, total_tc


def extract_novel_from_epub(epub_path: Path, start_id: int = 0) -> tuple[list[dict], int, dict[str, int]]:
    chunks: list[dict] = []
    total_tc = 0
    chapter_counts = {'mortal': 0, 'spirit': 0, 'immortal': 0}

    with zipfile.ZipFile(epub_path) as z:
        ncx_raw = z.read('OEBPS/toc.ncx').decode('utf-8', errors='replace')
        root = ET.fromstring(ncx_raw)
        ns = {'n': 'http://www.daisy.org/z3986/2005/ncx/'}
        nav_map = root.find('n:navMap', ns)
        if nav_map is None:
            raise RuntimeError('Invalid EPUB: missing navMap in OEBPS/toc.ncx')

        for vol_np in nav_map.findall('n:navPoint', ns):
            label_el = vol_np.find('n:navLabel/n:text', ns)
            vol_title = (label_el.text or '').strip() if label_el is not None else ''
            if vol_title not in NOVEL_VOLUMES:
                continue

            src_code, prefix = NOVEL_VOLUMES[vol_title]
            for ch_np in vol_np.findall('n:navPoint', ns):
                ch_label = ch_np.find('n:navLabel/n:text', ns)
                ch_content = ch_np.find('n:content', ns)
                if ch_label is None or ch_content is None:
                    continue
                raw_ch_title = (ch_label.text or '').strip()
                href = ch_content.attrib.get('src', '').split('#')[0]
                if not href:
                    continue

                raw_html = z.read('OEBPS/' + href).decode('utf-8', errors='replace')
                body = html_to_clean_text(raw_html)
                if not body:
                    continue

                lines = body.splitlines()
                if lines and raw_ch_title and lines[0].replace(' ', '') == raw_ch_title.replace(' ', ''):
                    body = '\n'.join(lines[1:]).strip()
                if not body:
                    continue

                full_title = f'{prefix}{raw_ch_title}' if prefix and not raw_ch_title.startswith(prefix) else raw_ch_title
                ch_chunks, ch_tc = split_into_chunks(
                    title=full_title,
                    arc=vol_title,
                    src=src_code,
                    content=body,
                    start_id=start_id + len(chunks),
                )
                chunks.extend(ch_chunks)
                total_tc += ch_tc
                chapter_counts[src_code] += 1

    return chunks, total_tc, chapter_counts


def load_anime_chunks(
    start_id: int,
    notes_path: Path | None = None,
    subtitles_path: Path | None = None,
    catalog_path: Path | None = None,
) -> tuple[list[dict], int]:
    chunks: list[dict] = []
    total_tc = 0

    # 1. Optional structured anime notes (.jsonl: {"chapter", "arc", "text"})
    if notes_path and notes_path.exists():
        for line in notes_path.read_text(encoding='utf-8').splitlines():
            line = line.strip()
            if not line:
                continue
            item = json.loads(line)
            title = item.get('chapter') or item.get('title') or '动画设定'
            arc = item.get('arc') or '动画正片'
            text = item.get('text', '').strip()
            if not text:
                continue
            sub_chunks, sub_tc = split_into_chunks(
                title=title,
                arc=arc,
                src='anime',
                content=text,
                start_id=start_id + len(chunks),
            )
            chunks.extend(sub_chunks)
            total_tc += sub_tc

    # 2. Optional cleaned subtitles (.jsonl file or directory of .jsonl files)
    if subtitles_path and subtitles_path.exists():
        jsonl_files: list[Path] = []
        if subtitles_path.is_file() and subtitles_path.suffix == '.jsonl':
            jsonl_files = [subtitles_path]
        elif subtitles_path.is_dir():
            jsonl_files = sorted(subtitles_path.glob('*.jsonl'))

        for jf in jsonl_files:
            for line in jf.read_text(encoding='utf-8').splitlines():
                line = line.strip()
                if not line:
                    continue
                item = json.loads(line)
                title = item.get('chapter') or f"动画 第{item.get('ep', '?')}集"
                arc = item.get('arc') or '动画字幕'
                text = item.get('text', '').strip()
                if not text:
                    continue
                sub_chunks, sub_tc = split_into_chunks(
                    title=title,
                    arc=arc,
                    src='anime',
                    content=text,
                    start_id=start_id + len(chunks),
                )
                chunks.extend(sub_chunks)
                total_tc += sub_tc

    # 3. Optional episode catalog (.json: {"episodes": [{"ep", "arc", "title"}]})
    if catalog_path and catalog_path.exists():
        cat = json.loads(catalog_path.read_text(encoding='utf-8'))
        episodes = cat.get('episodes', [])
        arc_groups: dict[str, list[dict]] = {}
        for ep in episodes:
            arc_name = ep.get('arc') or '动画正片'
            arc_groups.setdefault(arc_name, []).append(ep)

        for arc_name, eps in arc_groups.items():
            first_ep = eps[0]['ep']
            last_ep = eps[-1]['ep']
            ep_lines = [f"第{e['ep']}集 {e['title']}" for e in eps]
            summary = (
                f"《凡人修仙传》动画篇章「{arc_name}」（第{first_ep}集至第{last_ep}集，共{len(eps)}集）。"
                f"包含剧集：{'、'.join(ep_lines)}。"
            )
            sub_chunks, sub_tc = split_into_chunks(
                title=f"动画剧集目录 · {arc_name}（EP {first_ep}-{last_ep}）",
                arc=arc_name,
                src='anime',
                content=summary,
                start_id=start_id + len(chunks),
                chunk_size=800,
            )
            chunks.extend(sub_chunks)
            total_tc += sub_tc

    return chunks, total_tc


def main() -> None:
    project_root = Path(__file__).resolve().parent.parent

    parser = argparse.ArgumentParser(description='Build Cang Jing Ge V7 Knowledge Base')
    parser.add_argument('--epub', type=Path, required=True, help='Path to source EPUB file')
    parser.add_argument('--anime-catalog', type=Path, default=None, help='Optional episode catalog JSON')
    parser.add_argument('--anime-notes', type=Path, default=None, help='Optional structured anime notes JSONL')
    parser.add_argument('--subtitles', type=Path, default=None, help='Optional cleaned subtitles JSONL or directory')
    parser.add_argument(
        '--output',
        type=Path,
        default=project_root / 'public' / 'knowledge' / 'knowledge-base.json.gz',
        help='Output .json.gz path (default: public/knowledge/knowledge-base.json.gz)',
    )
    args = parser.parse_args()

    if not args.epub.exists():
        print(f'[Error] EPUB not found: {args.epub}', file=sys.stderr)
        sys.exit(1)

    print(f'[KB V7] Reading EPUB: {args.epub.name}')
    anime_chunks, anime_tc = load_anime_chunks(
        start_id=0,
        notes_path=args.anime_notes,
        subtitles_path=args.subtitles,
        catalog_path=args.anime_catalog,
    )
    print(f'[KB V7] Anime chunks loaded: {len(anime_chunks)}')

    novel_chunks, novel_tc, chapter_counts = extract_novel_from_epub(
        epub_path=args.epub,
        start_id=len(anime_chunks),
    )
    print(
        f'[KB V7] Pure novel chapters extracted: '
        f"mortal={chapter_counts['mortal']}, spirit={chapter_counts['spirit']}, immortal={chapter_counts['immortal']} "
        f'(total {sum(chapter_counts.values())} chapters -> {len(novel_chunks)} chunks)'
    )

    all_chunks = anime_chunks + novel_chunks
    total_docs = len(all_chunks)
    total_tc = anime_tc + novel_tc
    avg_tc = round(total_tc / total_docs, 1) if total_docs else 0.0

    source_counts = {'anime': 0, 'mortal': 0, 'spirit': 0, 'immortal': 0}
    for c in all_chunks:
        source_counts[c['src']] = source_counts.get(c['src'], 0) + 1

    kb = {
        'version': 7,
        'total_docs': total_docs,
        'avg_tc': avg_tc,
        'sources': source_counts,
        'chunks': all_chunks,
    }

    args.output.parent.mkdir(parents=True, exist_ok=True)
    kb_json = json.dumps(kb, ensure_ascii=False, separators=(',', ':'))
    with gzip.open(args.output, 'wt', encoding='utf-8', compresslevel=6) as f:
        f.write(kb_json)

    raw_mb = len(kb_json.encode('utf-8')) / 1024 / 1024
    gz_mb = os.path.getsize(args.output) / 1024 / 1024
    print(f'[KB V7] Saved to {args.output}')
    print(f'        Raw: {raw_mb:.2f} MB -> Gzip: {gz_mb:.2f} MB')
    print(f'        Sources: {source_counts}')


if __name__ == '__main__':
    main()
