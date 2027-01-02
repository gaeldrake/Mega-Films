#!/usr/bin/env python3
"""Sonde HTTP pour le prototype TGDrive — bibliothèque standard uniquement.

Mesure ce qui est mesurable côté HTTP après un envoi manuel dans l'UI TGDrive :
- health          : l'app répond-elle, en combien de ms ?
- stream          : lecture par plages (début, avance rapide au milieu/fin,
                    intégrité des segments relus), reprise par offset
                    (téléchargement interrompu puis repris, octets vérifiés),
                    et N lectures simultanées sur des segments distincts.

L'URL complète à sonder est celle de lecture/streaming vue dans le navigateur
TGDrive (bouton de lecture / onglet Réseau des DevTools, endpoint « /stream »)
ou un lien de partage en lecture seule. Aucun secret dans ce script :
l'éventuel cookie de session est passé en argument --cookie NOM=VALEUR.

Exemples :
  python3 scripts/probe.py health --base http://127.0.0.1:18000
  python3 scripts/probe.py stream --url "http://127.0.0.1:18000/stream?..." \
      --cookie session=... --concurrent 5
"""

import argparse
import hashlib
import json
import sys
import threading
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def fetch(url, cookie_header=None, range_header=None, timeout=120):
    """GET avec Range optionnel ; retourne mesures + corps (segments tests petits)."""
    headers = {'User-Agent': 'tgdrive-prototype-probe/1.0'}
    if range_header:
        headers['Range'] = range_header
    if cookie_header:
        headers['Cookie'] = cookie_header
    req = urllib.request.Request(url, headers=headers)
    started = time.perf_counter()
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            first_byte_at = None
            chunks = []
            while True:
                chunk = resp.read(256 * 1024)
                if not chunk:
                    break
                if first_byte_at is None:
                    first_byte_at = time.perf_counter()
                chunks.append(chunk)
            data = b''.join(chunks)
            total_ms = (time.perf_counter() - started) * 1000
            return {
                'status': resp.status,
                'content_range': resp.headers.get('Content-Range'),
                'accept_ranges': resp.headers.get('Accept-Ranges'),
                'content_type': resp.headers.get('Content-Type'),
                'bytes_received': len(data),
                'ttfb_ms': round((first_byte_at - started) * 1000, 1) if first_byte_at else None,
                'total_ms': round(total_ms, 1),
                'mbps': round(len(data) / max(total_ms, 1) * 1000 / 1_000_000, 3),
                'sha256': hashlib.sha256(data).hexdigest(),
                '_data': data,
            }
    except urllib.error.HTTPError as exc:
        body = exc.read()[:4096] if hasattr(exc, 'read') else b''
        total_ms = (time.perf_counter() - started) * 1000
        return {
            'status': exc.code,
            'content_range': exc.headers.get('Content-Range') if exc.headers else None,
            'bytes_received': len(body),
            'total_ms': round(total_ms, 1),
            'error': body.decode('utf-8', 'replace')[:500],
        }
    except Exception as exc:  # réseau, timeout…
        total_ms = (time.perf_counter() - started) * 1000
        return {
            'status': None,
            'bytes_received': 0,
            'total_ms': round(total_ms, 1),
            'error': f'{type(exc).__name__}: {exc}',
        }


def parse_range_total(content_range):
    """Extrait la taille totale depuis « bytes 0-0/12345 » (ou '*' → None)."""
    if not content_range or '/' not in content_range:
        return None
    tail = content_range.rsplit('/', 1)[-1].strip()
    return int(tail) if tail.isdigit() else None


def public(result):
    return {k: v for k, v in result.items() if not k.startswith('_')}


def save_report(name, report):
    out_dir = ROOT / 'results'
    out_dir.mkdir(exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')
    path = out_dir / f'{name}-{stamp}.json'
    path.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding='utf-8')
    print(f'Rapport : {path}')
    return path


def cmd_health(args):
    cookie = '; '.join(args.cookie) if args.cookie else None
    result = fetch(args.base.rstrip('/') + '/', cookie_header=cookie, timeout=30)
    report = {'mode': 'health', 'base': args.base, 'at': datetime.now(timezone.utc).isoformat(),
              'result': public(result)}
    print(json.dumps(report['result'], indent=2, ensure_ascii=False))
    save_report('health', report)
    return 0 if result.get('status') == 200 else 1


def cmd_stream(args):
    cookie = '; '.join(args.cookie) if args.cookie else None
    url = args.url
    seg = int(args.segment_mb * 1024 * 1024)
    report = {'mode': 'stream', 'at': datetime.now(timezone.utc).isoformat(),
              'segment_bytes': seg, 'concurrent': args.concurrent, 'steps': {}}
    steps = report['steps']

    probe = fetch(url, cookie, 'bytes=0-0')
    steps['probe_first_byte'] = public(probe)
    total = parse_range_total(probe.get('content_range'))
    report['total_size_bytes'] = total
    if total is None:
        print('ERREUR : pas de Content-Range/total lisible — le serveur ne sert pas de Range exploitable.')
        save_report('stream', report)
        return 1
    seg = min(seg, total)
    print(f'Taille totale annoncée : {total} octets ; segments de test : {seg} octets')

    def ranged(start, length=seg):
        end = min(start + length - 1, total - 1)
        return fetch(url, cookie, f'bytes={start}-{end}')

    seg0 = ranged(0)
    steps['segment_start'] = public(seg0)

    mid = max(0, (total - seg) // 2)
    mid1 = ranged(mid)
    mid2 = ranged(mid)
    steps['seek_middle_1'] = public(mid1)
    steps['seek_middle_2'] = public(mid2)
    steps['seek_middle_integrity'] = mid1.get('sha256') == mid2.get('sha256') and mid1.get('_data') == mid2.get('_data')

    tail = ranged(total - seg)
    steps['segment_tail'] = public(tail)

    # Reprise : segment lu en deux temps (256 Kio puis reprise à l'offset), octets comparés au segment direct.
    cut = min(256 * 1024, seg)
    part1 = fetch(url, cookie, f'bytes=0-{cut - 1}')
    part2 = fetch(url, cookie, f'bytes={cut}-{seg - 1}') if seg > cut else {'_data': b'', 'status': 206}
    resumed_ok = (part1.get('_data', b'') + part2.get('_data', b'')) == seg0.get('_data', b'')
    steps['resume'] = {
        'part1': public(part1), 'part2': public(part2),
        'resumed_bytes_match_direct_segment': resumed_ok,
    }

    # Lectures simultanées : segments distincts, départ synchronisé.
    n = max(1, args.concurrent)
    starts = []
    if total > seg:
        step = max(seg, (total - seg) // max(n - 1, 1)) if n > 1 else 0
        starts = [min(i * step, total - seg) for i in range(n)]
    else:
        starts = [0] * n
    barrier = threading.Barrier(n)

    def concurrent_fetch(idx):
        barrier.wait(timeout=30)
        r = ranged(starts[idx])
        r['segment_start'] = starts[idx]
        return public(r)

    concurrents = []
    with ThreadPoolExecutor(max_workers=n) as pool:
        concurrents = list(pool.map(concurrent_fetch, range(n)))
    ok_count = sum(1 for c in concurrents if c.get('status') == 206)
    steps['concurrent'] = {
        'requested': n, 'http_206': ok_count, 'results': concurrents,
        'max_total_ms': max((c.get('total_ms') or 0) for c in concurrents) if concurrents else None,
    }
    print(f'Simultanées : {ok_count}/{n} en HTTP 206 ; max {steps["concurrent"]["max_total_ms"]} ms')
    print(f'Avance rapide (milieu, intégrité) : {steps["seek_middle_integrity"]} ; reprise par offset : {resumed_ok}')

    save_report('stream', report)
    all_ok = (
        probe.get('status') == 206 and steps['seek_middle_integrity'] and resumed_ok
        and ok_count == n
    )
    return 0 if all_ok else 1


def main():
    parser = argparse.ArgumentParser(description='Sonde HTTP du prototype TGDrive')
    sub = parser.add_subparsers(dest='mode', required=True)

    p_health = sub.add_parser('health', help='Vérifier que l\'app répond')
    p_health.add_argument('--base', default='http://127.0.0.1:18000')
    p_health.add_argument('--cookie', action='append', default=[])
    p_health.set_defaults(func=cmd_health)

    p_stream = sub.add_parser('stream', help='Lecture, seek, reprise, concurrence')
    p_stream.add_argument('--url', required=True, help='URL complète de lecture/streaming TGDrive')
    p_stream.add_argument('--cookie', action='append', default=[], help='Cookie répété : --cookie nom=valeur')
    p_stream.add_argument('--segment-mb', type=float, default=1.0)
    p_stream.add_argument('--concurrent', type=int, default=5)
    p_stream.set_defaults(func=cmd_stream)

    args = parser.parse_args()
    sys.exit(args.func(args))


if __name__ == '__main__':
    main()
