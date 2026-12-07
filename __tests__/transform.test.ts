import {buildChangelog} from '../src/transform.js'
import moment from 'moment'
import {Configuration, DefaultConfiguration} from '../src/configuration.js'
import {PullRequestInfo} from '../src/pr-collector/pullRequests.js'
import {DefaultDiffInfo} from '../src/pr-collector/commits.js'
import {GithubRepository} from '../src/repositories/GithubRepository.js'
import {GiteaRepository} from '../src/repositories/GiteaRepository.js'
import {clear} from '../src/transform.js'
import {expect, test} from 'vitest'
import {BaseRepository} from '../src/repositories/BaseRepository.js'

clear()

const buildChangelogTest = (config: Configuration, prs: PullRequestInfo[], repositoryUtils: BaseRepository): string => {
  return buildChangelog(DefaultDiffInfo, prs, {
    owner: 'mikepenz',
    repo: 'test-repo',
    fromTag: {name: '1.0.0'},
    toTag: {name: '2.0.0'},
    includeOpen: false,
    failOnError: false,
    fetchReviewers: false,
    fetchReleaseInformation: false,
    fetchReviews: false,
    mode: 'PR',
    configuration: config,
    repositoryUtils
  })
}

const configuration = Object.assign({}, DefaultConfiguration)
configuration.categories = [
  {
    title: '## 🚀 Features',
    labels: ['[Feature]']
  },
  {
    title: '## 🐛 Fixes',
    labels: ['[Bug]', '[Issue]']
  },
  {
    title: '## 🧪 Tests',
    labels: ['[Test]']
  },
  {
    title: '## 🧪 Others',
    labels: ['[Other]']
  }
]

// list of PRs without labels assigned (extract from title)
const mergedPullRequests: PullRequestInfo[] = []
mergedPullRequests.push(
  {
    number: 1,
    title: '[Feature][AB-1234] - this is a PR 1 title message',
    htmlURL: '',
    baseBranch: '',
    createdAt: moment(),
    mergedAt: moment(),
    mergeCommitSha: 'sha1',
    author: 'Mike',
    authorName: 'Mike',
    repoName: 'test-repo',
    labels: [],
    milestone: '',
    body: 'no magic body1 for this matter',
    assignees: [],
    requestedReviewers: [],
    approvedReviewers: [],
    status: 'merged'
  },
  {
    number: 2,
    title: '[Issue][AB-4321] - this is a PR 2 title message',
    htmlURL: '',
    baseBranch: '',
    createdAt: moment(),
    mergedAt: moment(),
    mergeCommitSha: 'sha1',
    author: 'Mike',
    authorName: 'Mike',
    repoName: 'test-repo',
    labels: [],
    milestone: '',
    body: 'no magic body2 for this matter',
    assignees: [],
    requestedReviewers: [],
    approvedReviewers: [],
    status: 'merged'
  },
  {
    number: 3,
    title: '[Issue][Feature][AB-1234321] - this is a PR 3 title message',
    htmlURL: '',
    baseBranch: '',
    createdAt: moment(),
    mergedAt: moment(),
    mergeCommitSha: 'sha1',
    author: 'Mike',
    authorName: 'Mike',
    repoName: 'test-repo',
    labels: [],
    milestone: '',
    body: 'no magic body3 for this matter',
    assignees: [],
    requestedReviewers: [],
    approvedReviewers: [],
    status: 'merged'
  },
  {
    number: 4,
    title: '[AB-404] - not found label',
    htmlURL: '',
    baseBranch: '',
    createdAt: moment(),
    mergedAt: moment(),
    mergeCommitSha: 'sha1',
    author: 'Mike',
    authorName: 'Mike',
    repoName: 'test-repo',
    labels: [],
    milestone: '',
    body: 'no magic body4 for this matter',
    assignees: [],
    requestedReviewers: [],
    approvedReviewers: [],
    status: 'merged'
  }
)

const pullRequestWithLabelInBody: PullRequestInfo = {
  number: 5,
  title: 'label in body',
  htmlURL: '',
  baseBranch: '',
  createdAt: moment(),
  mergedAt: moment(),
  mergeCommitSha: 'sha1',
  author: 'Mike',
  authorName: 'Mike',
  repoName: 'test-repo',
  labels: [],
  milestone: '',
  body: '[Issue][Feature][AB-1234321] - no magic body for this matter',
  assignees: [],
  requestedReviewers: [],
  approvedReviewers: [],
  status: 'merged'
}

const openPullRequest: PullRequestInfo = {
  number: 6,
  title: 'Still pending open pull request',
  htmlURL: '',
  baseBranch: '',
  createdAt: moment(),
  mergedAt: moment(),
  mergeCommitSha: 'sha1',
  author: 'Mike',
  authorName: 'Mike',
  repoName: 'test-repo',
  labels: [],
  milestone: '',
  body: 'Some fancy body message',
  assignees: [],
  requestedReviewers: [],
  approvedReviewers: [],
  status: 'open'
}

test('Extract label from title, combined regex', async () => {
  configuration.label_extractor = [
    {
      pattern: '.*(\\[Feature\\]|\\[Issue\\]).*',
      target: '$1',
      on_property: 'title'
    }
  ]
  expect(buildChangelogTest(configuration, mergedPullRequests, repositoryUtils)).toStrictEqual(
    `## 🚀 Features\n\n- [Feature][AB-1234] - this is a PR 1 title message\n   - PR: #1\n- [Issue][Feature][AB-1234321] - this is a PR 3 title message\n   - PR: #3\n\n## 🐛 Fixes\n\n- [Issue][AB-4321] - this is a PR 2 title message\n   - PR: #2\n\n`
  )
})

test('Extract label from title and body, combined regex', async () => {
  configuration.label_extractor = [
    {
      pattern: '.*(\\[Feature\\]|\\[Issue\\]).*',
      target: '$1',
      on_property: ['title', 'body']
    }
  ]

  let prs = Array.from(mergedPullRequests)
  prs.push(pullRequestWithLabelInBody)
  expect(buildChangelogTest(configuration, prs, repositoryUtils)).toStrictEqual(
    `## 🚀 Features\n\n- [Feature][AB-1234] - this is a PR 1 title message\n   - PR: #1\n- [Issue][Feature][AB-1234321] - this is a PR 3 title message\n   - PR: #3\n- label in body\n   - PR: #5\n\n## 🐛 Fixes\n\n- [Issue][AB-4321] - this is a PR 2 title message\n   - PR: #2\n\n`
  )
})

test('Extract label from title, split regex', async () => {
  configuration.label_extractor = [
    {
      pattern: '.*(\\[Feature\\]).*',
      target: '$1',
      on_property: 'title'
    },
    {
      pattern: '.*(\\[Issue\\]).*',
      target: '$1',
      on_property: 'title'
    }
  ]

  expect(buildChangelogTest(configuration, mergedPullRequests, repositoryUtils)).toStrictEqual(
    `## 🚀 Features\n\n- [Feature][AB-1234] - this is a PR 1 title message\n   - PR: #1\n- [Issue][Feature][AB-1234321] - this is a PR 3 title message\n   - PR: #3\n\n## 🐛 Fixes\n\n- [Issue][AB-4321] - this is a PR 2 title message\n   - PR: #2\n- [Issue][Feature][AB-1234321] - this is a PR 3 title message\n   - PR: #3\n\n`
  )
})

test('Extract label from title, match', async () => {
  configuration.label_extractor = [
    {
      pattern: '\\[Feature\\]',
      on_property: 'title',
      method: 'match'
    },
    {
      pattern: '\\[Issue\\]',
      on_property: 'title',
      method: 'match'
    }
  ]
  expect(buildChangelogTest(configuration, mergedPullRequests, repositoryUtils)).toStrictEqual(
    `## 🚀 Features\n\n- [Feature][AB-1234] - this is a PR 1 title message\n   - PR: #1\n- [Issue][Feature][AB-1234321] - this is a PR 3 title message\n   - PR: #3\n\n## 🐛 Fixes\n\n- [Issue][AB-4321] - this is a PR 2 title message\n   - PR: #2\n- [Issue][Feature][AB-1234321] - this is a PR 3 title message\n   - PR: #3\n\n`
  )
})

test('Extract label from title, match multiple', async () => {
  configuration.label_extractor = [
    {
      pattern: '\\[Feature\\]|\\[Issue\\]',
      on_property: 'title',
      method: 'match'
    }
  ]
  expect(buildChangelogTest(configuration, mergedPullRequests, repositoryUtils)).toStrictEqual(
    `## 🚀 Features\n\n- [Feature][AB-1234] - this is a PR 1 title message\n   - PR: #1\n- [Issue][Feature][AB-1234321] - this is a PR 3 title message\n   - PR: #3\n\n## 🐛 Fixes\n\n- [Issue][AB-4321] - this is a PR 2 title message\n   - PR: #2\n- [Issue][Feature][AB-1234321] - this is a PR 3 title message\n   - PR: #3\n\n`
  )
})

test('Extract label from title, match multiple, custon non matching label', async () => {
  configuration.label_extractor = [
    {
      pattern: '\\[Feature\\]|\\[Issue\\]',
      on_property: 'title',
      method: 'match',
      on_empty: '[Other]'
    }
  ]
  expect(buildChangelogTest(configuration, mergedPullRequests, repositoryUtils)).toStrictEqual(
    `## 🚀 Features\n\n- [Feature][AB-1234] - this is a PR 1 title message\n   - PR: #1\n- [Issue][Feature][AB-1234321] - this is a PR 3 title message\n   - PR: #3\n\n## 🐛 Fixes\n\n- [Issue][AB-4321] - this is a PR 2 title message\n   - PR: #2\n- [Issue][Feature][AB-1234321] - this is a PR 3 title message\n   - PR: #3\n\n## 🧪 Others\n\n- [AB-404] - not found label\n   - PR: #4\n\n`
  )
})

// test set of PRs with lables predefined
const pullRequestsWithLabels: PullRequestInfo[] = []
pullRequestsWithLabels.push(
  {
    number: 1,
    title: '[ABC-1234] - this is a PR 1 title message',
    htmlURL: '',
    baseBranch: '',
    createdAt: moment(),
    mergedAt: moment(),
    mergeCommitSha: 'sha1-1',
    author: 'Mike',
    authorName: 'Mike',
    repoName: 'test-repo',
    labels: ['feature'],
    milestone: '',
    body: 'no magic body for this matter',
    assignees: [],
    requestedReviewers: [],
    approvedReviewers: [],
    status: 'merged'
  },
  {
    number: 2,
    title: '[ABC-4321] - this is a PR 2 title message',
    htmlURL: '',
    baseBranch: '',
    createdAt: moment(),
    mergedAt: moment(),
    mergeCommitSha: 'sha1-2',
    author: 'Mike',
    authorName: 'Mike',
    repoName: 'test-repo',
    labels: ['issue', 'fix'],
    milestone: '',
    body: 'no magic body for this matter - #1',
    assignees: [],
    requestedReviewers: [],
    approvedReviewers: [],
    status: 'merged'
  },
  {
    number: 3,
    title: '[ABC-1234] - this is a PR 3 title message',
    htmlURL: '',
    baseBranch: '',
    createdAt: moment(),
    mergedAt: moment().add(1, 'days'),
    mergeCommitSha: 'sha1-3',
    author: 'Mike',
    authorName: 'Mike',
    repoName: 'test-repo',
    labels: ['issue', 'feature', 'fix'],
    milestone: '',
    body: 'no magic body for this matter',
    assignees: [],
    requestedReviewers: [],
    approvedReviewers: [],
    status: 'merged'
  },
  {
    number: 4,
    title: '[AB-404] - not found label',
    htmlURL: '',
    baseBranch: '',
    createdAt: moment(),
    mergedAt: moment(),
    mergeCommitSha: 'sha1-4',
    author: 'Mike',
    authorName: 'Mike',
    repoName: 'test-repo',
    labels: [''],
    milestone: '',
    body: 'no magic body for this matter',
    assignees: [],
    requestedReviewers: [],
    approvedReviewers: [],
    status: 'merged'
  }
)

const openPullRequestsWithLabels: PullRequestInfo[] = []
openPullRequestsWithLabels.push(
  {
    number: 6,
    title: 'Still pending open pull request (Current)',
    htmlURL: '',
    baseBranch: '',
    createdAt: moment(),
    mergedAt: moment(),
    mergeCommitSha: 'sha1',
    author: 'Mike',
    authorName: 'Mike',
    repoName: 'test-repo',
    labels: ['feature'],
    milestone: '',
    body: 'Some fancy body message',
    assignees: [],
    requestedReviewers: [],
    approvedReviewers: [],
    status: 'open'
  },
  {
    number: 7,
    title: 'Still pending open pull request',
    htmlURL: '',
    baseBranch: '',
    createdAt: moment(),
    mergedAt: moment(),
    mergeCommitSha: 'sha1',
    author: 'Mike',
    authorName: 'Mike',
    repoName: 'test-repo',
    labels: [],
    milestone: '',
    body: 'Some fancy body message',
    assignees: [],
    requestedReviewers: [],
    approvedReviewers: [],
    status: 'open'
  }
)

test('Match multiple labels exhaustive for category', async () => {
  const customConfig = Object.assign({}, DefaultConfiguration)
  customConfig.categories = [
    {
      title: '## 🚀 Features and 🐛 Issues',
      labels: ['Feature', 'Issue'],
      exhaustive: true
    },
    {
      title: '## 🚀 Features',
      labels: ['Feature', 'Feature2'],
      exhaustive: true
    },
    {
      title: '## 🐛 Fixes',
      labels: ['Issue', 'Issue2'],
      exhaustive: true
    }
  ]
  expect(buildChangelogTest(customConfig, pullRequestsWithLabels, repositoryUtils)).toStrictEqual(
    `## 🚀 Features and 🐛 Issues\n\n- [ABC-1234] - this is a PR 3 title message\n   - PR: #3\n\n`
  )
})

test('Deduplicate duplicated PRs', async () => {
  const customConfig = Object.assign({}, DefaultConfiguration)
  customConfig.categories.pop() // drop `uncategorized` category
  customConfig.duplicate_filter = {
    pattern: '\\[ABC-....\\]',
    on_property: 'title',
    method: 'match'
  }
  expect(buildChangelogTest(customConfig, pullRequestsWithLabels, repositoryUtils)).toStrictEqual(
    `## 🚀 Features\n\n- [ABC-1234] - this is a PR 3 title message\n   - PR: #3\n\n## 🐛 Fixes\n\n- [ABC-4321] - this is a PR 2 title message\n   - PR: #2\n- [ABC-1234] - this is a PR 3 title message\n   - PR: #3\n\n`
  )
})

test('Deduplicate duplicated PRs DESC', async () => {
  const customConfig = Object.assign({}, DefaultConfiguration)
  customConfig.categories.pop() // drop `uncategorized` category
  customConfig.sort = 'DESC'
  customConfig.duplicate_filter = {
    pattern: '\\[ABC-....\\]',
    on_property: 'title',
    method: 'match'
  }
  expect(buildChangelogTest(customConfig, pullRequestsWithLabels, repositoryUtils)).toStrictEqual(
    `## 🚀 Features\n\n- [ABC-1234] - this is a PR 1 title message\n   - PR: #1\n\n## 🐛 Fixes\n\n- [ABC-4321] - this is a PR 2 title message\n   - PR: #2\n\n`
  )
})

test('Reference PRs', async () => {
  const customConfig = Object.assign({}, DefaultConfiguration)
  customConfig.categories = [
    {
      title: '',
      labels: []
    }
  ]
  customConfig.pr_template = '#{{NUMBER}} -- #{{REFERENCED[*].number}}'
  customConfig.reference = {
    pattern: '.* #(.).*', // matches the 1 from "abcdefg #1 adfasdf"
    on_property: 'body',
    method: 'replace',
    target: '$1'
  }
  expect(buildChangelogTest(customConfig, pullRequestsWithLabels, repositoryUtils)).toStrictEqual(`1 -- 2\n4 -- \n3 -- \n\n`)
})

test('Use empty_content for empty category', async () => {
  const customConfig = Object.assign({}, DefaultConfiguration)
  customConfig.categories = [
    {
      title: '## 🚀 Features and 🐛 Issues',
      labels: ['Never-Matching-Category'],
      empty_content: '- No PRs in this category'
    },
    {
      title: '## 🚀 Features',
      labels: ['Feature']
    }
  ]
  const changelog = buildChangelogTest(customConfig, pullRequestsWithLabels, repositoryUtils)
  expect(changelog).toStrictEqual(
    `## 🚀 Features and 🐛 Issues\n\n- No PRs in this category\n\n## 🚀 Features\n\n- [ABC-1234] - this is a PR 1 title message\n   - PR: #1\n- [ABC-1234] - this is a PR 3 title message\n   - PR: #3\n\n`
  )
})

const repositoryUtils = new GithubRepository(process.env.GITEA_TOKEN || '', undefined, '.')
test('Commit SHA-1 in commitMode', async () => {
  const customConfig = Object.assign({}, DefaultConfiguration)
  customConfig.sort = 'DESC'
  customConfig.commit_template = '#{{MERGE_SHA}}'

  // Since this is COMMIT mode, the prs would have been built with "number: 0"
  const convertedPrs = pullRequestsWithLabels.map(pr => {
    return {...pr, number: 0}
  })

  const resultChangelog = buildChangelog(DefaultDiffInfo, convertedPrs, {
    owner: 'mikepenz',
    repo: 'test-repo',
    fromTag: {name: '1.0.0'},
    toTag: {name: '2.0.0'},
    includeOpen: false,
    failOnError: false,
    fetchReviewers: false,
    fetchReleaseInformation: false,
    fetchReviews: false,
    mode: 'COMMIT',
    configuration: customConfig,
    repositoryUtils: repositoryUtils
  })

  expect(resultChangelog).toStrictEqual(`## 🚀 Features\n\nsha1-3\nsha1-1\n\n## 🐛 Fixes\n\nsha1-3\nsha1-2\n\n`)
})

test('Release Diff', async () => {
  const customConfig = Object.assign({}, DefaultConfiguration)
  customConfig.template = '#{{RELEASE_DIFF}}\n#{{DAYS_SINCE}}'

  const resultChangelog = buildChangelog(DefaultDiffInfo, pullRequestsWithLabels, {
    owner: 'mikepenz',
    repo: 'release-changelog-builder-action',
    fromTag: {name: 'v2.8.0'},
    toTag: {name: 'v2.8.1'},
    includeOpen: false,
    failOnError: false,
    fetchReviewers: false,
    fetchReleaseInformation: true,
    fetchReviews: false,
    mode: 'COMMIT',
    configuration: customConfig,
    repositoryUtils: repositoryUtils
  })

  expect(resultChangelog).toStrictEqual(`https://github.com/mikepenz/release-changelog-builder-action/compare/v2.8.0...v2.8.1\n`)
})

test('Release Diff uses the configured gitea instance url', async () => {
  const customConfig = Object.assign({}, DefaultConfiguration)
  customConfig.template = '#{{RELEASE_DIFF}}'

  const buildReleaseDiff = (giteaRepository: GiteaRepository): string =>
    buildChangelog(DefaultDiffInfo, pullRequestsWithLabels, {
      owner: 'mikepenz',
      repo: 'release-changelog-builder-action',
      fromTag: {name: 'v2.8.0'},
      toTag: {name: 'v2.8.1'},
      includeOpen: false,
      failOnError: false,
      fetchReviewers: false,
      fetchReleaseInformation: false,
      fetchReviews: false,
      mode: 'PR',
      configuration: customConfig,
      repositoryUtils: giteaRepository
    })

  expect(buildReleaseDiff(new GiteaRepository('', 'https://git.example.com', '.'))).toStrictEqual(
    `https://git.example.com/mikepenz/release-changelog-builder-action/compare/v2.8.0...v2.8.1`
  )
  expect(buildReleaseDiff(new GiteaRepository('', 'https://git.example.com/gitea/', '.'))).toStrictEqual(
    `https://git.example.com/gitea/mikepenz/release-changelog-builder-action/compare/v2.8.0...v2.8.1`
  )
  expect(buildReleaseDiff(new GiteaRepository('', undefined, '.'))).toStrictEqual(
    `https://gitea.com/mikepenz/release-changelog-builder-action/compare/v2.8.0...v2.8.1`
  )
})

test.each([
  [undefined, 'https://gitea.com'],
  ['', 'https://gitea.com'],
  ['https://git.example.com', 'https://git.example.com'],
  ['https://git.example.com/', 'https://git.example.com'],
  ['https://git.example.com///', 'https://git.example.com'],
  ['https://git.example.com/gitea/', 'https://git.example.com/gitea'],
  ['http://localhost:3000', 'http://localhost:3000']
])('Gitea homeUrl for baseUrl %j is %s', (baseUrl, expected) => {
  const repository = new GiteaRepository('', baseUrl, '.')
  expect(repository.homeUrl).toStrictEqual(expected)
  expect(repository.defaultUrl).toStrictEqual('https://gitea.com')
})

test('Release Diff for gitea with a custom instance and ref names', async () => {
  const customConfig = Object.assign({}, DefaultConfiguration)
  customConfig.template = '#{{RELEASE_DIFF}}'

  const resultChangelog = buildChangelogTest(customConfig, pullRequestsWithLabels, new GiteaRepository('', 'http://localhost:3000/', '.'))
  expect(resultChangelog).toStrictEqual(`http://localhost:3000/mikepenz/test-repo/compare/1.0.0...2.0.0`)
})

test('Release Diff for github ignores the gitea instance url', async () => {
  const customConfig = Object.assign({}, DefaultConfiguration)
  customConfig.template = '#{{RELEASE_DIFF}}'

  const resultChangelog = buildChangelogTest(
    customConfig,
    pullRequestsWithLabels,
    new GithubRepository('', 'https://github.example.com', '.')
  )
  expect(resultChangelog).toStrictEqual(`https://github.example.com/mikepenz/test-repo/compare/1.0.0...2.0.0`)
})

test.each([
  [undefined, 'https://github.com'],
  ['', 'https://github.com'],
  ['https://api.github.com', 'https://github.com'],
  ['https://api.github.com/', 'https://github.com'],
  ['https://api.octocorp.ghe.com', 'https://octocorp.ghe.com'],
  ['https://github.example.com/api/v3', 'https://github.example.com'],
  ['https://github.example.com/api/v3/', 'https://github.example.com'],
  ['https://github.example.com/api', 'https://github.example.com'],
  ['http://localhost:8080/api/v3', 'http://localhost:8080'],
  ['https://github.example.com', 'https://github.example.com'],
  ['https://myapi.example.com/api/v3', 'https://myapi.example.com']
])('GitHub homeUrl for baseUrl %j is %s', (baseUrl, expected) => {
  const repository = new GithubRepository('', baseUrl, '.')
  expect(repository.homeUrl).toStrictEqual(expected)
})

test('Release Diff for GitHub Enterprise Server links to the web url instead of the api', async () => {
  const customConfig = Object.assign({}, DefaultConfiguration)
  customConfig.template = '#{{RELEASE_DIFF}}'

  const resultChangelog = buildChangelogTest(
    customConfig,
    pullRequestsWithLabels,
    new GithubRepository('', 'https://github.example.com/api/v3', '.')
  )
  expect(resultChangelog).toStrictEqual(`https://github.example.com/mikepenz/test-repo/compare/1.0.0...2.0.0`)
})

test.each([
  ['https://github.example.com/web', 'https://github.example.com/web'],
  ['https://github.example.com/web/', 'https://github.example.com/web'],
  ['  https://github.example.com  ', 'https://github.example.com'],
  ['', 'https://github.example.com'],
  [undefined, 'https://github.example.com']
])('GitHub explicit homeUrl %j takes precedence and is %s', (homeUrl, expected) => {
  const repository = new GithubRepository('', 'https://github.example.com/api/v3', '.', homeUrl)
  expect(repository.homeUrl).toStrictEqual(expected)
})

test('GitHub explicit homeUrl does not change the api url used for requests', () => {
  const repository = new GithubRepository('', 'https://api.example.com/custom', '.', 'https://web.example.com')
  expect(repository.homeUrl).toStrictEqual('https://web.example.com')
  expect(repository['url']).toStrictEqual('https://api.example.com/custom')
})

test('Gitea explicit homeUrl takes precedence over the base url', () => {
  expect(new GiteaRepository('', 'http://localhost:3000', '.', 'https://git.example.com/').homeUrl).toStrictEqual('https://git.example.com')
  expect(new GiteaRepository('', 'http://localhost:3000', '.', '').homeUrl).toStrictEqual('http://localhost:3000')
})

test('Release Diff uses the explicit homeUrl', async () => {
  const customConfig = Object.assign({}, DefaultConfiguration)
  customConfig.template = '#{{RELEASE_DIFF}}'

  const resultChangelog = buildChangelogTest(
    customConfig,
    pullRequestsWithLabels,
    new GithubRepository('', 'https://proxy.example.com/github-api', '.', 'https://github.example.com')
  )
  expect(resultChangelog).toStrictEqual(`https://github.example.com/mikepenz/test-repo/compare/1.0.0...2.0.0`)
})

test('Use exclude labels to not include a PR within a category.', async () => {
  const customConfig = Object.assign({}, DefaultConfiguration)
  customConfig.categories = [
    {
      title: '## 🚀 Features and 🐛 Issues',
      labels: ['Feature', 'Issue'],
      exhaustive: true
    },
    {
      title: '## 🚀 Features and 🐛 Issues But No 🐛 Fixes',
      labels: ['Feature', 'Issue'],
      exclude_labels: ['Fix'],
      exhaustive: true
    },
    {
      title: '## 🚀 Features and/or 🐛 Issues But No 🐛 Fixes',
      labels: ['Feature', 'Issue'],
      exclude_labels: ['Fix']
    }
  ]
  expect(buildChangelogTest(customConfig, pullRequestsWithLabels, repositoryUtils)).toStrictEqual(
    `## 🚀 Features and 🐛 Issues\n\n- [ABC-1234] - this is a PR 3 title message\n   - PR: #3\n\n## 🚀 Features and/or 🐛 Issues But No 🐛 Fixes\n\n- [ABC-1234] - this is a PR 1 title message\n   - PR: #1\n\n`
  )
})

test('Extract custom placeholder from PR body and replace in global template', async () => {
  const customConfig = Object.assign({}, configuration)
  customConfig.custom_placeholders = [
    {
      name: 'C_PLACEHOLDER_1',
      source: 'BODY',
      transformer: {
        pattern: '.+ (b....).+',
        target: '- $1'
      }
    },
    {
      name: 'C_PLACEHOLER_2',
      source: 'BODY',
      transformer: {
        pattern: '.+ b(....).+',
        target: '\n- $1'
      }
    },
    {
      name: 'C_PLACEHOLER_3',
      source: 'BODY',
      transformer: {
        pattern: '.+(body1).+',
        target: '$1'
      }
    },
    {
      name: 'C_PLACEHOLER_4',
      source: 'BODY',
      transformer: {
        pattern: '.+(body-never-matches).+',
        target: '$1'
      }
    }
  ]
  customConfig.template =
    '#{{CHANGELOG}}\n\n#{{C_PLACEHOLER_2[2]}}\n\n#{{C_PLACEHOLER_2[*]}}#{{C_PLACEHOLDER_1[7]}}#{{C_PLACEHOLER_2[1493]}}#{{C_PLACEHOLER_4[*]}}#{{C_PLACEHOLER_4[0]}}#{{C_PLACEHOLER_3[1]}}'
  customConfig.pr_template = '#{{BODY}} ---->  #{{C_PLACEHOLDER_1}}#{{C_PLACEHOLER_3}}'

  expect(buildChangelogTest(customConfig, mergedPullRequests, repositoryUtils)).toStrictEqual(
    `## 🚀 Features\n\nno magic body1 for this matter ---->  - body1body1\nno magic body3 for this matter ---->  - body3\n\n## 🐛 Fixes\n\nno magic body2 for this matter ---->  - body2\nno magic body3 for this matter ---->  - body3\n\n## 🧪 Others\n\nno magic body4 for this matter ---->  - body4\n\n\n\n\n- ody3\n\n\n- ody1\n- ody2\n- ody3\n- ody4`
  )
})

test('Use Rules to include a PR within a Category.', async () => {
  const customConfig = Object.assign({}, DefaultConfiguration)
  customConfig.categories = [
    {
      title: '## 🚀 Features But No 🐛 Fixes and only merged with a title containing `[ABC-1234]`',
      labels: ['Feature'],
      exclude_labels: ['Fix'],
      rules: [
        {
          pattern: '\\[ABC-1234\\]',
          on_property: 'title'
        },
        {
          pattern: 'merged',
          on_property: 'status'
        }
      ],
      exhaustive: true
    }
  ]
  expect(buildChangelogTest(customConfig, pullRequestsWithLabels, repositoryUtils)).toStrictEqual(
    `## 🚀 Features But No 🐛 Fixes and only merged with a title containing \`[ABC-1234]\`\n\n- [ABC-1234] - this is a PR 1 title message\n   - PR: #1\n\n`
  )
})

test('Use Rules to get all open PRs in a Category.', async () => {
  let prs = Array.from(pullRequestsWithLabels)
  prs.push(openPullRequest)

  const customConfig = Object.assign({}, DefaultConfiguration)
  customConfig.categories = [
    {
      title: '## Open PRs only',
      rules: [
        {
          pattern: 'open',
          on_property: 'status'
        }
      ]
    }
  ]
  expect(buildChangelogTest(customConfig, prs, repositoryUtils)).toStrictEqual(
    `## Open PRs only\n\n- Still pending open pull request\n   - PR: #6\n\n`
  )
})

test('Use Rules to get current open PR and merged categorised.', async () => {
  let prs = Array.from(pullRequestsWithLabels)
  prs = prs.concat(Array.from(openPullRequestsWithLabels))

  const customConfig = Object.assign({}, DefaultConfiguration)
  customConfig.categories = [
    {
      title: '## 🚀 Features',
      labels: ['Feature'],
      rules: [
        {
          pattern: '6',
          on_property: 'number'
        },
        {
          pattern: 'merged',
          on_property: 'status'
        }
      ],
      exhaustive: true,
      exhaustive_rules: false
    },
    {
      title: '## 🐛 Issues',
      labels: ['Issue'],
      rules: [
        {
          pattern: 'merged',
          on_property: 'status'
        }
      ],
      exhaustive: true
    }
  ]

  expect(buildChangelogTest(customConfig, prs, repositoryUtils)).toStrictEqual(
    `## 🚀 Features\n\n- [ABC-1234] - this is a PR 1 title message\n   - PR: #1\n- Still pending open pull request (Current)\n   - PR: #6\n- [ABC-1234] - this is a PR 3 title message\n   - PR: #3\n\n## 🐛 Issues\n\n- [ABC-4321] - this is a PR 2 title message\n   - PR: #2\n- [ABC-1234] - this is a PR 3 title message\n   - PR: #3\n\n`
  )
})

test('Use Rules to get all open PRs in one Category and merged categorised.', async () => {
  let prs = Array.from(pullRequestsWithLabels)
  prs.push(openPullRequest)

  const customConfig = Object.assign({}, DefaultConfiguration)
  customConfig.categories = [
    {
      title: '## Open PRs only',
      rules: [
        {
          pattern: 'open',
          on_property: 'status'
        }
      ]
    },
    {
      title: '## 🚀 Features and 🐛 Issues',
      labels: ['Feature', 'Issue'],
      rules: [
        {
          pattern: 'merged',
          on_property: 'status'
        }
      ],
      exhaustive: true
    }
  ]
  expect(buildChangelogTest(customConfig, prs, repositoryUtils)).toStrictEqual(
    `## Open PRs only\n\n- Still pending open pull request\n   - PR: #6\n\n## 🚀 Features and 🐛 Issues\n\n- [ABC-1234] - this is a PR 3 title message\n   - PR: #3\n\n`
  )
})

const mkPr = (number: number, title: string, label: string): PullRequestInfo => ({
  number,
  title,
  htmlURL: '',
  baseBranch: '',
  createdAt: moment(),
  mergedAt: moment(),
  mergeCommitSha: `sha${number}`,
  author: 'octocat',
  authorName: 'octocat',
  repoName: 'test-repo',
  labels: [label],
  milestone: '',
  body: '',
  assignees: [],
  requestedReviewers: [],
  approvedReviewers: [],
  status: 'merged'
})

const specialCharsConfig: Configuration = Object.assign({}, DefaultConfiguration, {
  categories: [
    {title: '## Features', labels: ['feature']},
    {title: '## Bugs', labels: ['bug']},
    {title: '## Tests', labels: ['test']}
  ],
  template: '#{{CHANGELOG}}',
  pr_template: '* #{{TITLE}} by @#{{AUTHOR}} in ##{{NUMBER}}'
})

test('PR titles with backtick code spans render verbatim', async () => {
  const prs = [
    mkPr(269, 'Fix unit test for `String.Format()`', 'test'),
    mkPr(270, 'Improvements in `String` class', 'feature'),
    mkPr(271, 'Rewrote `Guid.CompareTo`', 'bug')
  ]
  const out = buildChangelogTest(specialCharsConfig, prs, repositoryUtils)
  expect(out).toContain('* Fix unit test for `String.Format()` by @octocat in #269')
  expect(out).toContain('* Improvements in `String` class by @octocat in #270')
  expect(out).toContain('* Rewrote `Guid.CompareTo` by @octocat in #271')
})

test('PR titles with $-escape sequences render verbatim', async () => {
  const prs = [mkPr(101, 'weird $& and $1 and $$ chars', 'bug'), mkPr(102, "edge $` and $' and $0 and $<name>", 'bug')]
  const out = buildChangelogTest(specialCharsConfig, prs, repositoryUtils)
  expect(out).toContain('* weird $& and $1 and $$ chars by @octocat in #101')
  expect(out).toContain("* edge $` and $' and $0 and $<name> by @octocat in #102")
})

test('Array placeholders without values are removed', async () => {
  const customConfig = Object.assign({}, DefaultConfiguration)
  customConfig.categories = [{title: '## Features', labels: ['feature']}]
  customConfig.pr_template =
    '- #{{TITLE}} | assignees: #{{ASSIGNEES[*]}} | first: #{{ASSIGNEES[0]}} | second: #{{ASSIGNEES[1]}} | approvers: #{{APPROVERS[*]}} | reviewers: #{{REVIEWERS[0]}} | reviews: #{{REVIEWS[*].author}}'
  const prs = [{...mkPr(1, 'Assigned', 'feature'), assignees: ['alice']}, mkPr(2, 'Unassigned', 'feature')]

  const assigned = '- Assigned | assignees: alice | first: alice | second:  | approvers:  | reviewers:  | reviews: '
  const unassigned = '- Unassigned | assignees:  | first:  | second:  | approvers:  | reviewers:  | reviews: '
  expect(buildChangelogTest(customConfig, prs, repositoryUtils)).toStrictEqual(`## Features\n\n${assigned}\n${unassigned}\n\n`)
  // the entries are provided as the `categorized` output
  expect(customConfig.categories[0].entries).toStrictEqual([assigned, unassigned])
})

test('Array placeholder cleanup removes REFERENCED and REVIEWERS properties', async () => {
  const customConfig = Object.assign({}, DefaultConfiguration)
  customConfig.categories = [{title: '## Features', labels: ['feature']}]
  customConfig.pr_template =
    '- #{{TITLE}} | refs: #{{REFERENCED[*].number}} | first: #{{REFERENCED[0]}} | reviewers: #{{REVIEWERS[*].login}}'
  const out = buildChangelogTest(customConfig, [mkPr(1, 'Plain', 'feature')], repositoryUtils)
  expect(out).toStrictEqual('## Features\n\n- Plain | refs:  | first:  | reviewers: \n\n')
})

test('Array placeholder cleanup does not swallow surrounding text', async () => {
  const customConfig = Object.assign({}, DefaultConfiguration)
  customConfig.categories = [{title: '## Features', labels: ['feature']}]
  // malformed / unrelated placeholder-like text must stay untouched, and only the real placeholder is removed
  customConfig.pr_template = '- #{{TITLE}} | #{{ASSIGNEES[0}} keep [x]}} | #{{ASSIGNEES[*]}}| tail #{{UNKNOWN[0]}}'
  const out = buildChangelogTest(customConfig, [mkPr(1, 'Plain', 'feature')], repositoryUtils)
  expect(out).toStrictEqual('## Features\n\n- Plain | #{{ASSIGNEES[0}} keep [x]}} | | tail #{{UNKNOWN[0]}}\n\n')
})
