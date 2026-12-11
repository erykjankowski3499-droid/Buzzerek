#!/usr/bin/env python3
# Buduje questions-polqa.json z plików tools/polqa/*.txt.
# Format linii: kod_kategorii|trudność|pytanie|poprawna|zła1|zła2|zła3
# Pytania, które są już w questions.json (albo powtarzają się), są pomijane.
import os, re, json, glob
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
KN = dict(H='Historia', G='Geografia', S='Sport', M='Mitologia', K='Kultura i sztuka', J='Język polski', T='Święta i tradycje',
          N='Nauka', B='Marki', I='Gry i technologie', R='Różności', C='Kuchnia', F='Film', W='Świat', Z='Zdrowie', P='Popkultura',
          Y='Przyroda', O='Kosmos', L='Polska', A='Bajki i baśnie', E='Rozrywka', U='Znani ludzie', D='Ciało człowieka', V='Wynalazki', Q='Piosenki')
NUM = re.compile(r'^(\d[\d\s.,]*?)\s*(\D.*)?$')
cap = lambda s: s[:1].upper() + s[1:] if s and s[0].isalpha() else s
key = lambda q: re.sub(r'\W', '', q.lower())
seen = {key(x['q']) for x in json.load(open(os.path.join(R, 'questions.json'), encoding='utf-8'))}
out = []
for f in sorted(glob.glob(os.path.join(R, 'tools', 'polqa', '*.txt'))):
    for line in open(f, encoding='utf-8').read().splitlines():
        k, d, qq, *ans = line.split('|')
        if key(qq) in seen: continue
        seen.add(key(qq))
        a = [cap(x) for x in ans]; c = 0
        m = [NUM.match(x.strip()) for x in a]
        if all(m) and len({(x.group(2) or '').strip() for x in m}) == 1:   # liczby z tą samą jednostką: rosnąco
            v = [float(x.group(1).replace(' ', '').replace(',', '.').rstrip('.')) for x in m]
            order = sorted(range(4), key=lambda i: v[i]); a = [a[i] for i in order]; c = order.index(0)
        out.append({'k': KN[k], 'd': int(d), 'q': qq, 'a': a, 'c': c})
with open(os.path.join(R, 'questions-polqa.json'), 'w', encoding='utf-8') as w:
    w.write('[\n' + ',\n'.join(json.dumps(x, ensure_ascii=False) for x in out) + '\n]\n')
print('pytań z PolQA:', len(out))
