import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'
import {createCommandManager, validateGitRef} from '../src/pr-collector/gitHelper.js'
import {MAX_REGEX_INPUT_LENGTH, transformStringToValue, validateRegex} from '../src/pr-collector/regexUtils.js'
import {checkExportedData, resolveConfiguration, retrieveRepositoryPath, runnerTempDir, writeCacheData, writeOutput} from '../src/utils.js'
import {Data} from '../src/releaseNotesBuilder.js'

describe('git ref validation', () => {
  test.each(['v1.0.0', 'feature/foo', 'a1b2c3d', 'HEAD', 'release-1.0'])('accepts %s', ref => {
    expect(validateGitRef(ref)).toBe(ref)
  })

  test.each(['--output=/tmp/x', '-n', '', 'v1 .0', 'a\nb', 'a\tb', 'a\x00b', 'a\x1fb'])('rejects %j', ref => {
    expect(() => validateGitRef(ref)).toThrow(/Invalid git ref/)
  })

  test('git commands never run with option-like refs and use --end-of-options', async () => {
    const git = await createCommandManager('.')
    const spy = vi.spyOn(git, 'execGit').mockResolvedValue({stdout: '', exitCode: 0})
    await expect(git.getTagCommit('--output=x')).rejects.toThrow()
    await expect(git.getDiffStats('--output=x', 'HEAD')).rejects.toThrow()
    await expect(git.getCommitsBetween('v1', '--exec=x')).rejects.toThrow()
    await expect(git.tagCreation('-x')).rejects.toThrow()
    expect(spy).not.toHaveBeenCalled()

    await git.getTagCommit('v1')
    expect(spy).toHaveBeenLastCalledWith(['rev-list', '-n', '1', '--end-of-options', 'v1'])
    await git.getDiffStats('v1', 'v2', ['src'])
    expect(spy).toHaveBeenLastCalledWith(['diff', '--numstat', '--end-of-options', 'v1..v2', '--', 'src'])
    await git.getCommitsBetween('v1', 'v2')
    expect(spy.mock.calls.at(-1)![0]).toContain('--end-of-options')
    expect(spy.mock.calls.at(-1)![0]).toContain('v1..v2')
  })
})

describe('path containment', () => {
  let workspace: string
  let temp: string
  let outside: string
  const saved = {ws: process.env.GITHUB_WORKSPACE, tmp: process.env.RUNNER_TEMP}

  beforeEach(() => {
    const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rcba-sec-')))
    workspace = path.join(base, 'ws')
    temp = path.join(base, 'tmp')
    outside = path.join(base, 'outside')
    for (const d of [workspace, temp, outside]) fs.mkdirSync(d)
    process.env.GITHUB_WORKSPACE = workspace
    process.env.RUNNER_TEMP = temp
  })

  afterEach(() => {
    if (saved.ws === undefined) delete process.env.GITHUB_WORKSPACE
    else process.env.GITHUB_WORKSPACE = saved.ws
    if (saved.tmp === undefined) delete process.env.RUNNER_TEMP
    else process.env.RUNNER_TEMP = saved.tmp
    fs.rmSync(path.dirname(workspace), {recursive: true, force: true})
  })

  test('path input', () => {
    expect(retrieveRepositoryPath('sub')).toBe(path.join(workspace, 'sub'))
    expect(() => retrieveRepositoryPath('../outside')).toThrow(/outside of the allowed/)
    expect(() => retrieveRepositoryPath(outside)).toThrow(/outside of the allowed/)
  })

  test('path input rejects symlink escape', () => {
    fs.symlinkSync(outside, path.join(workspace, 'link'))
    expect(() => retrieveRepositoryPath('link')).toThrow(/outside of the allowed/)
  })

  test('configuration input', () => {
    fs.writeFileSync(path.join(workspace, 'c.json'), '{}')
    fs.writeFileSync(path.join(outside, 'c.json'), '{}')
    expect(resolveConfiguration(workspace, 'c.json')).toBeDefined()
    expect(() => resolveConfiguration(workspace, '../outside/c.json')).toThrow(/'configuration'/)
    // RUNNER_TEMP is not allowed for configuration
    fs.writeFileSync(path.join(temp, 'c.json'), '{}')
    expect(() => resolveConfiguration(workspace, path.join(temp, 'c.json'))).toThrow(/'configuration'/)
  })

  test('outputFile input', () => {
    writeOutput(workspace, 'out.md', 'hello')
    expect(fs.readFileSync(path.join(workspace, 'out.md'), 'utf8')).toBe('hello')
    writeOutput(workspace, path.join(temp, 'out.md'), 'hello')
    expect(fs.existsSync(path.join(temp, 'out.md'))).toBe(true)
    expect(() => writeOutput(workspace, '../outside/out.md', 'x')).toThrow(/'outputFile'/)
    expect(fs.existsSync(path.join(outside, 'out.md'))).toBe(false)
  })

  test('cache input and output', () => {
    expect(() => checkExportedData(false, path.join(outside, 'cache.json'))).toThrow(/'cache'/)
    expect(() => checkExportedData(false, '../outside/cache.json')).toThrow(/'cache'/)
    expect(() => checkExportedData(false, path.join(workspace, 'missing.json'))).toThrow(/does not exist/)
    expect(() => writeCacheData({} as Data, path.join(outside, 'cache.json'))).toThrow(/'cache'/)
    expect(fs.existsSync(path.join(outside, 'cache.json'))).toBe(false)
  })

  test('cache default location uses RUNNER_TEMP, falls back to os.tmpdir() when unset', () => {
    writeCacheData({} as Data, null)
    expect(fs.existsSync(path.join(temp, 'rcba-cache.json'))).toBe(true)

    delete process.env.RUNNER_TEMP
    expect(runnerTempDir()).toBe(path.resolve(os.tmpdir()))
    const file = path.join(os.tmpdir(), 'rcba-cache.json')
    fs.rmSync(file, {force: true})
    writeCacheData({} as Data, null)
    expect(fs.existsSync(file)).toBe(true)
    fs.rmSync(file, {force: true})
  })
})

describe('regex input limit', () => {
  test('truncates oversized input before matching', () => {
    const regex = validateRegex({pattern: '^(a+)', target: '$1', method: 'replace'})!
    const long = 'a'.repeat(MAX_REGEX_INPUT_LENGTH + 100)
    expect(transformStringToValue(long, regex).length).toBe(MAX_REGEX_INPUT_LENGTH)
  })

  test('normal input is unchanged', () => {
    const regex = validateRegex({pattern: '(\\[Feature\\])', target: '$1'})!
    expect(transformStringToValue('[Feature] x', regex)).toBe('[Feature] x'.replace(/(\[Feature\])/gu, '$1'))
  })
})
