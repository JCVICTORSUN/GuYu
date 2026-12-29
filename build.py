#!/usr/bin/env python3
"""Build GuYu offline with JDK 17 and Android SDK 36. No Gradle or network required."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory
import xml.etree.ElementTree as ET
from zipfile import ZIP_DEFLATED, ZIP_STORED, ZipFile

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src" / "main"
ANDROID = "{http://schemas.android.com/apk/res/android}"
EXE = ".exe" if os.name == "nt" else ""


def run(*args, cwd=ROOT):
    # Keep input paths relative for native Windows tools when TEMP contains Unicode.
    command = [str(a.relative_to(cwd) if isinstance(a, Path) and a.is_relative_to(cwd) else a)
               for a in args]
    subprocess.run(command, cwd=cwd, check=True)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--unsigned", action="store_true",
                     help="Export a zip-aligned, unsigned APK for your own signing process.")
    args = cli.parse_args()
    sdk = os.environ.get("ANDROID_HOME") or os.environ.get("ANDROID_SDK_ROOT")
    if not sdk or not os.environ.get("JAVA_HOME"):
        cli.error("Set ANDROID_HOME and JAVA_HOME first.")
    java_bin = Path(os.environ["JAVA_HOME"]).expanduser().resolve() / "bin"
    sdk = Path(sdk).expanduser().resolve()
    tools = sdk / "build-tools" / "36.0.0"
    platform = sdk / "platforms" / "android-36" / "android.jar"
    java = java_bin / ("java" + EXE)
    javac = java_bin / ("javac" + EXE)
    jar = java_bin / ("jar" + EXE)
    keytool = java_bin / ("keytool" + EXE)
    aapt = tools / ("aapt2" + EXE)
    align = tools / ("zipalign" + EXE)
    d8 = tools / "lib" / "d8.jar"
    signer = tools / "lib" / "apksigner.jar"
    for f in [java, javac, jar, platform, aapt, align, d8, signer, keytool]:
        if not f.is_file():
            cli.error(f"Missing dependency {f}")
    manifest = SRC / "AndroidManifest.xml"
    doc = ET.parse(manifest).getroot()
    permissions={child.attrib.get(ANDROID+"name") for child in doc if child.tag.endswith("uses-permission")}
    if permissions != {"android.permission.INTERNET", "android.permission.REQUEST_INSTALL_PACKAGES"}:
        cli.error("Unexpected Android permissions. Expected INTERNET and REQUEST_INSTALL_PACKAGES.")
    version = doc.attrib[ANDROID + "versionName"]
    minimum = doc.find("uses-sdk").attrib[ANDROID + "minSdkVersion"]
    assets = SRC / "assets"
    seed = assets / "seed" / "ledger.json"
    if json.loads(seed.read_text(encoding="utf-8")) != {"schema": 1, "series": [], "items": []}:
        cli.error("Public builds must start with an empty collection.")
    files = []
    for f in sorted(assets.rglob("*")):
        if f.is_symlink() or not f.resolve().is_relative_to(assets.resolve()):
            cli.error(f"Unsafe asset path {f}")
        if not f.is_file():
            continue
        if f != seed and (f.parent != assets / "ui" or f.suffix not in
                          {".html", ".css", ".js", ".txt", ".svg", ".webp"}):
            cli.error(f"Unexpected asset {f}")
        files.append(f)
    output = ROOT / "build"
    output.mkdir(exist_ok=True)
    suffix = "unsigned" if args.unsigned else "local"
    dest = output / f"Guyu-{version}-{suffix}.apk"
    with TemporaryDirectory(prefix="guyu-") as tmp:
        tmp = Path(tmp)
        generated, classes, dex = (tmp / i for i in ("gen", "classes", "dex"))
        for directory in (generated, classes, dex):
            directory.mkdir()
        resources, base, aligned, archive = (tmp / i for i in
                                             ("res.zip", "base.apk", "aligned.apk", "classes.jar"))
        # Keep input paths ASCII for Windows aapt2 even in a Unicode checkout.
        shutil.copytree(SRC / "res", tmp / "res")
        manifest = shutil.copyfile(manifest, tmp / "AndroidManifest.xml")
        run(aapt, "compile", "--dir", tmp / "res", "-o", resources, cwd=tmp)
        run(aapt, "link", "-o", base, "-I", platform, "--manifest", manifest,
            "--java", generated, "--auto-add-overlay", "-R", resources, cwd=tmp)
        sources = sorted((SRC / "java").rglob("*.java")) + sorted(generated.rglob("*.java"))
        run(javac, "-encoding", "UTF-8", "-g:none", "--release", "8",
            "-classpath", platform, "-d", classes, *sources)
        run(jar, "cf", archive, "-C", classes, ".")
        run(java, "-Xmx512m", "-cp", d8, "com.android.tools.r8.D8", "--release",
            "--min-api", minimum, "--lib", platform, "--output", dex, archive)
        with ZipFile(base, "a") as apk:
            for f in files:
                apk.write(f, f.relative_to(SRC).as_posix(),
                          ZIP_STORED if f.suffix == ".webp" else ZIP_DEFLATED)
            for f in sorted(dex.glob("*.dex")):
                apk.write(f, f.name, ZIP_DEFLATED)
        run(align, "-p", "4", base, aligned, cwd=tmp)
        if args.unsigned:
            result = aligned
        else:
            # This is a developer-only key. It cannot update the official distribution.
            android_home = Path(os.environ.get("ANDROID_USER_HOME") or Path.home() / ".android")
            key = android_home.expanduser().resolve() / "guyu-local.p12"
            if key.is_relative_to(ROOT):
                cli.error("Use an ANDROID_USER_HOME outside the source tree.")
            if not key.exists():
                key.parent.mkdir(parents=True, exist_ok=True)
                run(keytool, "-genkeypair", "-keystore", key, "-storetype", "PKCS12",
                    "-alias", "guyu-local", "-storepass", "android", "-keypass", "android",
                    "-keyalg", "RSA", "-keysize", "2048", "-validity", "10000",
                    "-dname", "CN=GuYu Local Development")
            result = tmp / "local.apk"
            run(java, "-jar", signer, "sign", "--ks", key, "--ks-key-alias", "guyu-local",
                "--ks-pass", "pass:android", "--v1-signing-enabled", "false",
                "--v2-signing-enabled", "true", "--v3-signing-enabled", "true",
                "--v4-signing-enabled", "false", "--out", result, aligned)
            run(java, "-jar", signer, "verify", result)
        run(align, "-c", "-p", "4", result, cwd=tmp)
        shutil.copyfile(result, dest)
    print(dest)


if __name__ == "__main__":
    main()
