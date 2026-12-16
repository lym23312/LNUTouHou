import io
import sys
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._c_m_a_p import CmapSubtable

font = TTFont(sys.argv[1], recalcTimestamp=False)
gbk = font['cmap'].getcmap(3, 3)
unicode_table = CmapSubtable.newSubtable(4)
unicode_table.platformID, unicode_table.platEncID, unicode_table.language = 3, 1, 0
unicode_table.cmap = {}
for code, glyph in gbk.cmap.items():
    try:
        character = code.to_bytes(1 if code <= 255 else 2, 'big').decode('gbk')
    except UnicodeDecodeError:
        continue
    if len(character) == 1:
        unicode_table.cmap[ord(character)] = glyph
font['cmap'].tables = [unicode_table]
font.flavor = 'woff'
stream = io.BytesIO()
font.save(stream)
sys.stdout.buffer.write(stream.getvalue())
