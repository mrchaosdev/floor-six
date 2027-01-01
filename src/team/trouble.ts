/** What can be done about a call that went wrong. The server sends this along with the message. */
export type Hint = {
  /** It may work if you simply try again. */
  again?: boolean;
  /** Trying another maker makes no sense: the fault is ours, or the request was declined. A declined request is never taken to somebody else. */
  all?: boolean;
  /** This maker is out for every part, not just for this one. */
  down?: boolean;
  /** This key does not get this model. A smaller one of the same maker may still do it. */
  size?: boolean;
  /** Seconds to wait before the next try. */
  wait?: number;
};

export class Trouble extends Error {
  readonly hint: Hint;
  constructor(message: string, hint: Hint = {}) {
    super(message);
    this.hint = hint;
  }
}
