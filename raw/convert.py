# -*- coding: utf-8 -*-
"""将 qwerty-learner 开源雅思词库转换为本应用的 data 格式"""
import json, re

def load(f):
    return json.load(open(f, encoding='utf-8'))

def clean_phone(p):
    if not p: return ''
    p = p.strip().strip('/').strip()
    # 丢弃明显不是音标的（纯英文字母且等于单词本身的情况在调用处处理）
    return p

POS_SPLIT = re.compile(r'(?<=[^\s.a-zA-Z])\s*(?=(?:n|v|vt|vi|a|ad|adj|adv|prep|conj|pron|art|num|aux|int|abbr|link-v)\s*[\.．])')

def norm_trans(trans):
    out = []
    for t in trans:
        if not t: continue
        t = re.sub(r'\s+', ' ', t.strip())
        # 将 "a. xxx n. yyy" 这类多词性合并行拆开
        for seg in POS_SPLIT.split(t):
            seg = seg.strip(' ;；')
            if seg: out.append(seg)
    return out

full = load('IELTS_disorder.json')
core = load('IELTS_3_T.json')
tingli = load('IELTS_tingli.json')

# 完整版词库 lookup（带词性）
lookup = {}
for e in full:
    w = e['name'].strip()
    if w and w not in lookup:
        lookup[w] = e

def make_entry(e, prefer_lookup=True):
    w = e['name'].strip()
    src = lookup.get(w) if prefer_lookup else None
    trans = norm_trans((src or e).get('trans') or [])
    if not trans:
        trans = norm_trans(e.get('trans') or [])
    uk = clean_phone(e.get('ukphone') or (src.get('ukphone') if src else ''))
    if not uk or uk.lower() == w.lower():
        uk = clean_phone((src or {}).get('ukphone', ''))
    if uk.lower() == w.lower(): uk = ''
    return {'w': w, 'p': uk, 'd': trans}

def build(entries, prefer_lookup=True):
    seen, out = set(), []
    for e in entries:
        w = e['name'].strip()
        if not w or w.lower() in seen: continue
        ent = make_entry(e, prefer_lookup)
        if not ent['d']: continue
        seen.add(w.lower())
        out.append(ent)
    return out

core_out = build(core, prefer_lookup=True)
full_out = build(full, prefer_lookup=False)
tingli_out = build(tingli, prefer_lookup=False)

# 核心库有多少词补上了词性
pos_re = re.compile(r'^(n|v|vt|vi|adj|adv|prep|conj|pron|art|num|aux|int|abbr)\s*[\.．]', re.I)
withpos = sum(1 for e in core_out if any(pos_re.match(d) for d in e['d']))
print(f'core: {len(core_out)} 词，带词性 {withpos}')
print(f'full: {len(full_out)} 词')
print(f'tingli: {len(tingli_out)} 条')

def dump(varname, meta, data, path):
    with open(path, 'w', encoding='utf-8') as f:
        f.write('window.DICT_REGISTRY = window.DICT_REGISTRY || {};\n')
        f.write(f'window.DICT_REGISTRY[{json.dumps(varname)}] = {{meta: {json.dumps(meta, ensure_ascii=False)}, words: ')
        f.write(json.dumps(data, ensure_ascii=False, separators=(',', ':')))
        f.write('};\n')

dump('core', {'id':'core','name':'雅思核心词汇','count':len(core_out),'cat':'出国考试'}, core_out, '../js/dict-core.js')
dump('full', {'id':'full','name':'雅思完整词库','count':len(full_out),'cat':'出国考试'}, full_out, '../js/dict-full.js')
dump('listening', {'id':'listening','name':'雅思听力场景','count':len(tingli_out),'cat':'出国考试'}, tingli_out, '../js/dict-listening.js')
print('done')
