"""Export the original builder's roster and import panel from an integrated HTML."""
import argparse
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def section(source, first, following):
    start = source.index(first)
    return source[start:source.index(following, start)]


def build(path):
    source = path.read_text(encoding='utf-8-sig')
    worker = section(source, '<script type="text/plain" id="portraitWorker">', '</script>') + '</script>'
    stats = section(source, 'const CH_STAT =', '// ── 캐릭터 탭:')
    rows = section(source, "const ownModal = $('ownModal')", 'function ownOpen(')
    rows = rows.replace('charSync();', '').replace(
        "  if (e.target === ownModal || e.target.closest('[data-ownclose]')) return ownClose();", '')
    panel = section(source, '// 2026-11-28  보유 캐릭터 창의 AE Check', '\n})();') + '\n})();'
    panel = panel.replace('charSync();', '')
    template = (ROOT / 'builder/roster.html').read_text(encoding='utf8')
    parts = {
        '@@STYLE@@': (ROOT/'builder/panel.css').read_text(encoding='utf8'),
        '@@PANEL@@': (ROOT/'builder/panel.html').read_text(encoding='utf8'),
        '@@DB@@': (ROOT/'data/builder-characters.json').read_text(encoding='utf8'),
        '@@WORKER@@': worker,
        '@@LOGIC@@': '\n'.join([stats, rows, panel, 'ownRender();']),
    }
    for token, value in parts.items():
        if template.count(token) != 1:
            raise ValueError(token)
        template = template.replace(token, value)
    (ROOT/'builder.html').write_text(template, encoding='utf8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('integrated_builder', type=Path)
    build(parser.parse_args().integrated_builder)
