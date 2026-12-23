import moment from 'moment'
import {mergeConfiguration} from '../src/utils.js'
import {CommitInfo, Commits, DefaultDiffInfo} from '../src/pr-collector/commits.js'
import {CommentInfo, EMPTY_PULL_REQUEST_INFO, PullRequestInfo, PullRequests} from '../src/pr-collector/pullRequests.js'
import {Options} from '../src/pr-collector/prCollector.js'
import {BaseRepository} from '../src/repositories/BaseRepository.js'
import {expect, test} from 'vitest'

const review = (id: number, author: string, state: string): CommentInfo => ({
  id,
  htmlURL: '',
  submittedAt: moment('2024-01-01T00:00:00Z'),
  author,
  body: '',
  state
})

test('A reviewer who approved a PR more than once is listed once', async () => {
  const date = moment('2024-01-01T00:00:00Z')
  const reviews = [
    review(1, 'alice', 'APPROVED'),
    review(2, 'bob', 'COMMENTED'),
    review(3, 'carol', 'APPROVED'),
    review(4, 'alice', 'APPROVED') // approved again after a new commit
  ]
  const repositoryUtils = {
    getBetweenDates: async () => [{...EMPTY_PULL_REQUEST_INFO, number: 1, mergedAt: date, mergeCommitSha: 'abc', status: 'merged'}],
    getReviews: async (_owner: string, _repo: string, pr: PullRequestInfo) => {
      pr.reviews = reviews
    }
  } as unknown as BaseRepository
  const commitInfo = [{sha: 'abc', summary: '', authorDate: date, commitDate: date}] as CommitInfo[]
  const commits = {getCommitHistory: async () => ({...DefaultDiffInfo, commitInfo})} as unknown as Commits

  const [, prs] = await new PullRequests(repositoryUtils, commits).getMergedPullRequests({
    owner: 'owner',
    repo: 'repo',
    fetchReviewers: true,
    configuration: mergeConfiguration()
  } as Options)

  expect(prs[0].approvedReviewers).toStrictEqual(['alice', 'carol'])
  expect(prs[0].reviews).toHaveLength(4)
})
