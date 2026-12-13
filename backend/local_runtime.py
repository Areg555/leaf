"""Prepare the local Flask runtime with the pinned English storyteller."""
import os
from pathlib import Path
import shutil
import subprocess
import sys

BACKEND = Path(__file__).resolve().parent
RUNTIME = BACKEND / '.venv-story'


def interpreter():
    # sherpa-onnx 1.13.8 has no CPython 3.15 wheel.
    if sys.implementation.name == 'cpython' and (3, 10) <= sys.version_info[:2] <= (3, 14):
        return [sys.executable]
    for minor in range(14, 9, -1):
        executable = shutil.which(f'python3.{minor}')
        if executable:
            return [executable]
        if os.name == 'nt' and shutil.which('py'):
            command = ['py', f'-3.{minor}']
            if subprocess.run([*command, '-V'], capture_output=True).returncode == 0:
                return command
    raise SystemExit('Install CPython 3.12 or 3.14 for the storytellers, then run app.py again. '
                     'For device voices only, use python app.py --device-voices in your Flask environment.')


def prepare():
    python = RUNTIME / ('Scripts/python.exe' if os.name == 'nt' else 'bin/python')
    if not python.is_file():
        subprocess.run([*interpreter(), '-m', 'venv', str(RUNTIME)], check=True)
    if Path(sys.prefix).resolve() != RUNTIME:
        os.execv(str(python), [str(python), str(BACKEND / 'app.py'), *sys.argv[1:]])

    # pip reuses installed versions on subsequent launches, including offline.
    subprocess.run([sys.executable, '-m', 'pip', '--disable-pip-version-check', 'install',
                    '--only-binary=:all:', '-r', str(BACKEND / 'requirements.txt'),
                    '-r', str(BACKEND / 'requirements-voice.txt')], check=True)
    from setup_voice import install
    install()
