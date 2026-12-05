import {Octokit} from '@octokit/rest'
import {GithubRepository} from '../src/repositories/GithubRepository.js'
import {describe, expect, test, vi} from 'vitest'

interface File {
  filename: string
  additions: number
  deletions: number
  changes: number
}

const file = (filename: string, additions: number, deletions = 0): File => ({
  filename,
  additions,
  deletions,
  changes: additions + deletions
})

const commit = (sha: string): Record<string, unknown> => ({
  sha,
  html_url: `https://github.com/mikepenz/release-changelog-builder-action/commit/${sha}`,
  author: {login: 'octocat'},
  committer: {login: 'octocat'},
  commit: {
    message: `commit ${sha}`,
    author: {name: 'The Octocat', date: '2024-01-01T00:00:00Z'},
    committer: {date: '2024-01-01T00:00:00Z'}
  }
})

// a page of the comparison, the changed files of the complete range are only included in the first page
const comparison = (totalCommits: number, commits: string[], files: File[] = []): {data: Record<string, unknown>} => ({
  data: {total_commits: totalCommits, files, commits: commits.map(commit)}
})

const githubRepository = (compareCommits: ReturnType<typeof vi.fn>, commitFiles: Record<string, File[]> = {}): GithubRepository => {
  const repository = new GithubRepository('', undefined, '.')
  const getCommit = vi.fn(async ({ref}: {ref: string}) => ({data: {files: commitFiles[ref] || []}}))
  ;(repository as unknown as {octokit: Octokit}).octokit = {repos: {compareCommits, getCommit}} as unknown as Octokit
  return repository
}

const comparedPages = (compareCommits: ReturnType<typeof vi.fn>): string[] =>
  compareCommits.mock.calls.map(([params]) => `${params.base}...${params.head} (page ${params.page})`)

describe('GitHub diff', () => {
  test('retrieves all commits of a comparison spanning multiple pages, and counts its files once', async () => {
    const compareCommits = vi
      .fn()
      .mockResolvedValueOnce(comparison(3, ['aaa', 'bbb'], [file('README.md', 3, 1), file('src/main.ts', 2)]))
      .mockResolvedValueOnce(comparison(3, ['ccc']))
    const repository = githubRepository(compareCommits)

    const diff = await repository.getDiffRemote('mikepenz', 'release-changelog-builder-action', 'v1.0.0', 'v1.1.0')

    expect(comparedPages(compareCommits)).toStrictEqual(['v1.0.0...v1.1.0 (page 1)', 'v1.0.0...v1.1.0 (page 2)'])
    expect(diff.commitInfo.map(c => c.sha)).toStrictEqual(['aaa', 'bbb', 'ccc'])
    expect(diff.commits).toStrictEqual(3)
    expect(diff.changedFiles).toStrictEqual(2)
    expect(diff.additions).toStrictEqual(5)
    expect(diff.deletions).toStrictEqual(1)
    expect(diff.changes).toStrictEqual(6)
  })

  test('stops at an empty page, even if fewer commits than announced were retrieved', async () => {
    const compareCommits = vi
      .fn()
      .mockResolvedValueOnce(comparison(5, ['aaa', 'bbb'], [file('README.md', 1)]))
      .mockResolvedValueOnce(comparison(5, []))
    const repository = githubRepository(compareCommits)

    const diff = await repository.getDiffRemote('mikepenz', 'release-changelog-builder-action', 'v1.0.0', 'v1.1.0')

    expect(compareCommits).toHaveBeenCalledTimes(2)
    expect(diff.commitInfo.map(c => c.sha)).toStrictEqual(['aaa', 'bbb'])
    expect(diff.changedFiles).toStrictEqual(1)
  })

  test('`includeOnlyPaths` counts the matching files of the complete range once, even if modified by multiple commits', async () => {
    const compareCommits = vi
      .fn()
      .mockResolvedValueOnce(
        comparison(3, ['feature', 'merge', 'docs'], [file('app/a.ts', 10, 2), file('app/b.ts', 1), file('docs/c.md', 5)])
      )
    const repository = githubRepository(compareCommits, {
      feature: [file('app/a.ts', 10, 2), file('app/b.ts', 1)],
      // the merge commit of the PR reports the same changes as the commit of the PR
      merge: [file('app/a.ts', 10, 2), file('app/b.ts', 1)],
      docs: [file('docs/c.md', 5)]
    })

    const diff = await repository.getDiffRemote('mikepenz', 'release-changelog-builder-action', 'v1.0.0', 'v1.1.0', ['app/'])

    expect(compareCommits).toHaveBeenCalledTimes(1)
    expect(diff.commitInfo.map(c => c.sha)).toStrictEqual(['feature', 'merge'])
    expect(diff.commits).toStrictEqual(2)
    expect(diff.changedFiles).toStrictEqual(2)
    expect(diff.additions).toStrictEqual(11)
    expect(diff.deletions).toStrictEqual(2)
    expect(diff.changes).toStrictEqual(13)
  })

  test('reports no changes if there are no commits between the refs', async () => {
    const compareCommits = vi.fn().mockResolvedValueOnce(comparison(0, []))
    const repository = githubRepository(compareCommits)

    const diff = await repository.getDiffRemote('mikepenz', 'release-changelog-builder-action', 'v1.0.0', 'v1.0.0', ['app/'])

    expect(compareCommits).toHaveBeenCalledTimes(1)
    expect(diff).toStrictEqual({changedFiles: 0, additions: 0, deletions: 0, changes: 0, commits: 0, commitInfo: []})
  })
})
