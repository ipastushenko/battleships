/** Socket event names shared with the server protocol. */
export const ClientEvent = {
  create: 'game:create',
  join: 'game:join',
  open: 'game:open',
  quickMatch: 'game:quickMatch',
  cancel: 'game:cancel',
  place: 'game:place',
  shoot: 'game:shoot',
  resign: 'game:resign',
  active: 'game:active',
  rankedJoin: 'ranked:join',
  rankedLeave: 'ranked:leave',
} as const;

export type ClientEvent = (typeof ClientEvent)[keyof typeof ClientEvent];

export const ServerEvent = {
  state: 'game:state',
  shot: 'game:shot',
  rankedStatus: 'ranked:status',
  rankedMatched: 'ranked:matched',
} as const;
