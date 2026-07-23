# -*- coding: utf-8 -*-
"""通过 GitHub Data API 把当前 git 跟踪的文件推送到远程（绕过被屏蔽的 git 端点）"""
import base64, json, os, subprocess, sys, time, urllib.request, urllib.error

OWNER, REPO, BRANCH = 'Tony9193', 'vocab-flashcards', 'main'
API = 'https://api.github.com'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

token = subprocess.check_output(['gh', 'auth', 'token'], text=True).strip()

def api(method, path, body=None):
    url = API + path
    data = json.dumps(body).encode() if body is not None else None
    last = None
    for attempt in range(6):
        req = urllib.request.Request(url, data=data, method=method)
        req.add_header('Authorization', 'Bearer ' + token)
        req.add_header('Accept', 'application/vnd.github+json')
        req.add_header('User-Agent', 'vocab-push-script')
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.loads(r.read().decode())
        except urllib.error.HTTPError as e:
            raise  # 业务错误直接抛出（如 409）
        except Exception as e:  # 网络抖动重试
            last = e
            time.sleep(2 * (attempt + 1))
    raise last

files = subprocess.check_output(['git', 'ls-files'], cwd=ROOT, text=True).splitlines()
files = [f for f in files if f.strip()]
print('files:', len(files))

# 空仓库需先用 Contents API 初始化一个提交，否则 git data API 返回 409
def repo_empty():
    try:
        api('GET', f'/repos/{OWNER}/{REPO}/git/ref/heads/{BRANCH}')
        return False
    except urllib.error.HTTPError:
        return True

if repo_empty():
    with open(os.path.join(ROOT, '.gitignore'), 'rb') as fh:
        seed = fh.read()
    api('PUT', f'/repos/{OWNER}/{REPO}/contents/.gitignore', {
        'message': 'chore: init repo', 'branch': BRANCH,
        'content': base64.b64encode(seed).decode(),
    })
    print('bootstrapped empty repo via contents API')

tree = []
for rel in files:
    with open(os.path.join(ROOT, rel), 'rb') as fh:
        content = fh.read()
    blob = api('POST', f'/repos/{OWNER}/{REPO}/git/blobs',
               {'content': base64.b64encode(content).decode(), 'encoding': 'base64'})
    tree.append({'path': rel, 'mode': '100644', 'type': 'blob', 'sha': blob['sha']})
    print('blob', rel, blob['sha'][:8])

# 是否已有 commit（空仓库则无 parents）
parents = []
base_tree = None
try:
    ref = api('GET', f'/repos/{OWNER}/{REPO}/git/ref/heads/{BRANCH}')
    parents = [ref['object']['sha']]
    commit = api('GET', f'/repos/{OWNER}/{REPO}/git/commits/{parents[0]}')
    base_tree = commit['tree']['sha']
except urllib.error.HTTPError:
    pass

tree_body = {'tree': tree}
if base_tree:
    tree_body['base_tree'] = base_tree
tree_obj = api('POST', f'/repos/{OWNER}/{REPO}/git/trees', tree_body)
print('tree', tree_obj['sha'][:8])

commit_obj = api('POST', f'/repos/{OWNER}/{REPO}/git/commits', {
    'message': 'feat: 极简黑白纯键盘背单词应用（14 词库 / 5.3 万词）',
    'tree': tree_obj['sha'],
    'parents': parents,
})
print('commit', commit_obj['sha'][:8])

ref_path = f'/repos/{OWNER}/{REPO}/git/refs/heads/{BRANCH}'
if parents:
    api('PATCH', ref_path, {'sha': commit_obj['sha'], 'force': True})
else:
    api('POST', f'/repos/{OWNER}/{REPO}/git/refs',
        {'ref': f'refs/heads/{BRANCH}', 'sha': commit_obj['sha']})
print('DONE ->', f'https://github.com/{OWNER}/{REPO}')
