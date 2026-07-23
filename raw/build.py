# -*- coding: utf-8 -*-
"""通用词库构建：读取 qwerty-learner 原始 JSON，转换为本应用格式并按分类输出"""
import json, re, os

# id, 源文件, 显示名, 分类
DICTS = [
    # 已有雅思三个（core/full/listening）单独由旧脚本产出，这里补一个雅思核心别名不重复
    ('cet4',    'CET4_T.json',        'CET-4 四级',       '国内考试'),
    ('cet6',    'CET6_T.json',        'CET-6 六级',       '国内考试'),
    ('kaoyan',  'KaoYan_3_T.json',    '考研英语',         '国内考试'),
    ('level4',  'Level4luan_2_T.json','专业四级',         '国内考试'),
    ('gaokao',  'GaoKao_3500.json',   '高考 3500',        '国内考试'),
    ('toefl',   'TOEFL_3_T.json',     'TOEFL 托福',       '出国考试'),
    ('gre',     'GRE_3_T.json',       'GRE',             '出国考试'),
    ('gmat',    'GMAT_3_T.json',      'GMAT',            '出国考试'),
    ('sat',     'SAT_3_T.json',       'SAT',             '出国考试'),
    ('bec',     'BEC_3_T.json',       'BEC 商务英语',      '通用与专业'),
    ('it',      'itVocabulary.json',  '计算机专业英语',    '通用与专业'),
]

POS_SPLIT = re.compile(r'(?<=[^\s.a-zA-Z])\s*(?=(?:n|v|vt|vi|a|ad|adj|adv|prep|conj|pron|art|num|aux|int|abbr|link-v)\s*[\.．])')

def norm_trans(trans):
    out = []
    for t in (trans or []):
        if not t: continue
        t = re.sub(r'\s+', ' ', str(t).strip())
        for seg in POS_SPLIT.split(t):
            seg = seg.strip(' ;；')
            if seg: out.append(seg)
    return out

def clean_phone(p, word):
    if not p: return ''
    p = str(p).strip().strip('/').strip()
    if p.lower() == word.lower(): return ''
    return p

def build(src):
    data = json.load(open(src, encoding='utf-8'))
    seen, out = set(), []
    for e in data:
        w = (e.get('name') or '').strip()
        if not w or w.lower() in seen: continue
        d = norm_trans(e.get('trans'))
        if not d: continue
        seen.add(w.lower())
        out.append({'w': w, 'p': clean_phone(e.get('ukphone') or e.get('usphone'), w), 'd': d})
    return out

def dump(did, meta, data):
    path = f'../js/dict-{did}.js'
    with open(path, 'w', encoding='utf-8') as f:
        f.write('window.DICT_REGISTRY = window.DICT_REGISTRY || {};\n')
        f.write(f'window.DICT_REGISTRY[{json.dumps(did)}] = {{meta: {json.dumps(meta, ensure_ascii=False)}, words: ')
        f.write(json.dumps(data, ensure_ascii=False, separators=(',', ':')))
        f.write('};\n')
    return path

manifest = []
for did, src, name, cat in DICTS:
    words = build(src)
    meta = {'id': did, 'name': name, 'count': len(words), 'cat': cat}
    p = dump(did, meta, words)
    manifest.append((did, name, cat, len(words)))
    print(f'{did:8} {len(words):6}  {name}')

# 打印一份可粘贴到 app.js 的顺序
print('\n--- ids ---')
print([m[0] for m in manifest])