#!/usr/bin/env node
// Check or update the app version, assemble release/ and package the offline zip.
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { chmod, cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const argv = process.argv.slice(2)
const has = (name) => argv.includes(name)
function option(name, fallback) {
  const i = argv.indexOf(name)
  return i >= 0 ? argv[i + 1] : fallback
}
const outDir = resolve(root, option('--out', 'release'))
const buildApkPath = join(
  root,
  'src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk',
)
const apkName = (version) => `玩具实验室-${version}-离线版-arm64-debug.apk`
const zipName = (version) => `ToyLab-${version}-offline.zip`
const commands = ['手机竖屏.command', '平板横屏.command']

const usage = `用法:
  node scripts/release.mjs --check              检查各处版本号和 release 产物
  node scripts/release.mjs --set <版本号>       同步版本号到 package.json、tauri.conf.json、Cargo.toml 及锁文件
  node scripts/release.mjs --build             构建 APK，复制到 release，写入 BUILD.txt、SHA256SUMS 并打 zip
  node scripts/release.mjs --skip-apk           跳过 npm run apk，使用现有构建输出或 release 中的 APK
  node scripts/release.mjs --zip-only          只重新打当前版本的 zip 和 SHA256SUMS
  node scripts/release.mjs --apk <路径>         指定 APK 来源文件
  node scripts/release.mjs --out <目录>         指定输出目录（默认 release）`

const fail = (message) => {
  console.error(message)
  process.exit(1)
}
const showPath = (path) => {
  const rel = relative(root, path)
  return rel.startsWith('..') ? path : rel
}

async function text(path) {
  return readFile(join(root, path), 'utf8')
}
function cargoVersion(source) {
  return source.match(/\[package\][\s\S]*?\nversion = "([^"]+)"/)?.[1]
}
function cargoLockVersion(source) {
  return source.match(/\[\[package\]\]\nname = "app"\nversion = "([^"]+)"/)?.[1]
}
async function readVersions() {
  const pkg = JSON.parse(await text('package.json'))
  const lock = JSON.parse(await text('package-lock.json'))
  const conf = JSON.parse(await text('src-tauri/tauri.conf.json'))
  return {
    'package.json': pkg.version,
    'package-lock.json': lock.version,
    'package-lock.json packages[""]': lock.packages?.['']?.version,
    'src-tauri/Cargo.toml': cargoVersion(await text('src-tauri/Cargo.toml')),
    'src-tauri/Cargo.lock': cargoLockVersion(await text('src-tauri/Cargo.lock')),
    'src-tauri/tauri.conf.json': conf.version,
  }
}
async function checkVersions() {
  const versions = await readVersions()
  const entries = Object.entries(versions)
  console.log('版本检查:')
  for (const [file, version] of entries) console.log(`  ${file}: ${version ?? '缺失'}`)
  const unique = new Set(entries.map(([, version]) => version))
  if (unique.size !== 1 || unique.has(undefined)) {
    fail('版本不一致，请先运行 node scripts/release.mjs --set <版本号>')
  }
  return entries[0][1]
}
async function setVersion(version) {
  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version)) fail('版本号格式应为 x.y.z')
  const changes = []
  const pkg = JSON.parse(await text('package.json'))
  pkg.version = version
  await writeFile(join(root, 'package.json'), JSON.stringify(pkg, null, 2) + '\n')
  changes.push('package.json')

  const lock = JSON.parse(await text('package-lock.json'))
  lock.version = version
  if (lock.packages?.['']) lock.packages[''].version = version
  await writeFile(join(root, 'package-lock.json'), JSON.stringify(lock, null, 2) + '\n')
  changes.push('package-lock.json')

  const conf = JSON.parse(await text('src-tauri/tauri.conf.json'))
  conf.version = version
  await writeFile(join(root, 'src-tauri/tauri.conf.json'), JSON.stringify(conf, null, 2) + '\n')
  changes.push('src-tauri/tauri.conf.json')

  const cargo = await text('src-tauri/Cargo.toml')
  const cargoRe = /(\[package\][\s\S]*?\nversion = )"[^"]+"/
  if (!cargoRe.test(cargo)) fail('未在 src-tauri/Cargo.toml 的 [package] 中找到 version')
  await writeFile(
    join(root, 'src-tauri/Cargo.toml'),
    cargo.replace(cargoRe, (_, head) => head + '"' + version + '"'),
  )
  changes.push('src-tauri/Cargo.toml')

  const cargoLock = await text('src-tauri/Cargo.lock')
  const lockRe = /(\[\[package\]\]\nname = "app"\nversion = )"[^"]+"/
  if (!lockRe.test(cargoLock)) fail('未在 src-tauri/Cargo.lock 中找到 app 包版本')
  await writeFile(
    join(root, 'src-tauri/Cargo.lock'),
    cargoLock.replace(lockRe, (_, head) => head + '"' + version + '"'),
  )
  changes.push('src-tauri/Cargo.lock')

  console.log('已更新版本到 ' + version + ': ' + changes.join('、'))
  if (existsSync(join(outDir, '使用说明.txt'))) {
    console.log('提示: release/使用说明.txt 里的版本号和更新说明需手动修改')
  }
}

function hash(bytes) {
  return createHash('sha256').update(bytes).digest('hex')
}
async function hashFile(path) {
  return hash(await readFile(path))
}
function versionOf(file) {
  return file.match(/-(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)-/)?.[1] ?? file
}
async function updateChecksums() {
  const files = (await readdir(outDir)).filter((f) => f.endsWith('.apk') || f.endsWith('.zip'))
  const sort = (list) => list.sort((a, b) => versionOf(a).localeCompare(versionOf(b), undefined, { numeric: true }))
  const ordered = [...sort(files.filter((f) => f.endsWith('.apk'))), ...sort(files.filter((f) => f.endsWith('.zip')))]
  const lines = []
  for (const file of ordered) lines.push((await hashFile(join(outDir, file))) + '  ' + file)
  await writeFile(join(outDir, 'SHA256SUMS'), lines.join('\n') + '\n')
  return ordered.length
}
async function checkArtifacts(version) {
  const apk = join(outDir, apkName(version))
  const zip = join(outDir, zipName(version))
  console.log('release 产物:')
  console.log('  APK:', existsSync(apk) ? showPath(apk) : '未生成')
  console.log('  ZIP:', existsSync(zip) ? showPath(zip) : '未生成')
  const sums = join(outDir, 'SHA256SUMS')
  if (!existsSync(sums)) return console.log('  SHA256SUMS: 未生成')
  let checked = 0,
    bad = 0
  for (const line of (await readFile(sums, 'utf8')).trim().split('\n').filter(Boolean)) {
    const match = line.match(/^([0-9a-f]{64})  (.+)$/)
    if (!match || !existsSync(join(outDir, match[2]))) {
      bad++
      continue
    }
    if ((await hashFile(join(outDir, match[2]))) !== match[1]) bad++
    else checked++
  }
  console.log(`  SHA256SUMS: ${checked} 个通过，${bad} 个不一致或缺失`)
  if (bad) process.exitCode = 1
}

function gitInfo() {
  const run = (args) =>
    spawnSync('git', args, { cwd: root, encoding: 'utf8' }).stdout?.trim() ?? ''
  return {
    commit: run(['rev-parse', 'HEAD']) || 'unknown',
    dirty: run(['status', '--porcelain', '--untracked-files=no']) !== '',
  }
}
function trackedAndNewFiles() {
  const result = spawnSync(
    'git',
    ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
    { cwd: root, encoding: 'utf8', maxBuffer: 32e6 },
  )
  if (result.status !== 0) fail('读取 git 文件列表失败')
  return result.stdout.split('\0').filter(Boolean)
}
const zipPython = `
import os, sys, zipfile
source, target = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(target, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as z:
    for base, dirs, files in os.walk(source):
        dirs.sort()
        files.sort()
        for name in files:
            path = os.path.join(base, name)
            arc = 'toy-lab/' + os.path.relpath(path, source).replace(os.sep, '/')
            info = zipfile.ZipInfo.from_file(path, arc)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = (os.stat(path).st_mode & 0xFFFF) << 16
            with open(path, 'rb') as src, z.open(info, 'w') as dst:
                while True:
                    chunk = src.read(1 << 20)
                    if not chunk:
                        break
                    dst.write(chunk)
`
async function copyDirFiltered(from, to) {
  await cp(from, to, {
    recursive: true,
    filter: (src) => !['.DS_Store', '__pycache__'].includes(src.split(sep).at(-1)),
  })
}
async function packageZip(version) {
  const tmp = await mkdtemp(join(tmpdir(), 'toy-lab-release-'))
  try {
    const stage = join(tmp, 'toy-lab')
    await mkdir(stage, { recursive: true })
    // Source, docs, tests and build script come from git (tracked + new, minus ignored output).
    for (const rel of trackedAndNewFiles()) {
      if (rel.startsWith('release/')) continue
      const src = join(root, rel)
      if (!existsSync(src)) continue
      const target = join(stage, rel)
      await mkdir(dirname(target), { recursive: true })
      await cp(src, target)
    }
    // Family content, source handouts and verification evidence are kept locally and ignored by git.
    for (const dir of ['content', 'inputs', 'reports']) {
      if (existsSync(join(root, dir))) await copyDirFiltered(join(root, dir), join(stage, dir))
    }
    if (existsSync(join(root, 'tests/baseline.json'))) {
      await cp(join(root, 'tests/baseline.json'), join(stage, 'tests/baseline.json'))
    }
    const stageRelease = join(stage, 'release')
    await mkdir(stageRelease, { recursive: true })
    const needed = [apkName(version), '使用说明.txt', 'BUILD.txt', ...commands]
    for (const name of needed) {
      const candidates = [join(outDir, name), ...(commands.includes(name) ? [join(root, 'scripts', name)] : [])]
      const found = candidates.find(existsSync)
      if (!found) {
        if (name === '使用说明.txt') console.warn('提示: 缺少 release/使用说明.txt，zip 中不含使用说明')
        else fail('缺少打包文件: ' + name)
      } else {
        await cp(found, join(stageRelease, name))
      }
    }
    const target = join(outDir, zipName(version))
    await rm(target, { force: true })
    const python = process.env.PYTHON || 'python3'
    const result = spawnSync(python, ['-c', zipPython, stage, target], { stdio: 'inherit' })
    if (result.status !== 0) fail('打包 zip 失败（需要 Python 3）')
    return target
  } finally {
    await rm(tmp, { recursive: true, force: true })
  }
}

async function build(version) {
  let apkSource = option('--apk', '')
  if (apkSource) apkSource = resolve(root, apkSource)
  if (!apkSource && !has('--skip-apk')) {
    console.log('构建 Android 调试包: npm run apk')
    const result = spawnSync('npm', ['run', 'apk'], { cwd: root, stdio: 'inherit' })
    if (result.status !== 0) fail('npm run apk 失败（需要 JDK 17、Android SDK/NDK、Rust 和 Tauri CLI）')
  }
  if (!apkSource) {
    const existing = join(outDir, apkName(version))
    if (has('--skip-apk') && existsSync(buildApkPath)) apkSource = buildApkPath
    else if (existsSync(buildApkPath)) apkSource = buildApkPath
    else if (existsSync(existing)) {
      apkSource = existing
      console.log('未找到构建输出，使用已有 release APK')
    }
  }
  if (!apkSource || !existsSync(apkSource)) fail('找不到 APK: ' + (apkSource || buildApkPath))
  await mkdir(outDir, { recursive: true })
  const targetApk = join(outDir, apkName(version))
  if (resolve(apkSource) !== resolve(targetApk)) await cp(apkSource, targetApk)
  for (const name of commands) {
    const source = join(root, 'scripts', name)
    const target = join(outDir, name)
    await cp(source, target)
    await chmod(target, 0o755)
  }
  const digest = await hashFile(targetApk)
  const git = gitInfo()
  await writeFile(
    join(outDir, 'BUILD.txt'),
    `commit ${git.commit}${git.dirty ? ' (dirty)' : ''}\narm64-v8a / debug / ${version}\nSHA256 ${digest}  ${apkName(version)}\n`,
  )
  if (!existsSync(join(outDir, '使用说明.txt'))) {
    console.warn('提示: 先编写 release/使用说明.txt，当前 zip 将不含使用说明')
  }
  const zip = await packageZip(version)
  const count = await updateChecksums()
  console.log(`已生成 ${showPath(targetApk)}`)
  console.log(`已生成 ${showPath(zip)}（SHA256 ${digest.slice(0, 12)}…）`)
  console.log(`SHA256SUMS 已更新，共 ${count} 个文件`)
}

if (has('--help') || has('-h')) {
  console.log(usage)
} else if (has('--set')) {
  const i = argv.indexOf('--set')
  await setVersion(argv[i + 1] || fail('--set 需要版本号'))
  await checkVersions()
} else if (has('--check')) {
  const version = await checkVersions()
  await checkArtifacts(version)
} else if (has('--zip-only')) {
  const version = await checkVersions()
  await mkdir(outDir, { recursive: true })
  if (!existsSync(join(outDir, apkName(version)))) fail('缺少 APK: ' + join(outDir, apkName(version)))
  const zip = await packageZip(version)
  const count = await updateChecksums()
  console.log(`已重新生成 ${showPath(zip)}，SHA256SUMS 共 ${count} 个文件`)
} else {
  const version = await checkVersions()
  await build(version)
}
