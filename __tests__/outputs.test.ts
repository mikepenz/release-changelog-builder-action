import moment from 'moment'
import * as core from '@actions/core'
import {buildChangelog, clear} from '../src/transform.js'
import {DefaultConfiguration} from '../src/configuration.js'
import {DefaultDiffInfo} from '../src/pr-collector/commits.js'
import {EMPTY_PULL_REQUEST_INFO, PullRequestInfo} from '../src/pr-collector/pullRequests.js'
import {GithubRepository} from '../src/repositories/GithubRepository.js'
import {describe, expect, test, vi} from 'vitest'

vi.mock('@actions/core', async importOriginal => ({
  ...(await importOriginal<typeof import('@actions/core')>()),
  setOutput: vi.fn()
}))

clear()

const pr = (number: number, labels: string[], status: 'open' | 'merged' = 'merged'): PullRequestInfo => ({
  ...EMPTY_PULL_REQUEST_INFO,
  number,
  title: `A pull request with a rather long title ${number}`,
  createdAt: moment('2024-01-01T00:00:00Z'),
  mergedAt: status === 'merged' ? moment(`2024-01-0${number}T00:00:00Z`) : undefined,
  author: 'octocat',
  labels,
  status
})

describe('Outputs', () => {
  test('PR count outputs provide the number of PRs, matching the count placeholders', async () => {
    const configuration = Object.assign({}, DefaultConfiguration)
    configuration.categories = [
      {title: '## Features', labels: ['feature']},
      {title: '## Fixes', labels: ['fix']}
    ]
    configuration.template =
      'categorized: #{{CATEGORIZED_COUNT}}, uncategorized: #{{UNCATEGORIZED_COUNT}}, open: #{{OPEN_COUNT}}, ignored: #{{IGNORED_COUNT}}'

    // categorized: 1, 2, 5 | uncategorized: 3, 6 | open: 5 | ignored: 4, 7, 8, 9
    const prs = [
      pr(1, ['feature']),
      pr(2, ['fix']),
      pr(3, ['other']),
      pr(4, ['fix', 'ignore']),
      pr(5, ['feature'], 'open'),
      pr(6, []),
      pr(7, ['ignore']),
      pr(8, ['ignore']),
      pr(9, ['feature', 'ignore'])
    ]

    const changelog = buildChangelog(DefaultDiffInfo, prs, {
      owner: 'mikepenz',
      repo: 'release-changelog-builder-action',
      fromTag: {name: 'v1.0.0'},
      toTag: {name: 'v1.1.0'},
      includeOpen: true,
      failOnError: false,
      fetchReviewers: false,
      fetchReleaseInformation: false,
      fetchReviews: false,
      mode: 'PR',
      configuration,
      repositoryUtils: new GithubRepository('', undefined, '.')
    })

    expect(changelog).toStrictEqual('categorized: 3, uncategorized: 2, open: 1, ignored: 4')
    expect(core.setOutput).toHaveBeenCalledWith('categorized_prs', 3)
    expect(core.setOutput).toHaveBeenCalledWith('uncategorized_prs', 2)
    expect(core.setOutput).toHaveBeenCalledWith('open_prs', 1)
    expect(core.setOutput).toHaveBeenCalledWith('ignored_prs', 4)
  })
})
