import { HttpEvent, HttpHandler, HttpInterceptor, HttpRequest } from "@angular/common/http";
import {Observable} from "rxjs";
import {Injectable} from "@angular/core";
import {LoginService} from "../services/login.service";
import {EnvironmentService} from "../environment.service";

@Injectable()
export class HeaderInterceptor implements HttpInterceptor {

  constructor(private readonly loginService: LoginService, private readonly environmentService: EnvironmentService) {
  }

  intercept(req: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
    if (!this.isBackendRequest(req.url)) {
      return next.handle(req);
    }
    const session = localStorage.getItem('session') ? localStorage.getItem('session') + "" : "";
    const token = this.loginService.getJwtValue();
    const request: HttpRequest<unknown> = req.clone({
      headers: token ? req.headers.set('Authorization', 'Bearer ' + token).set('X-Session', session)
        : req.headers.set('X-Session', session),
    });
    return next.handle(request);
  }

  private isBackendRequest(requestUrl: string): boolean {
    try {
      const backendUrl = this.environmentService.getBackendUrl();
      if (!backendUrl?.trim()) {
        return false;
      }
      const backend = new URL(backendUrl, window.location.href);
      const request = new URL(requestUrl, window.location.href);
      const backendPath = backend.pathname.replace(/\/+$/, '');
      return (backend.protocol === 'http:' || backend.protocol === 'https:') && request.origin === backend.origin
        && (request.pathname === backendPath || request.pathname.startsWith(`${backendPath}/`));
    } catch {
      return false;
    }
  }
}
