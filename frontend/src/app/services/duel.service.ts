import {Injectable} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {EnvironmentService} from "../environment.service";
import {MessageService} from "./message.service";
import {LoggerService} from "./logger.service";
import {LoginService} from "./login.service";
import {Observable, of} from "rxjs";
import {catchError, map, tap, timeout} from "rxjs/operators";
import {Duel} from "../models/duel";
import {DuelQueueService} from "./duel-queue.service";
import {NetworkStatusService} from "./network-status.service";
import {isTransientNetworkError} from "../utils/network-error";

@Injectable({
  providedIn: 'root'
})
export class DuelService {

  /** A request that never answers must release the scoreboard and be queued. */
  static readonly REQUEST_TIMEOUT_MS: number = 15000;

  private readonly baseUrl: string = this.environmentService.getBackendUrl() + '/duels';

  constructor(private readonly http: HttpClient, private readonly environmentService: EnvironmentService, private readonly messageService: MessageService,
              private readonly loggerService: LoggerService, public readonly loginService: LoginService,
              private readonly duelQueue: DuelQueueService, private readonly networkStatus: NetworkStatusService) {

  }

  /**
   * Updates a duel. When the device is offline (or the request fails because the
   * backend cannot be reached) the snapshot is queued and replayed as soon as
   * connectivity returns. The returned observable emits the local duel so the
   * scoreboard keeps working during the outage.
   */
  update(duel: Duel): Observable<Duel> {
    if (!this.networkStatus.isOnline()) {
      this.duelQueue.enqueue(duel);
      return of(duel);
    }
    return this.push(duel).pipe(
      catchError((error: unknown): Observable<Duel> => {
        if (isTransientNetworkError(error)) {
          this.duelQueue.enqueue(duel);
          return of(duel);
        }
        return this.messageService.handleError<Duel>(`updating duel`)(error).pipe(
          map((): Duel => duel)
        );
      })
    );
  }

  /**
   * Sends a duel without swallowing errors. Used by the synchronisation service,
   * which needs to know whether a queued action can be removed or must be
   * retried later.
   */
  push(duel: Duel): Observable<Duel> {
    const url: string = `${this.baseUrl}`;
    return this.http.put<Duel>(url, duel)
      .pipe(
        timeout(DuelService.REQUEST_TIMEOUT_MS),
        tap((updatedDuel: Duel): void => {
          this.loggerService.info(`updating duel`);
          DuelService.applyServerMetadata(duel, updatedDuel);
          if (duel.id !== undefined && duel.id !== null) {
            this.duelQueue.remove(duel.id);
          }
        })
      );
  }

  /**
   * Reads the current server state of a duel. The synchronisation service uses
   * it to detect conflicts before overwriting a newer score.
   */
  get(duelId: number): Observable<Duel> {
    const url: string = `${this.baseUrl}/${duelId}`;
    return this.http.get<Duel>(url)
      .pipe(
        timeout(DuelService.REQUEST_TIMEOUT_MS),
        tap((): void => this.loggerService.info(`getting duel '` + duelId + `'`))
      );
  }

  getUntiesFromGroup(groupId: number): Observable<Duel[]> {
    const url: string = `${this.baseUrl}/groups/` + groupId + '/unties';
    return this.http.get<Duel[]>(url)
      .pipe(
        tap((_updatedDuel: Duel[]) => this.loggerService.info(`getting unties from group '` + groupId + `'`)),
        catchError(this.messageService.handleError<Duel[]>(`getting unties from group '` + groupId + `'`))
      );
  }


  getUntiesFromTournament(tournamentId: number): Observable<Duel[]> {
    const url: string = `${this.baseUrl}/tournaments/` + tournamentId + '/unties';
    return this.http.get<Duel[]>(url)
      .pipe(
        tap((_updatedDuel: Duel[]) => this.loggerService.info(`getting unties from tournament '` + tournamentId + `'`)),
        catchError(this.messageService.handleError<Duel[]>(`getting unties from tournament '` + tournamentId + `'`))
      );
  }

  getUntiesFromParticipant(participantId: number): Observable<Duel[]> {
    const url: string = `${this.baseUrl}/participant/` + participantId + '/unties';
    return this.http.get<Duel[]>(url)
      .pipe(
        tap((_updatedDuel: Duel[]) => this.loggerService.info(`getting unties from participant '` + participantId + `'`)),
        catchError(this.messageService.handleError<Duel[]>(`getting unties from participant '` + participantId + `'`))
      );
  }


  getDuelsFromParticipant(competitorId: number): Observable<Duel[]> {
    const url: string = `${this.baseUrl}/competitor/` + competitorId;
    return this.http.get<Duel[]>(url)
      .pipe(
        tap((_updatedDuel: Duel[]) => this.loggerService.info(`getting duels from participant '` + competitorId + `'`)),
        catchError(this.messageService.handleError<Duel[]>(`getting duels from participant '` + competitorId + `'`))
      );
  }

  private static applyServerMetadata(target: Duel, updated: Duel | undefined): void {
    if (!updated) {
      return;
    }
    target.createdAt = updated.createdAt ?? target.createdAt;
    target.createdBy = updated.createdBy ?? target.createdBy;
    target.updatedAt = updated.updatedAt;
    target.updatedBy = updated.updatedBy;
  }
}
