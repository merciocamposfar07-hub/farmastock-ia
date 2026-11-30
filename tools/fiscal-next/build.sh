#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
npm install --ignore-scripts --no-audit --no-fund
# Use the package's installed binaries rather than unversioned CDN files.
./node_modules/.bin/vite build
target=../../public/ocr-next
mkdir -p "$target/models" "$target/runtime"
base=https://paddle-model-ecology.bj.bcebos.com/paddlex/official_inference_model/paddle3.0.0
curl --fail --location --retry 2 --max-time 100 "$base/PP-OCRv6_tiny_det_onnx_infer.tar" -o "$target/models/det.tar"
curl --fail --location --retry 2 --max-time 100 "$base/PP-OCRv6_tiny_rec_onnx_infer.tar" -o "$target/models/rec.tar"
for f in node_modules/onnxruntime-web/dist/ort-wasm*; do
  test -f "$f" || continue
  if [ "$(stat -c%s "$f")" -le 25000000 ]; then cp "$f" "$target/runtime/"; fi
done
# Workers Assets per-file ceiling; refuse publication instead of silently omitting dependencies.
python3 - "$target" <<'PY'
import pathlib,sys,tarfile
root=pathlib.Path(sys.argv[1])
for file in root.rglob('*'):
 if file.is_file() and file.stat().st_size>25000000: raise SystemExit('Asset acima do limite: '+str(file))
for name in ('det','rec'):
 with tarfile.open(root/'models'/f'{name}.tar','r:') as f:
  names={pathlib.PurePosixPath(n).name for n in f.getnames()}
  assert {'inference.onnx','inference.yml'}<=names,names
assert (root/'reader.mjs').is_file()
PY
