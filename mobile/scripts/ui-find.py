"""Prints "x y" for the last element of a uiautomator dump whose text or label contains the given text.
Without a text, lists everything written on the screen."""
import re
import sys
import xml.etree.ElementTree as ET

path, *rest = sys.argv[1:]
try:
    nodes = list(ET.parse(path).iter('node'))
except ET.ParseError:
    sys.exit(1)
if not rest:
    print('\n'.join(filter(None, (n.get('text') or n.get('content-desc') for n in nodes))))
    sys.exit()
wanted = rest[0]
found = [n for n in nodes if wanted in n.get('text', '') or wanted in n.get('content-desc', '')]
# A label sits above its field, so a field with that label is preferred.
fields = [n for n in found if n.get('class', '').endswith('EditText')]
if not found:
    sys.exit(1)
x1, y1, x2, y2 = map(int, re.findall(r'-?\d+', (fields or found)[-1].get('bounds')))
print((x1 + x2) // 2, (y1 + y2) // 2)
