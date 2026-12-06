import {Injectable} from '@angular/core';
import {HttpClient, HttpHeaders} from '@angular/common/http';
import {Observable} from 'rxjs';
import {EnvironmentService} from '../environment.service';
import {LoggerService} from './logger.service';
import {MessageService} from './message.service';
import {SystemOverloadService} from './notifications/system-overload.service';
import {ServiceRequestMonitor} from './service-request-monitor';
import {RegistrationConfiguration, RegistrationRequest, RegistrationResponse} from './models/registration.model';

/**
 * Client for the credential-free self-registration endpoints.
 *
 * The invitation is a short-lived JWT supplied by the QR code as a query
 * parameter of the front-end URL. It is sent to the API in a header so that
 * credentials never appear in API URLs or access logs; no login state or user
 * session is modified.
 */
@Injectable({
  providedIn: 'root'
})
export class RegistrationService {

  private readonly monitor = new ServiceRequestMonitor(this.loggerService, this.messageService, this.systemOverloadService);

  private readonly baseUrl: string = this.environmentService.getBackendUrl() + '/registration/public';

  constructor(private readonly http: HttpClient, private readonly environmentService: EnvironmentService,
              private readonly messageService: MessageService, private readonly loggerService: LoggerService,
              private readonly systemOverloadService: SystemOverloadService) {
  }

  configuration(invitation: string): Observable<RegistrationConfiguration> {
    return this.http.get<RegistrationConfiguration>(`${this.baseUrl}/configuration`, {headers: this.invitationHeaders(invitation)})
      .pipe(this.monitor.track<RegistrationConfiguration>(`getting registration configuration`));
  }

  register(invitation: string, request: RegistrationRequest): Observable<RegistrationResponse> {
    return this.http.post<RegistrationResponse>(`${this.baseUrl}/register`, request,
      {headers: this.invitationHeaders(invitation)});
  }

  lookupParticipant(invitation: string, idCard: string): Observable<{name?: string; lastname?: string; clubId?: number}> {
    return this.http.post<{name?: string; lastname?: string; clubId?: number}>(`${this.baseUrl}/participant-lookup`, {idCard},
      {headers: this.invitationHeaders(invitation)});
  }

  private invitationHeaders(invitation: string): HttpHeaders {
    return new HttpHeaders({'X-Registration-Invitation': invitation ?? ''});
  }
}
