#!/usr/bin/env python3
"""Fetch the pinned catalog or assemble one from an Oracle Grammar face release."""
import argparse, gzip, hashlib, json, os, tempfile, urllib.request
from pathlib import Path

def write_atomic(destination, chunks):
    destination.parent.mkdir(parents=True, exist_ok=True)
    fd, temporary = tempfile.mkstemp(prefix=destination.name+'.', dir=destination.parent)
    try:
        with os.fdopen(fd, 'wb') as output:
            for chunk in chunks:
                output.write(chunk)
        os.replace(temporary, destination)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)

def fetch(destination, lock):
    if lock['format_version'] != 1:
        raise ValueError('Unsupported catalog lock version')
    with urllib.request.urlopen(lock['url'], timeout=120) as response:
        compressed=response.read()
    if hashlib.sha256(compressed).hexdigest() != lock['sha256']:
        raise ValueError('Catalog SHA-256 mismatch; output left unchanged')
    data=gzip.decompress(compressed)
    records=data.splitlines()
    if len(records) != lock['records']:
        raise ValueError('Catalog record count mismatch')
    for line in records:
        if json.loads(line)['schema_version'] != lock['schema_version']:
            raise ValueError('Catalog schema version mismatch')
    write_atomic(destination, [data])
    return len(records)

def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()

def json_lines(path):
    with gzip.open(path, 'rt', encoding='utf-8') as stream:
        yield from map(json.loads, stream)

def gameplay_faces(record, omit_initiative_reminder):
    faces = record.get('card_faces', [record])
    if not omit_initiative_reminder or record['name'] != 'Undercity // The Initiative':
        return faces
    if (record['layout'] != 'double_faced_token' or len(faces) != 2
            or [(face['name'], face['type_line']) for face in faces]
            != [('Undercity', 'Dungeon — Undercity'), ('The Initiative', 'Card')]):
        raise ValueError('Unexpected provider layout for Undercity // The Initiative')
    return faces[:1]

def card_layout(record, faces):
    layout = record['layout']
    data = []
    if layout == 'meld':
        result, = [part for part in record['all_parts'] if part['component'] == 'meld_result']
        if record['name'] == result['name']:
            return 'Melded', data
        return 'MeldPiece', [{'name': 'MeldsInto', 'value': {'kind': 'Text', 'args': result['name']}}]
    if layout == 'vanguard':
        for name, field in [('HandModifier', 'hand_modifier'), ('LifeModifier', 'life_modifier')]:
            data.append({'name': name, 'value': {'kind': 'Integer', 'args': int(record[field])}})
    subtypes = {subtype for face in faces for subtype in face['characteristics']['subtypes']}
    if layout == 'split' and 'Room' in subtypes:
        return 'Room', data
    if layout == 'adventure' and 'Omen' in subtypes:
        return 'Ominous', data
    if layout in {'normal', 'saga', 'case', 'class', 'leveler', 'mutate', 'prototype'}:
        return 'Card', data
    if layout == 'double_faced_token' and record['name'] == 'Undercity // The Initiative' and len(faces) == 1:
        return 'Dungeon', data
    return {
        'adventure': 'Adventurer', 'conspiracy': 'Conspiracy', 'dungeon': 'Dungeon',
        'flip': 'Flip', 'modal_dfc': 'ModalDFC', 'planar': 'Planar', 'prepare': 'Preparer',
        'scheme': 'Scheme', 'split': 'Split', 'token': 'TokenDefinition',
        'transform': 'Transforming', 'vanguard': 'Vanguard',
    }[layout], data

def catalog_records(source, readings, epoch, *, omit_initiative_reminder=False):
    for record_index, record in enumerate(source):
        faces = []
        for face_index, face in enumerate(gameplay_faces(record, omit_initiative_reminder)):
            row = next(readings, None)
            identity = {
                'record_index': record_index, 'face_index': face_index,
                'provider_id': record.get('oracle_id') or record['id'],
                'layout': record['layout'], 'record_name': record['name'],
            }
            if row is None or row['identity'] != identity or row['name'] != face['name']:
                raise ValueError(f"Missing or misordered face {face['name']!r}")
            if row['schema_version'] != epoch or row['status'] != 'unique' or row['semantic_readings'] != 1:
                raise ValueError(f"Expected a single current reading for {face['name']!r}")
            readings_for_face = [reading['card'] for reading in row['readings']]
            if not readings_for_face or any(value != readings_for_face[0] for value in readings_for_face):
                raise ValueError(f"Readings disagree for {face['name']!r}")
            value = readings_for_face[0]
            if value['schema_version'] != epoch:
                raise ValueError(f"Reading schema differs for {face['name']!r}")
            if 'layout' not in value and value['name'] != face['name']:
                raise ValueError(f"Reading has the wrong name for {face['name']!r}")
            faces.append(value)
        if len(faces) == 1 and faces[0].get('layout') == 'StickerSheet' and faces[0]['faces'] == []:
            yield faces[0]
        else:
            layout, data = card_layout(record, faces)
            yield {'schema_version': epoch, 'layout': layout, 'faces': faces, 'data': data}
    if next(readings, None) is not None:
        raise ValueError('Face release contains extra readings')

def assemble(bundle, destination, manifest_sha256):
    manifest_path = bundle/'manifest.json'
    if digest(manifest_path) != manifest_sha256:
        raise ValueError('Oracle Grammar manifest SHA-256 mismatch')
    manifest = json.loads(manifest_path.read_text())
    if manifest['format_version'] != 1 or manifest['kind'] != 'oracle-grammar-native-faces':
        raise ValueError('Expected an Oracle Grammar native face release')
    source_path, faces_path = (bundle/name for name in ('oracle-source.jsonl.gz', 'faces.jsonl.gz'))
    for path in (source_path, faces_path):
        asset = manifest['assets'][path.name]
        if path.stat().st_size != asset['bytes'] or digest(path) != asset['sha256']:
            raise ValueError(f'{path.name} does not match the manifest')
    if manifest['source_oracle']['sha256'] != manifest['assets'][source_path.name]['sha256']:
        raise ValueError('Oracle source hash differs from its asset')
    population = manifest['population']
    source = json_lines(source_path)
    if population['kind'] == 'exclude_oracle_ids':
        excluded = set(population['excluded_oracle_ids'])
        source = (record for record in source if record.get('oracle_id') not in excluded)
    elif population['kind'] != 'all':
        raise ValueError('Unsupported face release population')
    count = 0
    def chunks():
        nonlocal count
        for card in catalog_records(
            source, json_lines(faces_path), manifest['model']['schema_version'],
            omit_initiative_reminder=population.get('omit_initiative_reminder', False),
        ):
            count += 1
            yield (json.dumps(card, ensure_ascii=False, separators=(',', ':'))+'\n').encode()
        if not count:
            raise ValueError('Empty catalog')
    write_atomic(destination, chunks())
    return count

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    commands=parser.add_subparsers(dest='command',required=True)
    fetch_cmd=commands.add_parser('fetch')
    fetch_cmd.add_argument('destination',type=Path)
    fetch_cmd.add_argument('--lock',type=Path,default=Path(__file__).resolve().parents[1]/'catalog.lock.json')
    assemble_cmd=commands.add_parser('assemble')
    assemble_cmd.add_argument('bundle',type=Path)
    assemble_cmd.add_argument('destination',type=Path)
    assemble_cmd.add_argument('--manifest-sha256',required=True)
    args=parser.parse_args()
    if args.command == 'fetch':
        print(f"Fetched {fetch(args.destination,json.loads(args.lock.read_text()))} IR cards")
    else:
        print(f"Assembled {assemble(args.bundle,args.destination,args.manifest_sha256)} IR records")

if __name__=='__main__': main()
