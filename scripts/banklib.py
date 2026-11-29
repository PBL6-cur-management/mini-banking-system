"""Local verification helpers; Python 3 standard library only."""
import base64
import json
import os
from pathlib import Path
import subprocess
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
BASE = os.environ.get('BANK_API_URL', 'http://localhost:3000/api')
MQ = os.environ.get('BANK_MQ_URL', 'http://localhost:15672/api')


def compose(*args):
    return subprocess.check_output(['docker', 'compose', *args], cwd=ROOT, text=True, encoding='utf-8')


def sql(database, query):
    value = compose('exec', '-T', 'postgres', 'psql', '-U', 'postgres', '-d', database,
                    '-X', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-c', query)
    return value.strip()


def rows(database, query):
    return json.loads(sql(database, 'SELECT COALESCE(json_agg(r),\'[]\'::json) FROM (' + query + ') r'))


def api(method, path, body=None, token=None, key=None, headers=None):
    hdr = {'Content-Type': 'application/json', **(headers or {})}
    if token:
        hdr['Authorization'] = 'Bearer ' + token
    if key:
        hdr['Idempotency-Key'] = key
    req = urllib.request.Request(BASE + path, method=method, headers=hdr,
                                 data=None if body is None else json.dumps(body).encode())
    try:
        response = urllib.request.urlopen(req, timeout=25)
    except urllib.error.HTTPError as error:
        response = error
    with response:
        data = response.read()
        value = json.loads(data) if data and 'json' in response.headers.get('Content-Type', '') else data
        return response.code, value, response.headers


def ok(method, path, body=None, token=None, key=None, headers=None):
    status, value, _ = api(method, path, body, token, key, headers)
    assert 200 <= status < 300, (method, path, status, value)
    return value


def mq(path, body=None):
    credentials = os.environ.get('BANK_MQ_CREDENTIALS', 'minibank:minibank_pass')
    hdr = {'Authorization': 'Basic ' + base64.b64encode(credentials.encode()).decode(),
           'Content-Type': 'application/json'}
    req = urllib.request.Request(MQ + path, headers=hdr,
                                 data=None if body is None else json.dumps(body).encode())
    with urllib.request.urlopen(req, timeout=10) as response:
        return json.load(response)


def publish(event):
    result = mq('/exchanges/%2F/minibank.events/publish', {
        'properties': {'delivery_mode': 2, 'content_type': 'application/json', 'message_id': event['eventId']},
        'routing_key': event['type'], 'payload': json.dumps(event), 'payload_encoding': 'string',
    })
    assert result['routed'], 'Event was not routed to report.events'
