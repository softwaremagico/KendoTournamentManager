# Offline and degraded operation

Implementation notes for
[#1033](https://github.com/softwaremagico/KendoTournamentManager/issues/1033).

## What works offline

Scoring for an already loaded fight list keeps working when the device loses
connectivity:

- points, faults, finish and timer changes update the local scoreboard
  immediately;
- every duel update is queued on the device and replayed when the connection is
  back;
- the queue survives a page reload because it is stored in `localStorage`;
- the global indicator shows `No connection`, the number of updates waiting,
  `Synchronising` and finally `Connection restored`;
- if the server version changed while the device was offline, the update is not
  sent. A visible conflict panel lets the referee either keep the local score or
  load the server score.

## How the queue works

1. `DuelService.update` first checks `navigator.onLine` and the result of the
   request. Network failures (status `0`, `502`, `503`, `504`) and offline
   devices enqueue the whole duel snapshot instead of showing an error.
2. `DuelQueueService` keeps one entry per duel in
   `kendo-tournament.pending-duels.v1`. Repeated edits of the same duel are
   coalesced: only the latest score is stored, because the backend always
   receives the complete duel.
3. `DuelSyncService` replays the queue when the browser goes online, when the
   WebSocket reconnects, after login and every five seconds while actions remain
   queued.
4. Before writing, the service reads the current duel. If it already contains
   the same score, the action is considered applied and is removed without a
   second write (idempotent retry after a lost response). If `updatedAt` is
   different, the action becomes a conflict and is not written.
5. Conflicts live in `kendo-tournament.duel-conflicts.v1` until the user chooses
   **Keep mine** (retry the local score) or **Use server** (discard the local
   score).

The conflict comparison uses the last server `updatedAt` captured when the
offline edit was queued. If either timestamp is unavailable, the update is
treated as a conflict rather than risking a silent overwrite.

## Tested states

The unit tests cover:

- queueing while offline and after a connection failure;
- restoring the queue from `localStorage` (page reload);
- coalescing several edits into one pending action;
- idempotent retry when the server already has the score;
- conflict detection and both resolution choices;
- pending-counter and conflict-state rendering in the global indicator.

## Limitations

- **Only duel updates are queued.** Creating tournaments, registering
  participants, generating brackets or editing teams still requires a working
  connection.
- **The arbitration screen must be loaded before the outage.** There is no
  service worker and no full tournament cache, so reloading the page while
  offline may leave the screen without data. Queued actions are still safe and
  are sent after the reload once connectivity returns.
- **`localStorage` is limited** (usually around 5 MB per origin). It can be
  cleared by the browser, by the user or by private-mode policies; clearing site
  data discards pending actions.
- **Two devices should not score the same duel offline.** Conflicts are detected
  with `updatedAt`, but there is still a small window between reading the server
  version and writing the local one. In that window the last write wins, as
  before this feature.
- **Session expiry stops the replay.** If the backend rejects the session while
  syncing, the queue is kept but retries stop; the normal login flow handles the
  redirect. Log in again to resume.
- The queue is stored unencrypted in the browser profile. It contains only the
  pending duels (participant names and scores) and is scoped to the site origin.

## Operational checklist

1. Before the event, open the tournament and its fight list while connected.
2. If the connection drops, keep scoring: the indicator shows the offline state
   and the pending count.
3. When the connection returns, wait until the indicator hides and the pending
   count reaches zero.
4. If a conflict panel appears, compare the local and server scores and choose
   **Keep mine** or **Use server** explicitly. Nothing is overwritten before that
   decision.
