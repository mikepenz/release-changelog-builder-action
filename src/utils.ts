import * as core from '@actions/core'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import {Configuration, DefaultCommitConfiguration, DefaultConfiguration, Placeholder} from './configuration.js'
import moment from 'moment'
import {DiffInfo} from './pr-collector/commits.js'
import {PullRequestInfo} from './pr-collector/pullRequests.js'
import {Data, ReleaseNotesOptions} from './releaseNotesBuilder.js'
import {env} from 'process'

/**
 * Resolves symlinks for the given path. If the path (or its tail) does not exist yet, the closest existing
 * ancestor is resolved and the remaining segments are appended.
 */
function realpathLenient(target: string): string {
  const resolved = path.resolve(target)
  const pending: string[] = []
  let current = resolved
  // eslint-disable-next-line no-constant-condition
  while (true) {
    try {
      const real = fs.realpathSync(current)
      return pending.length > 0 ? path.join(real, ...pending.reverse()) : real
    } catch {
      const parent = path.dirname(current)
      if (parent === current) {
        return resolved
      }
      pending.push(path.basename(current))
      current = parent
    }
  }
}

function isInside(root: string, candidate: string): boolean {
  const rel = path.relative(root, candidate)
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))
}

/**
 * The workspace root; falls back to the current working directory if `GITHUB_WORKSPACE` is not defined.
 */
function workspaceRoot(): string {
  return path.resolve(env.GITHUB_WORKSPACE || process.cwd())
}

/**
 * The runner temp directory; falls back to the OS temp directory if `RUNNER_TEMP` is not defined.
 */
export function runnerTempDir(): string {
  return path.resolve(env.RUNNER_TEMP || os.tmpdir())
}

/**
 * Ensures the (symlink resolved) target is located within `GITHUB_WORKSPACE`, or optionally `RUNNER_TEMP`.
 * Throws a descriptive error otherwise. Returns the resolved (not realpath'd) absolute path.
 */
export function assertPathInAllowedRoots(target: string, inputName: string, allowRunnerTemp: boolean): string {
  const resolved = path.resolve(target)
  const real = realpathLenient(resolved)
  const roots = [workspaceRoot()]
  if (allowRunnerTemp) {
    roots.push(runnerTempDir())
  }
  for (const root of roots) {
    if (isInside(realpathLenient(root), real)) {
      return resolved
    }
  }
  throw new Error(
    `💥 The '${inputName}' input ('${target}') resolves to '${real}', which is outside of the allowed ${
      allowRunnerTemp ? 'GITHUB_WORKSPACE or RUNNER_TEMP' : 'GITHUB_WORKSPACE'
    } directory.`
  )
}

/**
 * Resolves the repository path, relatively to the GITHUB_WORKSPACE
 */
export function retrieveRepositoryPath(providedPath: string): string {
  let githubWorkspacePath = process.env['GITHUB_WORKSPACE']
  if (!githubWorkspacePath) {
    throw new Error('GITHUB_WORKSPACE not defined')
  }
  githubWorkspacePath = path.resolve(githubWorkspacePath)
  core.debug(`GITHUB_WORKSPACE = '${githubWorkspacePath}'`)

  let repositoryPath = providedPath || '.'
  repositoryPath = path.resolve(githubWorkspacePath, repositoryPath)
  assertPathInAllowedRoots(repositoryPath, 'path', false)
  core.debug(`repositoryPath = '${repositoryPath}'`)
  return repositoryPath
}

export function writeCacheData(data: Data, cacheOutput: string | null): void {
  let cacheFile: string

  if (cacheOutput && !cacheOutput.startsWith('{')) {
    // legacy handling, originally we allowed cache as direct string.
    // However, this can result in a "Argument list too long" exception for very long caches
    cacheFile = assertPathInAllowedRoots(cacheOutput, 'cache', true)
  } else {
    const tempDir = runnerTempDir()
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, {recursive: true})
    }
    cacheFile = path.join(tempDir, 'rcba-cache.json')
    core.debug(`Defined cacheFile as ${cacheFile}`)
  }

  try {
    // use replacer to not cache the repositoryUtils (as that would contain token information)
    fs.writeFileSync(cacheFile, JSON.stringify(data, replacer))
    core.setOutput(`cache`, cacheFile)
  } catch (error) {
    core.warning(`Failed to write cache file. (${error})`)
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function replacer(key: string, value: any): any {
  if (key === 'repositoryUtils') return undefined
  if (key === 'token') return undefined
  else return value
}

/**
 * Retrieves the exported information from a previous run of the `release-changelog-builder-action`.
 * If available, return a [ReleaseNotesData].
 */
export function checkExportedData(exportCache: boolean, cacheInput: string | null): Data | null {
  if (exportCache) {
    return null
  }
  if (cacheInput) {
    // legacy handling, originally we allowed cache as direct string.
    // However, this can result in a "Argument list too long" exception for very long caches
    const legacyJsonCache = cacheInput.startsWith('{')

    let cache: Data
    if (legacyJsonCache) {
      cache = JSON.parse(cacheInput)
    } else {
      const cachePath = assertPathInAllowedRoots(cacheInput, 'cache', true)
      if (!fs.existsSync(cachePath)) {
        throw new Error(`💥 The provided cache file does not exist`)
      } else {
        cache = JSON.parse(fs.readFileSync(cachePath, 'utf8'))
      }
    }

    const diffInfo: DiffInfo = cache.diffInfo
    const mergedPullRequests: PullRequestInfo[] = cache.mergedPullRequests

    for (const pr of mergedPullRequests) {
      pr.createdAt = moment(pr.createdAt)
      if (pr.mergedAt) {
        pr.mergedAt = moment(pr.mergedAt)
      }

      if (pr.reviews) {
        for (const review of pr.reviews) {
          if (review.submittedAt) {
            review.submittedAt = moment(review.submittedAt)
          }
        }
      }
    }

    const options: ReleaseNotesOptions = cache.options

    if (options.fromTag.date) {
      options.fromTag.date = moment(options.fromTag.date)
    }
    if (options.toTag.date) {
      options.toTag.date = moment(options.toTag.date)
    }

    // Handle backwards compatibility for addition of `commit_template` in COMMIT and HYBRID mode
    // If there is no provided commit_template, fallback to the provided pr_template,
    // and if that is not provided either, fallback to the default commit_template
    const {mode, configuration} = options
    const prTemplate = configuration?.pr_template
    const commitTemplate = configuration?.commit_template
    if ((mode === 'COMMIT' || mode === 'HYBRID') && !commitTemplate) {
      options.configuration.commit_template = prTemplate || DefaultConfiguration.commit_template
    }

    return {
      diffInfo,
      mergedPullRequests,
      options
    }
  } else {
    return null
  }
}

export function resolveMode(mode: string | undefined, commitMode: boolean): 'PR' | 'COMMIT' | 'HYBRID' {
  if (commitMode) {
    return 'COMMIT'
  }

  if (mode !== undefined) {
    const upperCaseMode = mode.toUpperCase()
    if (upperCaseMode === 'COMMIT') {
      return 'COMMIT'
    } else if (upperCaseMode === 'HYBRID') {
      return 'HYBRID'
    }
  }

  return 'PR'
}

/**
 * Retrieves the configuration given the file path, if not found it will fallback to the `DefaultConfiguration`
 */
export function resolveConfiguration(githubWorkspacePath: string, configurationFile: string): Configuration | undefined {
  if (configurationFile) {
    const configurationPath = assertPathInAllowedRoots(path.resolve(githubWorkspacePath, configurationFile), 'configuration', false)
    core.debug(`configurationPath = '${configurationPath}'`)
    const providedConfiguration = readConfiguration(configurationPath)
    if (providedConfiguration) {
      const configuration = providedConfiguration
      core.info(`ℹ️ Configuration successfully loaded.`)
      if (core.isDebug()) {
        core.debug(`configuration = ${JSON.stringify(configuration)}`)
      }
      return configuration
    } else {
      core.debug(`Configuration file could not be read.`)
    }
  } else {
    core.debug(`Configuration file not provided.`)
  }
  return undefined
}

/**
 * Reads in the configuration from the JSON file
 */
function readConfiguration(filename: string): Configuration | undefined {
  try {
    const rawdata = fs.readFileSync(filename, 'utf8')
    if (rawdata) {
      return parseConfiguration(rawdata)
    }
  } catch (error) {
    core.debug(`Failed to load configuration due to: ${error}`)
  }
  core.info(`⚠️ Configuration provided, but it couldn't be found. Fallback to Defaults.`)
  return undefined
}
/**
 * Parses the configuration from the JSON file
 */
export function parseConfiguration(config: string): Configuration | undefined {
  try {
    // for compatibility with the `yml` file we require to use `#{{}}` instead of `${{}}` - replace it here.
    return JSON.parse(config.replace(/\${{/g, '#{{'))
  } catch (error) {
    core.info(`⚠️ Configuration provided, but it couldn't be parsed. Fallback to Defaults.`)
    core.debug(`Error parsing configuration: ${error}`)
    return undefined
  }
}

/**
 * Merges the configurations, will fallback to the DefaultConfiguration value
 */
export function mergeConfiguration(jc?: Configuration, fc?: Configuration, mode?: 'PR' | 'COMMIT' | 'HYBRID'): Configuration {
  let def: Configuration
  if (mode === 'COMMIT') {
    def = DefaultCommitConfiguration
  } else {
    def = DefaultConfiguration
  }

  // Handle backwards compatibility for addition of `commit_template` in COMMIT and HYBRID mode
  // If there is no provided commit_template, fallback to the provided pr_template,
  // and if that is not provided either, fallback to the default commit_template
  const prTemplate = jc?.pr_template || fc?.pr_template
  let commitTemplate = jc?.commit_template || fc?.commit_template
  if ((mode === 'COMMIT' || mode === 'HYBRID') && !commitTemplate) {
    if (prTemplate) {
      commitTemplate = prTemplate
    } else {
      commitTemplate = def.commit_template
    }
  }

  return {
    max_tags_to_fetch: jc?.max_tags_to_fetch || fc?.max_tags_to_fetch || def.max_tags_to_fetch,
    max_pull_requests: jc?.max_pull_requests || fc?.max_pull_requests || def.max_pull_requests,
    max_back_track_time_days: jc?.max_back_track_time_days || fc?.max_back_track_time_days || def.max_back_track_time_days,
    exclude_merge_branches: jc?.exclude_merge_branches || fc?.exclude_merge_branches || def.exclude_merge_branches,
    sort: jc?.sort || fc?.sort || def.sort,
    template: jc?.template || fc?.template || def.template,
    pr_template: prTemplate || def.pr_template,
    commit_template: commitTemplate || def.commit_template,
    empty_template: jc?.empty_template || fc?.empty_template || def.empty_template,
    categories: jc?.categories || fc?.categories || def.categories,
    ignore_labels: jc?.ignore_labels || fc?.ignore_labels || def.ignore_labels,
    label_extractor: jc?.label_extractor || fc?.label_extractor || def.label_extractor,
    duplicate_filter: jc?.duplicate_filter || fc?.duplicate_filter || def.duplicate_filter,
    reference: jc?.reference || fc?.reference || def.reference,
    transformers: jc?.transformers || fc?.transformers || def.transformers,
    tag_resolver: jc?.tag_resolver || fc?.tag_resolver || def.tag_resolver,
    base_branches: jc?.base_branches || fc?.base_branches || def.base_branches,
    custom_placeholders: jc?.custom_placeholders || fc?.custom_placeholders || def.custom_placeholders,
    trim_values: jc?.trim_values || fc?.trim_values || def.trim_values
  }
}

/**
 * Writes the changelog to the given the file
 */
export function writeOutput(githubWorkspacePath: string, outputFile: string, changelog: string | null): void {
  if (outputFile && changelog) {
    const outputPath = assertPathInAllowedRoots(path.resolve(githubWorkspacePath, outputFile), 'outputFile', true)
    core.debug(`outputPath = '${outputPath}'`)
    try {
      fs.writeFileSync(outputPath, changelog)
    } catch (error: any /* eslint-disable-line @typescript-eslint/no-explicit-any */) {
      core.warning(`⚠️ Could not write the file to disk - ${error.message}`)
    }
  }
}

export function createOrSet<T>(map: Map<string, T[]>, key: string, value: T): void {
  const entry = map.get(key)
  if (!entry) {
    map.set(key, [value])
  } else {
    entry.push(value)
  }
}

/**
 * Groups an array of Placeholder objects by their source attribute.
 *
 * @param {Placeholder[]} placeholders - An array of Placeholder objects to be grouped.
 * @returns {Map<string, Placeholder[]>} A map where the key is the source attribute of the Placeholder objects,
 * and the value is an array of Placeholder objects that share the same source attribute.
 */
export function groupPlaceholders(placeholders: Placeholder[]): Map<string, Placeholder[]> {
  const map = new Map<string, Placeholder[]>()
  for (const ph of placeholders) {
    const key = ph.source
    const entry = map.get(key)
    if (entry === undefined) {
      map.set(key, [ph])
    } else {
      entry.push(ph)
    }
  }
  return map
}

export function haveCommonElements(arr1: string[], arr2: Set<string>): boolean {
  return arr1.some(item => arr2.has(item))
}

export function haveCommonElementsArr(arr1: string[], arr2: string[]): boolean {
  return haveCommonElements(arr1, new Set(arr2))
}

export function haveEveryElements(arr1: string[], arr2: Set<string>): boolean {
  return arr1.every(item => arr2.has(item))
}

export function haveEveryElementsArr(arr1: string[], arr2: string[]): boolean {
  return haveEveryElements(arr1, new Set(arr2))
}

export function mergeMaps<T, U>(map1: Map<T, U>, map2: Map<T, U>): Map<T, U> {
  return new Map<T, U>([...map1, ...map2])
}
