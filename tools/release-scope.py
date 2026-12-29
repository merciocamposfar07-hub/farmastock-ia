"""Only exact reviewed R53 stock/Push, R54 receipt-navigation, R55 receipt-persistence R56 physical-location deltas and R58 date-entry changes may reuse the respective successful live AI homologations.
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

# The R54 change is UI/navigation only, based on the successfully published R53:
# https://github.com/merciocamposfar07-hub/farmastock-ia/actions/runs/50824374218
R54_BASE = "0d11a57b58a793b59bd3d1954889e94940698fe7"
R54_RUNTIME = {
    "public/central.js": "70201fc6da79197678b1e699780e2eff750b1ed9",
    "public/fiscal-receiving.js": "b36785051c64c1b762821e3721be4dc55e89be6d",
    "public/central.html": "f75b5b207da56ae13e70a919a3673ed64e02871d",
    "public/index.html": "f75b5b207da56ae13e70a919a3673ed64e02871d",
    "public/sw.js": "bbbc2f32d13683178952c59bd45d251f45dc26c1",
}
R54_ALLOWED = set(R54_RUNTIME) | {
    ".github/workflows/configurar-cloudflare.yml",
    "tools/release-scope.py",
    "tools/check-fiscal-release.py",
    "README.md",
    "test-ios-pin-r7.cjs",
    "test-receipt-count-ui.cjs",
    "test-receipt-pending-r54.cjs",
    "test-enroll-browser.cjs",
}

def classify_r54():
    try:
        subprocess.run(["git", "merge-base", "--is-ancestor", R54_BASE, "HEAD"], check=True, capture_output=True)
        paths = set(git("diff", "--no-renames", "--name-only", "-z", R54_BASE, "HEAD").strip("\0").split("\0")) - {""}
        if not set(R54_RUNTIME).issubset(paths) or paths - R54_ALLOWED:
            return False
        return all(git("rev-parse", "HEAD:" + p) == sha for p, sha in R54_RUNTIME.items())
    except (subprocess.SubprocessError, UnicodeError):
        return False

# R55 modifies receiving persistence and optional metadata, not Gemini models, prompts or providers.
# Based on approved R54 deployment: https://github.com/merciocamposfar07-hub/farmastock-ia/actions/runs/50831010237
R55_BASE = "6b9cfbfce279daadfa1a036a09b879e8162ea1ad"
R55_RUNTIME = {'public/central.js': '88885916c02f13c8857eb97c41c49ecc0bf879a0',
 'public/fiscal-receiving.js': '71dc46aca0c658ae94770b2ea38892591769558a',
 'public/central.html': '40ce6f99da6daabda13ca0b3bf21567326a2b1f4',
 'public/index.html': '40ce6f99da6daabda13ca0b3bf21567326a2b1f4',
 'public/sw.js': 'e09dab2900396e3484795c4715964471af9698fc',
 'src/worker.mjs': 'f6ef3dc2ec88fc87cdea825ea2fadd51e19cab73',
 'src/photo-inventory.mjs': 'd830febced81d2e20f44bd177dff93f6458b9a0d',
 'migrations/0121_receipt_lot_expiry.sql': 'afb35b131acb961a64ee098ad04b1c5f177a37b8'}
R55_ALLOWED = set(R55_RUNTIME) | {
    ".github/workflows/configurar-cloudflare.yml", "tools/release-scope.py",
    "tools/check-fiscal-release.py", "README.md", "test-ios-pin-r7.cjs",
    "test-loose-receipt.mjs", "test-receipt-reconcile.mjs", "test-receipt-pending-r54.cjs",
}

def classify_r55():
    try:
        subprocess.run(["git", "merge-base", "--is-ancestor", R55_BASE, "HEAD"], check=True, capture_output=True)
        paths = set(git("diff", "--no-renames", "--name-only", "-z", R55_BASE, "HEAD").strip("\0").split("\0")) - {""}
        if not set(R55_RUNTIME).issubset(paths) or paths - R55_ALLOWED:
            return False
        return all(git("rev-parse", "HEAD:" + p) == sha for p, sha in R55_RUNTIME.items())
    except (subprocess.SubprocessError, UnicodeError):
        return False

# R56 physical locations are stock annotations and receiving UI, without changes to recognition algorithms.
# R55 successful publication: https://github.com/merciocamposfar07-hub/farmastock-ia/actions/runs/50835270749
R56_BASE = "a5e8f087989cc4970d9637cb20e420cc5d5ffc82"
R56_RUNTIME = {'public/central.js': 'eb43aba28609d5a4440021cc5b6be686e78d7b58', 'public/core.js': 'c8c2bdd6953b1fee54f03dd596a9ebb048a1e9e9', 'public/fiscal-receiving.js': '339cbc494bc87edfcfaa29aeebed624d3ab23512', 'public/central.html': 'c2be7f8e60a04fff825c01c4321e6c3526d3bb54', 'public/index.html': 'c2be7f8e60a04fff825c01c4321e6c3526d3bb54', 'public/sw.js': '68ccb2211904c17eea6cd278bb4126c1efd1ef1e', 'src/core.mjs': 'cd33319aadd4758b32661dab21969bd33c1e844e', 'src/worker.mjs': '2f4591d0c37b42a6bd0c2562f1e05f39254c80ae', 'src/photo-inventory.mjs': '4790e2dfc1bb2a74cdbfb938716aeb6ca47a9c54'}
R56_ALLOWED = set(R56_RUNTIME) | {
    ".github/workflows/configurar-cloudflare.yml", "tools/release-scope.py",
    "tools/check-fiscal-release.py", "README.md", "test-ios-pin-r7.cjs",
    "test-physical-location-r56.mjs", "test-inline-stock-browser.cjs",
    "test-shelf-r49-browser.cjs", "test-mobile-scroll-browser.cjs",
}

def classify_r56():
    try:
        subprocess.run(["git", "merge-base", "--is-ancestor", R56_BASE, "HEAD"], check=True, capture_output=True)
        paths = set(git("diff", "--no-renames", "--name-only", "-z", R56_BASE, "HEAD").strip("\0").split("\0")) - {""}
        if not set(R56_RUNTIME).issubset(paths) or paths - R56_ALLOWED:
            return False
        return all(git("rev-parse", "HEAD:" + p) == sha for p, sha in R56_RUNTIME.items())
    except (subprocess.SubprocessError, UnicodeError):
        return False

# R58 modifies only the date-entry UI and PWA revision, based on the full
# successful R57 live AI publication (including the active-ingredient test).
# https://github.com/merciocamposfar07-hub/farmastock-ia/actions/runs/51080232458
R58_BASE = "e377e4d53d6ed752c1b438bdb08d12cb8a6b3e7b"
R58_RUNTIME = {'public/central.js': 'e40418552b201b517cb68819f1594b7f2202f1d7', 'public/central.html': '7401c35754e88d3c232b932e9423ae2621786182', 'public/index.html': '7401c35754e88d3c232b932e9423ae2621786182', 'public/sw.js': 'af6365762566ff7edae26bb5974ec6ed134a40c1'}
R58_ALLOWED = set(R58_RUNTIME) | {
    ".github/workflows/configurar-cloudflare.yml", "tools/release-scope.py",
    "tools/check-fiscal-release.py", "README.md", "test-ios-pin-r7.cjs",
    "test-inline-stock.cjs", "test-inline-stock-browser.cjs",
}

def classify_r58():
    try:
        subprocess.run(["git", "merge-base", "--is-ancestor", R58_BASE, "HEAD"], check=True, capture_output=True)
        paths = set(git("diff", "--no-renames", "--name-only", "-z", R58_BASE, "HEAD").strip("\0").split("\0")) - {""}
        if not set(R58_RUNTIME).issubset(paths) or paths - R58_ALLOWED:
            return False
        return all(git("rev-parse", "HEAD:" + path) == sha for path, sha in R58_RUNTIME.items())
    except (subprocess.SubprocessError, UnicodeError):
        return False

# R59 uses deterministic catalogue matching and metadata-only persistence.
# Gemini models, providers and prompts remain identical to successful R57.
# All automated regressions and new real-data + LMR tests remain mandatory.
R59_BASE = "5e88fb47f6ea9037bbd8ddd865195541ba37379e"
R59_RUNTIME = {'public/central.js': '5ef5a2f6ca7460f28f0798c2eeeb337cbd36f8c1', 'public/fiscal-receiving.js': 'c1c5209dc425812cbd9211875c6f761a5a1ee59f', 'public/product-classification.js': '2226ba645f98d9011dd4d0ebe06d004b26e82d35', 'public/anvisa-catalog.js': 'bb5c54d3ded07a1b42ea36a47fa12dd0b8748f79', 'public/central.html': 'b7fcc4d617d29fd4edb0e1c6bccbb55541e1657e', 'public/index.html': 'b7fcc4d617d29fd4edb0e1c6bccbb55541e1657e', 'public/sw.js': 'f93318d60cbf8f111aceae9888f54573687a6d38', 'src/photo-inventory.mjs': 'a8fbe0306a8f6b807b70a8c21a31c22462f99f1f', 'src/worker.mjs': '904c08261be7e293f935fea8147dd2d100e30ef9', 'tools/build-reference-list.py': '2b6de4b2d87be5b31e00bd27bed7788188a3e046', 'public/anvisa-catalog/references.json': '18b588e273892dadd13d781d47d4f7cfc9e4163a'}
R59_ALLOWED = set(R59_RUNTIME) | {
    ".github/workflows/configurar-cloudflare.yml", "tools/release-scope.py",
    "tools/check-fiscal-release.py", "README.md", "test-ios-pin-r7.cjs",
    "test-catalog-r59.mjs",
}
def classify_r59():
    try:
        subprocess.run(["git", "merge-base", "--is-ancestor", R59_BASE, "HEAD"], check=True, capture_output=True)
        paths = set(git("diff", "--no-renames", "--name-only", "-z", R59_BASE, "HEAD").strip("\0").split("\0")) - {""}
        if not set(R59_RUNTIME).issubset(paths) or paths - R59_ALLOWED:
            return False
        return all(git("rev-parse", "HEAD:" + path) == sha for path, sha in R59_RUNTIME.items())
    except (subprocess.SubprocessError, UnicodeError):
        return False

# R60 is a UI-only change on the exact deployed R59 parent. The server,
# Gemini recognition, catalogue and stock arithmetic remain identical.
R60_BASE = "8707e1010fe7a4f67584f09220b6a35efd0ee908"
R60_RUNTIME = {'public/central.js': 'd9613e3960a530f58fe6571189930608ffe55c6b', 'public/index.html': 'cba5baa8247de643f008798efe5a831c9f38168b', 'public/central.html': 'cba5baa8247de643f008798efe5a831c9f38168b', 'public/sw.js': '006fb2f579b1c31d9d83f02646d695cedd97461d'}
R60_ALLOWED = set(R60_RUNTIME) | {
    ".github/workflows/configurar-cloudflare.yml", "tools/release-scope.py",
    "tools/check-fiscal-release.py", "README.md", "test-ios-pin-r7.cjs",
    "test-shelf-r49-browser.cjs",
}
def classify_r60():
    try:
        subprocess.run(["git", "merge-base", "--is-ancestor", R60_BASE, "HEAD"], check=True, capture_output=True)
        paths = set(git("diff", "--no-renames", "--name-only", "-z", R60_BASE, "HEAD").strip("\0").split("\0")) - {""}
        if not set(R60_RUNTIME).issubset(paths) or paths - R60_ALLOWED:
            return False
        return all(git("rev-parse", "HEAD:" + path) == sha for path, sha in R60_RUNTIME.items())
    except (subprocess.SubprocessError, UnicodeError):
        return False


# R62 changes only the UI on R61, whose complete CI and Cloudflare cron checks
# were successful. The D1 schedule, server, catalogue shards and Gemini remain
# untouched; all standard regressions including real catalogue and mobile UI run.
R62_BASE = "ce0c85efeeb603bde2c36b599af05e27aef7eaa6"
R62_RUNTIME = {'public/central.js': '439eaecd0338e3cac767d8ba5bff4ad004496c51', 'public/theme.css': 'd24bb78a9dc0199ea03ac81ff14065b7e52da825', 'public/index.html': 'a7eac88d024d1594cfc3de8643bb7ddb59d0e218', 'public/central.html': 'a7eac88d024d1594cfc3de8643bb7ddb59d0e218', 'public/sw.js': 'd66077cd6714c8d124703d93217664090c91a559'}
R62_ALLOWED = set(R62_RUNTIME) | {
    ".github/workflows/configurar-cloudflare.yml", "tools/release-scope.py",
    "tools/check-fiscal-release.py", "README.md", "test-ios-pin-r7.cjs",
    "test-shelf-r49-browser.cjs", "test-mobile-scroll-browser.cjs",
    "test-ethical-shelf-browser.cjs", "test-barcode-r62.cjs",
}
def classify_r62():
    try:
        subprocess.run(["git", "merge-base", "--is-ancestor", R62_BASE, "HEAD"], check=True, capture_output=True)
        paths = set(git("diff", "--no-renames", "--name-only", "-z", R62_BASE, "HEAD").strip("\0").split("\0")) - {""}
        if not set(R62_RUNTIME).issubset(paths) or paths - R62_ALLOWED:
            return False
        return all(git("rev-parse", "HEAD:" + path) == sha for path, sha in R62_RUNTIME.items())
    except (subprocess.SubprocessError, UnicodeError):
        return False


# R63 adds a client-side recovery path; server Gemini prompt, API model, D1,
# catalogue and schedules are unchanged from R62. Actual local Tesseract and
# browser recovery must pass before publication. A separately identified live
# Gemini check records external availability without preventing local recovery.
R63_BASE = "b28dc7f85c65f1941208b6b6ea95e539f319e5a4"
R63_RUNTIME = {"public/central.js":"29841b0effa7aecdec947662a01324d94c71ddef","public/index.html":"ee3deb43db0dbe4648e1a56e1d4556a74a2a7f47","public/central.html":"ee3deb43db0dbe4648e1a56e1d4556a74a2a7f47","public/sw.js":"bee93d4de830f22bb5ab4acf83ac5a8c5db7a903"}
R63_ALLOWED = set(R63_RUNTIME) | set([".github/workflows/configurar-cloudflare.yml","tools/release-scope.py","tools/check-fiscal-release.py","test-ios-pin-r7.cjs","test-product-photo-recovery-r63.cjs","test-shelf-r49-browser.cjs"])
def classify_r63():
    try:
        subprocess.run(["git", "merge-base", "--is-ancestor", R63_BASE, "HEAD"], check=True, capture_output=True)
        paths = set(git("diff", "--no-renames", "--name-only", "-z", R63_BASE, "HEAD").strip("\0").split("\0")) - {""}
        if not set(R63_RUNTIME).issubset(paths) or paths - R63_ALLOWED:
            return False
        return all(git("rev-parse", "HEAD:" + path) == sha for path, sha in R63_RUNTIME.items())
    except (subprocess.SubprocessError, UnicodeError):
        return False

# R64: progressive multi-source client enrichment; server, stock schema and scheduled jobs unchanged.
R64_BASE = "4bd2967705091beb8569b955bb6a167b26e3aa40"
R64_RUNTIME = {"public/central.js":"1cc478d57e990737f120721516f47cba468bc688","public/product-classification.js":"38e60c1872248c839dd3b2e1126d1a6b26c03a2e","public/fiscal-receiving.js":"af76b65565915fb0243a051a444b89ca4e1d8154","public/index.html":"8f80fcee29980a907607e3b9f483bb471c6c16bc","public/central.html":"8f80fcee29980a907607e3b9f483bb471c6c16bc","public/sw.js":"383766fcfcdc39168897740fe74e076c8690689a"}
R64_ALLOWED = set(R64_RUNTIME) | set(["test-ios-pin-r7.cjs","tools/check-fiscal-release.py","test-product-photo-recovery-r63.cjs","test-shelf-r49-browser.cjs","test-product-fusion-r64.cjs",".github/workflows/configurar-cloudflare.yml","tools/release-scope.py"]) | {"test-pharma-inventory.mjs"}
def classify_r64():
    try:
        subprocess.run(["git", "merge-base", "--is-ancestor", R64_BASE, "HEAD"], check=True, capture_output=True)
        paths = set(git("diff", "--no-renames", "--name-only", "-z", R64_BASE, "HEAD").strip("\0").split("\0")) - {""}
        if not set(R64_RUNTIME).issubset(paths) or paths - R64_ALLOWED:
            return False
        return all(git("rev-parse", "HEAD:" + path) == sha for path, sha in R64_RUNTIME.items())
    except (subprocess.SubprocessError, UnicodeError):
        return False

def classify():
    if classify_r64():
        return True, "PATCH_R64_COMPLEMENTACAO: regressões completas, OCR real, catálogo e cadastro sem bloqueio obrigatórios; diagnóstico externo Gemini separado; servidor preservado."
    if classify_r63():
        return True, "PATCH_R63_RECUPERACAO_FOTOS: OCR local real e integração browser obrigatórios; diagnóstico Gemini real separado; servidor, catálogo e agendas preservados."
    if classify_r62():
        return True, "PATCH_R62_EAN_CANCEL_MOBILE_VERIFICADO: UI e regressões, servidor e agendas R61, catálogo e Gemini inalterados."
    if classify_r60():
        return True, "PATCH_R60_UNIDADES_CADASTRO_VERIFICADO: apenas interface e testes de contagem. Servidor, catálogo e Gemini R59 preservados."
    if classify_r59():
        return True, "PATCH_R59_IDENTIFICACAO_CATALOGO_VERIFICADO: reconhecimento determinístico de Anvisa/CMED/LMR e metadados; Gemini R57 preservado; regressão completa e teste R59 de dados reais obrigatórios."
    if classify_r58():
        return True, "PATCH_R58_MASCARA_VALIDADE_VERIFICADO: apenas UI e atualização PWA; IA e servidor idênticos à R57 homologada; diagnóstico externo separado."
    if classify_r56():
        return True, "PATCH_R56_LOCALIZACAO_FISICA_VERIFICADO: estoque e recebimentos, reconhecimento Gemini preservado; diagnóstico externo separado."
    if classify_r55():
        return True, "PATCH_R55_RECEBIMENTO_VERIFICADO: descarte, validade e metadados; testes de recebimento completos; reconhecimento Gemini preservado; diagnóstico externo separado."
    if classify_r54():
        return True, "PATCH_R54_NAVEGACAO_RECEBIMENTOS_VERIFICADO: alteração restrita à interface e retorno de tela; reconhecimento Gemini e servidor preservados em R53; diagnóstico externo separado."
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
