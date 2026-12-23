#!/usr/bin/env python3
"""Собирает пакет сайта из коммита: python3 tools/build-release.py <коммит> <каталог>

В каталоге появятся site.tar.gz, manifest.json и release.json: их прикладывают к релизу GitHub,
а сервер забирает и публикует. Файлы берутся из `git archive`, а не из рабочей копии.
"""
import hashlib, io, json, pathlib, re, subprocess, sys, tarfile

# Файлы, которые index.html не подключает напрямую, но сайт обязан отдавать.
EXTRA = {'index.html', 'robots.txt', 'favicon.ico', 'config.json'}
# Файлы верхнего уровня, которые на сервер не попадают никогда.
PRIVATE = {'.gitattributes', '.gitignore', 'README.md', 'config.schema.json', 'dev-server.js', 'package.json'}


def git(*args):
    return subprocess.run(['git', '-c', 'core.autocrlf=false', *args], check=True, stdout=subprocess.PIPE).stdout


def fail(message):
    sys.exit('ОШИБКА: ' + message)


def public_files(blobs, version):
    html = blobs['index.html'].decode('utf-8')
    names, tags = set(), set()
    for ref in re.findall(r'(?:src|href)="([^"#]+)"', html):
        if re.match(r'[a-z]+:', ref):
            continue
        path, _, query = ref.partition('?')
        names.add(path)
        if path.endswith(('.js', '.css')):
            tags.add(query)
    if tags != {'v=' + version}:
        fail(f'метки кэша в index.html {sorted(tags)} не равны v={version}; поднимите ?v= и version')

    top = {n for n in blobs if '/' not in n}
    configs = set(re.findall(r"configFile: '([^']+)'", blobs.get('editions.js', b'').decode('utf-8')))
    fonts = {u for n in names if n.endswith('.css')
             for u in re.findall(r'''url\(['"]?([A-Za-z0-9_-]+\.woff2)''', blobs.get(n, b'').decode('utf-8'))}
    licences = {n for n in top if re.fullmatch(r'OFL-[A-Za-z0-9_-]+\.txt', n)}
    public = names | EXTRA | configs | fonts | licences
    if public - top:
        fail(f'нет файлов, на которые ссылается сайт: {sorted(public - top)}')
    if top - public - PRIVATE:
        fail(f'новые файлы верхнего уровня не подключены и не помечены приватными: {sorted(top - public - PRIVATE)}')
    if any(not re.fullmatch(r'[A-Za-z0-9._-]+', n) for n in public):
        fail(f'недопустимое имя публичного файла: {sorted(public)}')
    images = {n for n in blobs if re.fullmatch(r'img/[A-Za-z0-9_-]+\.png', n)}
    stray = {n for n in blobs if n.startswith('img/')} - images
    if stray:
        fail(f'в img/ есть файлы, которые сервер не отдаст: {sorted(stray)}')

    for n in sorted(p for p in public if p.endswith('.js')):
        code = blobs[n].decode('utf-8')
        if configs:
            code = code.replace('fetch(edition.configFile,', "fetch('config.json',")  # адреса уже в public
        targets = set(re.findall(r'''(?:fetch|import)\(\s*['"`]\.?/?([^'"`?]+)''', code))
        literal = len(re.findall(r'''(?:fetch|import)\(\s*['"`]''', code))
        if code.count('fetch(') + code.count('import(') != literal or targets - public:
            fail(f'{n} загружает файлы вне списка или по вычисляемому адресу: {sorted(targets - public)}')
    return sorted(public | images)


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    sha = git('rev-parse', '--verify', sys.argv[1] + '^{commit}').decode().strip()
    # Время коммита: сервер строит из него ETag и Last-Modified.
    mtime = int(git('show', '-s', '--format=%ct', sha))
    with tarfile.open(fileobj=io.BytesIO(git('archive', '--format=tar', sha))) as archive:
        blobs = {m.name: archive.extractfile(m).read() for m in archive.getmembers() if m.isfile()}
    version = json.loads(blobs['package.json'])['version']
    if not re.fullmatch(r'[0-9]{1,4}(\.[0-9]{1,4}){2}', version):
        fail(f'версия {version!r} не вида 3.8.2')
    files = public_files(blobs, version)

    out = pathlib.Path(sys.argv[2])
    out.mkdir(parents=True)
    with tarfile.open(out / 'site.tar.gz', 'w:gz', format=tarfile.PAX_FORMAT) as archive:
        for n in files:
            info = tarfile.TarInfo(n)
            info.size, info.mode, info.mtime = len(blobs[n]), 0o644, mtime
            archive.addfile(info, io.BytesIO(blobs[n]))
    manifest = {n: hashlib.sha256(blobs[n]).hexdigest() for n in files}
    release = {'release': f'{version}-{sha[:7]}', 'version': version, 'commit': sha, 'files': len(files)}
    for name, data in (('manifest.json', manifest), ('release.json', release)):
        (out / name).write_text(json.dumps(data, indent=2) + '\n', encoding='utf-8', newline='\n')
    print(f"{release['release']}: {len(files)} файлов")


if __name__ == '__main__':
    main()
