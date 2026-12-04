import gzip, hashlib, json, tempfile, unittest
from pathlib import Path
from unittest.mock import patch
import catalog

class CatalogTests(unittest.TestCase):
    def test_assemblies_require_all_faces_in_source_order(self):
        record = {'id': 'record', 'name': 'First // Second', 'layout': 'transform',
                  'card_faces': [{'name': 'First'}, {'name': 'Second'}]}
        rows = []
        for index, face in enumerate(record['card_faces']):
            ir = {'name': face['name'], 'schema_version': 230, 'characteristics': {'subtypes': []}}
            rows.append({
                'name': face['name'], 'schema_version': 230, 'status': 'unique', 'semantic_readings': 1,
                'identity': {'record_index': 0, 'face_index': index, 'provider_id': 'record',
                             'layout': 'transform', 'record_name': record['name']},
                'readings': [{'card': ir, 'notes': []}, {'card': ir, 'notes': ['alternate notation']}],
            })
        assembled, = catalog.catalog_records([record], iter(rows), 230)
        self.assertEqual(assembled['layout'], 'Transforming')
        self.assertEqual([face['name'] for face in assembled['faces']], ['First', 'Second'])
        for incomplete in [rows[:-1], rows[::-1]]:
            with self.assertRaises(ValueError):
                list(catalog.catalog_records([record], iter(incomplete), 230))

    def test_initiative_policy_preserves_dungeon_and_provider_identity(self):
        record = {
            'id': 'dungeon-record', 'name': 'Undercity // The Initiative',
            'layout': 'double_faced_token',
            'card_faces': [
                {'name': 'Undercity', 'type_line': 'Dungeon — Undercity'},
                {'name': 'The Initiative', 'type_line': 'Card'},
            ],
        }
        row = {
            'name': 'Undercity', 'schema_version': 239, 'status': 'unique',
            'semantic_readings': 1,
            'identity': {'record_index': 0, 'face_index': 0, 'provider_id': 'dungeon-record',
                         'layout': record['layout'], 'record_name': record['name']},
            'readings': [{'card': {'name': 'Undercity', 'schema_version': 239,
                                   'characteristics': {'subtypes': ['Undercity']}}}],
        }
        assembled, = catalog.catalog_records([record], iter([row]), 239, omit_initiative_reminder=True)
        self.assertEqual(assembled['layout'], 'Dungeon')
        self.assertEqual([face['name'] for face in assembled['faces']], ['Undercity'])
        with self.assertRaisesRegex(ValueError, 'Missing or misordered face'):
            list(catalog.catalog_records([record], iter([row]), 239))

    def test_checksum_and_record_validation_precede_atomic_replacement(self):
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory);asset=root/'catalog.gz';destination=root/'nested/cards.jsonl'
            data=b'{"schema_version":191}\n'
            compressed=gzip.compress(data,mtime=0);asset.write_bytes(compressed)
            lock=dict(format_version=1,url=asset.as_uri(),sha256=hashlib.sha256(compressed).hexdigest(),records=1,schema_version=191)
            self.assertEqual(catalog.fetch(destination,lock),1)
            self.assertEqual(destination.read_bytes(),data)
            for invalid in [dict(lock,sha256='0'*64),dict(lock,records=2),dict(lock,schema_version=190)]:
                with self.assertRaises(ValueError):catalog.fetch(destination,invalid)
                self.assertEqual(destination.read_bytes(),data)
            with patch.object(catalog.os,'replace',side_effect=OSError('read only')):
                with self.assertRaises(OSError):catalog.fetch(destination,lock)
            self.assertEqual(destination.read_bytes(),data)
            self.assertEqual(list(destination.parent.iterdir()),[destination])

if __name__=='__main__': unittest.main()
