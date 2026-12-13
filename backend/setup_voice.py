"""Download the optional neural narrator into Lamphour's ignored instance folder."""
import hashlib
import shutil
import tarfile
import tempfile
from pathlib import Path
from urllib.request import urlopen

from story_voice import MODEL, model_installed

URL = 'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-multi-lang-v1_0.tar.bz2'
SHA256 = '60703707bc05ccd48d60e1eb723f38b07d6e474795a0b6a588d7220400e0f7a4'


def install():
    if model_installed():
        return
    if MODEL.exists():
        raise SystemExit(f'Incomplete storyteller model at {MODEL}. Move that directory aside and run again.')
    if not hasattr(tarfile, 'data_filter'):
        raise SystemExit('Update Python to a recent patch release for safe archive extraction.')
    MODEL.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=MODEL.parent) as directory:
        archive = Path(directory) / 'kokoro.tar.bz2'
        print('Downloading the Kokoro English narrator (334 MiB)…')
        with urlopen(URL, timeout=90) as source, archive.open('wb') as target:
            shutil.copyfileobj(source, target)
        digest = hashlib.sha256()
        with archive.open('rb') as source:
            for block in iter(lambda: source.read(1024 * 1024), b''):
                digest.update(block)
        if digest.hexdigest() != SHA256:
            raise SystemExit('The model checksum differs from the tested release. Installation stopped.')
        with tarfile.open(archive) as bundle:
            bundle.extractall(directory, filter='data')
        extracted = Path(directory) / MODEL.name
        if not model_installed(extracted):
            raise SystemExit('Downloaded archive is missing required storyteller files.')
        try:
            extracted.rename(MODEL)
        except OSError:
            if not model_installed():  # Another local startup may have finished first.
                raise
    print('English storytellers installed.')


if __name__ == '__main__':
    install()
