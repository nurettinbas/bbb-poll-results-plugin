/**
 * GraphQL used by the plugin. Kept in one file so a BBB upgrade that changes the schema
 * only needs changes here. Field names follow BBB 3.0 (bbb-graphql-server views v_poll,
 * v_poll_response, v_poll_user).
 *
 * Each query has a "full" and a "basic" variant. GraphQL rejects a whole subscription when one
 * field is unknown, and some 3.0.x builds lack newer fields (quiz, correctOption, optionId).
 * Both variants run; the full one wins when it works.
 */

/**
 * Latest poll, readable by every member: question, owner and state, but no counts or answers.
 * BBB's own client also treats the latest poll by createdAt as the current one.
 */
export const CURRENT_POLL_SUBSCRIPTION = `subscription BbbPollResultsCurrentPoll {
  poll(order_by: {createdAt: desc}, limit: 1) {
    pollId
    ownerId
    published
    ended
    secret
    questionText
    type
    quiz
  }
}`;

export const CURRENT_POLL_SUBSCRIPTION_BASIC = `subscription BbbPollResultsCurrentPollBasic {
  poll(order_by: {createdAt: desc}, limit: 1) {
    pollId
    ownerId
    published
    ended
    secret
    questionText
  }
}`;

/**
 * Live results. Hasura only returns response rows and other users' answers to the poll owner
 * (or once the poll is published), so this is mounted only in the owner's client.
 * Same fields as the BBB client's getCurrentPollData, plus ownerId and optionId.
 */
export const LIVE_POLL_SUBSCRIPTION = `subscription BbbPollResultsLivePoll {
  poll(order_by: {createdAt: desc}, limit: 1) {
    pollId
    ownerId
    published
    ended
    secret
    questionText
    multipleResponses
    quiz
    type
    users {
      user {
        name
        userId
      }
      optionDescIds
    }
    responses(order_by: {optionId: asc}) {
      optionId
      correctOption
      optionResponsesCount
      optionDesc
      pollResponsesCount
    }
  }
}`;

export const LIVE_POLL_SUBSCRIPTION_BASIC = `subscription BbbPollResultsLivePollBasic {
  poll(order_by: {createdAt: desc}, limit: 1) {
    pollId
    ownerId
    published
    ended
    secret
    questionText
    multipleResponses
    users {
      user {
        name
        userId
      }
      optionDescIds
    }
    responses {
      optionDesc
      optionResponsesCount
      pollResponsesCount
    }
  }
}`;
