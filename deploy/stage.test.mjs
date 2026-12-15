// Safety checks use fake executables only: no database, JVM or service starts.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'

function fixture(t) {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'a4f-stage-test-')))
    t.after(() => rmSync(root, { recursive: true, force: true }))
    const stage = join(root, 'a4f-stage')
    const bin = join(root, 'fake-bin')
    mkdirSync(stage)
    mkdirSync(bin)
    const script = join(stage, 'stage.sh')
    copyFileSync(fileURLToPath(new URL('./stage.sh', import.meta.url)), script)
    const mock = `#!${process.execPath}
import { basename } from 'node:path'
import { existsSync, writeFileSync } from 'node:fs'
const name = basename(process.argv[1]).replace(/\\.mjs$/, '')
const args = process.argv.slice(2).join(' ')
if (name === 'ss') {
  for (const port of (process.env.FAKE_PORTS || '').split(',').filter(Boolean).filter(p => p !== '3301' || !existsSync(process.env.FAKE_STOP_FILE)))
    console.log('LISTEN 0 128 127.0.0.1:' + port + ' 0.0.0.0:*')
} else if (name === 'mongo') {
  if (args.includes('getCmdLineOpts')) console.log(process.env.FAKE_DB_PATH)
  else if (args.includes('getCollectionNames')) console.log(process.env.FAKE_COLLECTIONS || '0')
  else if (args.includes('db.shutdownServer({force: true})')) {
    writeFileSync(process.env.FAKE_STOP_FILE, 'stopped')
    console.log('staging shutdown requested')
    process.exit(1) // Expected disconnection can produce a nonzero shell exit.
  }
  else throw new Error('Unexpected Mongo operation: ' + args)
} else if (name === 'node') console.log(process.env.FAKE_NODE_VERSION || 'v24.22.1')
else if (name === 'java') console.error('openjdk version "17.0.21"')
else if (name === 'npm') console.log('npm args: ' + args)
else if (name === 'readlink') console.log(process.env.FAKE_PROCESS_CWD)
else throw new Error('Unexpected executable: ' + name)
`
    for (const name of ['ss', 'mongo', 'node', 'java', 'npm', 'mongod', 'mongorestore', 'readlink']) {
        writeFileSync(join(bin, `${name}.mjs`), mock, { mode: 0o755 })
        symlinkSync(`${name}.mjs`, join(bin, name))
    }
    const env = {
        ...process.env,
        PATH: `${bin}:${process.env.PATH}`,
        STAGE_NODE: join(bin, 'node'),
        STAGE_NPM: join(bin, 'npm'),
        STAGE_JAVA: join(bin, 'java'),
        STAGE_MONGO: join(bin, 'mongo'),
        STAGE_MONGORESTORE: join(bin, 'mongorestore'),
        FAKE_DB_PATH: join(stage, 'db'),
        FAKE_STOP_FILE: join(stage, 'mock-mongo-stopped')
    }
    return {
        stage,
        run: (args, overrides = {}) => spawnSync('/bin/bash', [script, ...args], {
            env: { ...env, ...overrides }, encoding: 'utf8', timeout: 5000
        })
    }
}

function rejected(result, message) {
    assert.equal(result.error, undefined)
    assert.equal(result.status, 1, result.stdout + result.stderr)
    assert.match(result.stderr, message)
}

test('refuses a symlink to a database outside staging', t => {
    const f = fixture(t)
    symlinkSync(tmpdir(), join(f.stage, 'db'))
    rejected(f.run(['status']), /db must not be a symlink/)
})

test('refuses an existing bundle instead of deleting it', t => {
    const f = fixture(t)
    writeFileSync(join(f.stage, 'mongod'), '#!/bin/bash\nexit 99\n', { mode: 0o755 })
    mkdirSync(join(f.stage, 'bundle'))
    rejected(f.run(['setup']), /bundle exists/)
})

test('refuses occupied ports before starting a database', t => {
    const f = fixture(t)
    rejected(f.run(['db'], { FAKE_PORTS: '3301' }), /port 3301 is occupied/)
})

test('refuses to shut down a database with a different dbpath', t => {
    const f = fixture(t)
    rejected(f.run(['down'], { FAKE_PORTS: '3301', FAKE_DB_PATH: '/not-staging/db' }), /not using this staging database/)
})

test('shuts down the verified single-node staging replica set despite shell disconnect', t => {
    const f = fixture(t)
    const result = f.run(['down'], { FAKE_PORTS: '3301' })
    assert.equal(result.error, undefined)
    assert.equal(result.status, 0, result.stdout + result.stderr)
    assert.match(result.stdout, /staging shutdown requested/)
})

for (const allowed of [true, false]) {
    test(`PID guard ${allowed ? 'accepts Meteor server cwd' : 'rejects an unrelated cwd'}`, t => {
        const f = fixture(t)
        const shellEnv = join(f.stage, 'mock-signals.sh')
        // Replace the Bash builtin only in this test shell: no real PID is signalled.
        writeFileSync(shellEnv, 'MOCK_STOPPED=0\nkill() { if [ "$1" = "-0" ]; then [ "$MOCK_STOPPED" = "0" ]; else MOCK_STOPPED=1; fi; }\n')
        writeFileSync(join(f.stage, 'app.pid'), '123456\n')
        const result = f.run(['down'], {
            BASH_ENV: shellEnv,
            FAKE_PROCESS_CWD: allowed ? join(f.stage, 'bundle', 'programs', 'server') : '/unrelated/app'
        })
        if (allowed) {
            assert.equal(result.error, undefined)
            assert.equal(result.status, 0, result.stdout + result.stderr)
        } else {
            rejected(result, /refusing to stop non-staging process/)
        }
    })
}

test('refuses restoration into an existing database', t => {
    const f = fixture(t)
    const dump = join(f.stage, 'copy.gz')
    writeFileSync(dump, 'not a real dump')
    rejected(f.run(['restore', dump], { FAKE_COLLECTIONS: '4' }), /requires an empty staging database/)
})

test('refuses the wrong Node version before starting services', t => {
    const f = fixture(t)
    mkdirSync(join(f.stage, 'bundle'))
    writeFileSync(join(f.stage, 'bundle', '.node_version.txt'), 'v24.22.1\n')
    rejected(f.run(['up'], { FAKE_NODE_VERSION: 'v22.0.0' }), /Node must match/)
})

test('setup uses install for the generated Meteor bundle, not ci', t => {
    const f = fixture(t)
    const source = join(f.stage, 'archive-source')
    mkdirSync(join(source, 'bundle', 'programs', 'server'), { recursive: true })
    writeFileSync(join(source, 'bundle', '.node_version.txt'), 'v24.22.1\n')
    writeFileSync(join(f.stage, 'mongod'), '#!/bin/bash\nexit 99\n', { mode: 0o755 })
    const archive = spawnSync('tar', ['-czf', join(f.stage, 'meteor.tar.gz'), '-C', source, 'bundle'])
    assert.equal(archive.status, 0)
    const result = f.run(['setup'])
    assert.equal(result.status, 0, result.stdout + result.stderr)
    assert.match(result.stdout, /npm args: install --omit=dev --cache /)
    assert.doesNotMatch(result.stdout, /npm args: ci/)
})
