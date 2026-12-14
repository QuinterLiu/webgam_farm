"""Run the browser suites against an ephemeral farm on a dedicated port."""
import os
import subprocess
import sys
import tempfile
import time
from urllib.request import urlopen

with tempfile.TemporaryDirectory() as data:
    env = dict(os.environ, FARM_DATA=data, PORT='3197', FARM_URL='http://127.0.0.1:3197')
    server = subprocess.Popen(['node', 'server.js'], env=env)
    try:
        for attempt in range(50):
            if server.poll() is not None:
                raise RuntimeError('Test server failed to start')
            try:
                with urlopen(env['FARM_URL'], timeout=1) as response:
                    assert '湖畔小筑' in response.read().decode()
                break
            except OSError:
                time.sleep(.1)
        else:
            raise RuntimeError('Test server did not become ready')
        for suite in ('checks/art.py','checks/atlas.py','checks/delve.py','checks/techniques.py','checks/familiars.py','checks/rooms.py','checks/fishing.py','checks/browser.py','checks/village.py','checks/letters.py','checks/clock.py','checks/mine.py','checks/companions.py','checks/signals.py','checks/guide.py'):
            subprocess.run([sys.executable,suite],env=env,check=True)
    finally:
        server.terminate()
        server.wait(timeout=5)
