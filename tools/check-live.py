#!/usr/bin/env python3
"""Ждёт, пока сайт отдаст файлы релиза: python3 tools/check-live.py <каталог пакета> <адрес> [минут]"""
import concurrent.futures, hashlib, http.client, json, pathlib, sys, time, urllib.request


def differs(base, name, digest, tag):
    try:
        with urllib.request.urlopen(f'{base}/{name}?release={tag}', timeout=20) as response:
            return hashlib.sha256(response.read()).hexdigest() != digest
    except (OSError, http.client.HTTPException) as error:
        print(f'{name}: {error}')
        return True


def main():
    package, base, minutes = pathlib.Path(sys.argv[1]), sys.argv[2].rstrip('/'), float(sys.argv[3]) if len(sys.argv) > 3 else 10
    manifest = json.loads((package / 'manifest.json').read_text(encoding='utf-8'))
    release = json.loads((package / 'release.json').read_text(encoding='utf-8'))['release']
    deadline = time.monotonic() + minutes * 60
    while differs(base, 'index.html', manifest['index.html'], release):
        if time.monotonic() > deadline:
            sys.exit(f'Релиз {release} не появился на сайте за {minutes:g} мин. Прежняя версия продолжает работать; причина — в журнале сервера.')
        time.sleep(15)
    # Домашний канал: отдельные соединения обрываются, поэтому несовпавшие файлы проверяются снова.
    bad = list(manifest)
    for attempt in range(5):
        time.sleep(attempt * 5)
        with concurrent.futures.ThreadPoolExecutor(2) as pool:
            wrong = list(pool.map(lambda name: differs(base, name, manifest[name], release), bad))
        bad = [name for name, differ in zip(bad, wrong) if differ]
        if not bad:
            break
    if bad:
        sys.exit(f'Файлы не совпали или не открылись за 5 попыток: {bad}')
    print(f'Релиз {release} на сайте, {len(manifest)} файлов совпали.')


if __name__ == '__main__':
    main()
