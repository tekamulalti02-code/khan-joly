"""Сайтты бір ғана HTML файлға жинайды: python3 mektep-201/build.py ШЫҒЫС.html"""
import pathlib, sys
d = pathlib.Path(__file__).parent
h = (d / 'index.html').read_text('utf-8')
h = h.replace('<link rel="stylesheet" href="style.css">', '<style>\n' + (d / 'style.css').read_text('utf-8') + '</style>')
for f in ('data.js', 'bot.js', 'app.js'):
    h = h.replace(f'<script src="{f}"></script>', '<script>\n' + (d / f).read_text('utf-8') + '</script>')
pathlib.Path(sys.argv[1]).write_text(h, 'utf-8')
