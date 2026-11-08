# Builds ../index.html (prototype page) and ../simulation.html from the source files in this folder.
# Run from anywhere:  python3 src/build.py
import pathlib
src = pathlib.Path(__file__).resolve().parent
root = src.parent

html = (src/'app.html').read_text()
eng = (src/'engine.js').read_text()
app = (src/'world.js').read_text() + '\n' + (src/'avatars.js').read_text() + '\n' + (src/'ui.js').read_text()
assert '/*__ENGINE__*/' in html and '/*__APP__*/' in html
sim = html.replace('/*__ENGINE__*/', eng).replace('/*__APP__*/', app)
(root/'simulation.html').write_text(sim)
print('built simulation.html,', len(sim), 'bytes')

home = (src/'home.html').read_text()
assert '/*__PRODUCT__*/' in home
page = home.replace('/*__PRODUCT__*/', (src/'product.js').read_text())
(root/'index.html').write_text(page)
print('built index.html,', len(page), 'bytes')
