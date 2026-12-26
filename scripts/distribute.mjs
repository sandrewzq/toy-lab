// Public distribution is deliberately separate from the private archive builder.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const read = (file) => readFileSync(file, 'utf8')
const json = (file) => JSON.parse(read(file))
const run = (command, ...args) => execFileSync(command, args, { stdio: 'inherit' })
const get = (command, ...args) => execFileSync(command, args, { encoding: 'utf8' }).trim()
const sha = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')
const version = json('package.json').version
assert.match(version, /^\d+\.\d+\.\d+$/)
const tag = 'v' + version
const repo = 'sandrewzq/toy-lab'
const pin = '68e277c2ed53835d515c1d7467d5da2abe94d9f0568ad9e3cad8783812a0fd68'
const tools = join(
  process.env.ANDROID_HOME || join(homedir(), 'Library/Android/sdk'),
  'build-tools',
  '36.0.0',
)
const signer = join(tools, 'apksigner')
const unsigned =
  'src-tauri/gen/android/app/build/outputs/apk/universal/release/app-universal-release-unsigned.apk'
const directory = 'reports/' + version + '-public/'
const filename = 'ToyLab-android-arm64.apk'
const apk = directory + filename
const sums = directory + 'SHA256SUMS'
const notes = 'docs/releases/' + tag + '.md'
const checksum = () => sha(apk) + '  ' + filename + '\n'
const [major, minor, patch] = version.split('.').map(Number)
const action = process.argv[2]
assert(['build', 'check', 'publish'].includes(action))
assert.equal(json('src-tauri/tauri.conf.json').version, version)
assert.equal(json('package-lock.json').version, version)
assert.ok(read('src-tauri/Cargo.toml').includes('version = "' + version + '"'))
assert.ok(read(notes).includes(filename))
function cleanHead() {
  assert.equal(get('git', 'status', '--porcelain'), '', '先提交已经检查过的改动')
  const paths = get('git', 'ls-files', '-z').split('\0')
  for (const path of paths) {
    assert.doesNotMatch(
      path,
      /^(content|reports|release|inputs|\.tools)\/|\.(apk|pdf|zip|p12|jks|pfx|keystore|pem|idsig)$/i,
    )
  }
  return get('git', 'rev-parse', 'HEAD')
}
function verify() {
  const info = get(signer, 'verify', '--verbose', '--print-certs', apk)
  assert.ok(info.includes('Verified using v2 scheme (APK Signature Scheme v2): true'))
  assert.ok(info.includes('Signer #1 certificate SHA-256 digest: ' + pin))
  assert.ok(info.includes('Number of signers: 1'))
  const badging = get(join(tools, 'aapt'), 'dump', 'badging', apk)
  const code = major * 1000000 + minor * 1000 + patch
  assert.ok(
    badging.startsWith(`package: name='cn.home.toylab' versionCode='${code}' versionName='${version}'`),
  )
  assert.doesNotMatch(
    badging,
    /application-debuggable|android\.permission\.(INTERNET|ACCESS_LOCAL_NETWORK)/,
  )
  assert.match(badging, /^native-code: 'arm64-v8a'$/m)
  assert.match(badging, /^sdkVersion:'24'$/m)
  run(join(tools, 'zipalign'), '-c', '4', apk)
  assert.equal(read(sums), checksum())
  console.log(tag, checksum().trim())
}
if (action === 'build') {
  const head = cleanHead()
  const packs = json('content/packs.json')
  assert.deepEqual(
    packs.map((p) => p.id),
    ['magnets', 'origami', 'railway'],
  )
  const counts = packs.map((p) => json('content/' + p.id + '/index.json').items.length)
  assert.deepEqual(counts, json('docs/releases/' + tag + '.json').works)
  run('npm', 'test')
  run('npm', 'run', 'review')
  run('npm', 'run', 'tauri', '--', 'android', 'build', '--apk', '--target', 'aarch64', '--ci')
  for (const file of readdirSync('dist', { recursive: true, withFileTypes: true })) {
    if (file.isDirectory()) continue
    const name = join(file.parentPath, file.name).slice('dist/'.length)
    assert.match(
      name,
      /^(index\.html|tiles\.json|(logo|gate|crane)\.webp|assets\/index-[\w-]+\.(css|js)|content\/(packs\.json|[a-z0-9-]+\/(index\.json|works\/[a-z0-9-]+\.json|thumbs\/[a-z0-9-]+\.webp|assets\/[a-z0-9_-]+\.(png|jpg|webp)|previews\/[a-z0-9-]+\/\d+\.webp)))$/,
    )
  }
  run('npm', 'run', 'e2e')
  run('node', 'tests/layouts.mjs')
  run('node_modules/.bin/tsx', 'tests/visual.mjs', '--current')
  mkdirSync(directory, { recursive: true })
  const key = join(homedir(), '.config/toy-lab/release.p12')
  const password = execFileSync('security', [
    'find-generic-password',
    '-s',
    'cn.home.toylab.signing',
    '-a',
    'release',
    '-w',
  ])
  try {
    execFileSync(
      signer,
      [
        'sign',
        '--ks',
        key,
        '--ks-key-alias',
        'release',
        '--ks-pass',
        'stdin',
        '--v4-signing-enabled',
        'false',
        '--out',
        apk,
        unsigned,
      ],
      { input: password, stdio: ['pipe', 'inherit', 'inherit'] },
    )
  } finally {
    password.fill(0)
  }
  writeFileSync(sums, checksum())
  verify()
  assert.equal(head, cleanHead())
  writeFileSync(directory + 'build.json', JSON.stringify({ head, sha256: sha(apk), packs }, null, 2))
} else {
  verify()
  if (action === 'publish') {
    const head = cleanHead()
    const record = json(directory + 'build.json')
    assert.deepEqual(record, { head, sha256: sha(apk), packs: json('content/packs.json') })
    for (const layout of ['portrait', 'landscape']) {
      const report = json(directory + layout + '.json')
      assert.equal(report.sha256, record.sha256)
      assert.equal(report.version, version)
      assert.equal(report.layout, layout)
      assert.equal(report.offline, true)
    }
    assert.equal(get('gh', 'api', 'repos/' + repo + '/commits/main', '--jq', '.sha'), head)
    assert.equal(get('gh', 'api', 'repos/' + repo + '/commits/' + tag, '--jq', '.sha'), head)
    // Explicit asset names only. Never glob release/, reports/ or family archives.
    run(
      'gh',
      'release',
      'create',
      tag,
      apk,
      sums,
      '--repo',
      repo,
      '--verify-tag',
      '--latest',
      '--title',
      '玩具实验室 ' + version + ' · Android 离线版',
      '--notes-file',
      notes,
    )
  }
}
