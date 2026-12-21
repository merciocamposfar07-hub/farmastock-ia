"""Only the exact reviewed R53 stock/Push runtime delta may reuse R51's live AI homologation.
All unrecognized changes, missing Git history, and mismatched hashes require the full live gate.
Reference: successful R51 publication https://github.com/merciocamposfar07-hub/farmastock-ia/actions/runs/50515133474
"""
import os
import subprocess

BASE = "1b9b41eae922d999f1a674e959ea47a8f1857379"
REVIEWED_RUNTIME = {
    "public/central.html": "fee7b74f6541ca7a2467ec4a35a26abd05744057",
    "public/index.html": "fee7b74f6541ca7a2467ec4a35a26abd05744057",
    "public/sw.js": "09212c3031381d424a4935a9f33f7dcead2beb97",
    "src/photo-inventory.mjs": "b9d8094bed794e608745864f67cfeeb15fe64b16",
    "src/purchase-push-policy.mjs": "80e747cce3cafaa0b43cc9aa712d23aee7482ed9",
    "src/push.mjs": "c4cdc809670ea203e587e0becb527c56859d3da8",
    "src/stock-push.mjs": "cedda3bfc7ddaefc5d622be32361e6cd5634f7c1",
    "src/worker.mjs": "258b33d492edb65928308bc423df805bdc7305f8"
}
ALLOWED = set(REVIEWED_RUNTIME) | {
    ".github/workflows/configurar-cloudflare.yml",
    ".github/workflows/diagnostico-gemini-farmastock.yml",
    "tools/release-scope.py",
    "README.md",
    "test-api.mjs",
    "test-box-repurchase-r52.mjs",
    "test-ios-pin-r7.cjs",
    "test-push-worker-runtime.mjs",
    "test-shelf-r50.mjs",
    "test-stock-push-r48.mjs",
    "tools/check-fiscal-release.py",
}

def git(*args):
    return subprocess.check_output(["git", *args], stderr=subprocess.PIPE).decode().strip()

def classify():
    try:
        subprocess.run(["git", "merge-base", "--is-ancestor", BASE, "HEAD"], check=True, capture_output=True)
        paths = set(git("diff", "--no-renames", "--name-only", "-z", BASE, "HEAD").strip("\0").split("\0")) - {""}
        unexpected = paths - ALLOWED
        if unexpected:
            return False, "Alterações fora de estoque/Push: " + ", ".join(sorted(unexpected))
        for path, expected in REVIEWED_RUNTIME.items():
            if git("rev-parse", "HEAD:" + path) != expected:
                return False, "Versão de código não revisada: " + path
        if not set(REVIEWED_RUNTIME).issubset(paths):
            return False, "Escopo R53 não corresponde à revisão revisada."
        return True, "PATCH_R53_ESTOQUE_PUSH_VERIFICADO: reconhecimento Gemini idêntico a R51; diagnóstico externo separado."
    except (subprocess.SubprocessError, UnicodeError):
        return False, "Histórico ou hashes não confirmados; validação Gemini integral obrigatória."

if __name__ == "__main__":
    stock_only, message = classify()
    print(message)
    if os.environ.get("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as f:
            f.write("stock_only=" + ("true" if stock_only else "false") + "\n")
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as f:
            f.write("### Escopo da homologação\n" + message + "\n")
