import {HttpEvent, HttpHandler, HttpInterceptor, HttpRequest} from "@angular/common/http";
import {Observable} from "rxjs";
import {Injectable} from "@angular/core";
import {CookieService} from "ngx-cookie-service";
import {EnvironmentService} from "../environment.service";
import {Constants} from "../constants";

@Injectable()
export class HeaderInterceptor implements HttpInterceptor {

  constructor(private readonly environmentService: EnvironmentService,
              private readonly cookies: CookieService) {
  }

  intercept(req: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
    if (!this.isBackendRequest(req.url)) {
      return next.handle(req);
    }
    // Authentication travels in the HttpOnly session cookie: JavaScript must never
    // read or send the access token. The public CSRF cookie is echoed back in a
    // custom header for the backend double-submit check.
    let headers = req.headers
      .delete('Authorization')
      .set(Constants.AUTH.MODE_HEADER, Constants.AUTH.COOKIE_MODE)
      .set('X-Session', this.getSession());
    const csrfToken: string = this.cookies.get(Constants.AUTH.CSRF_COOKIE);
    if (csrfToken) {
      headers = headers.set(Constants.AUTH.CSRF_HEADER, csrfToken);
    }
    return next.handle(req.clone({headers, withCredentials: true}));
  }

  private getSession(): string {
    return localStorage.getItem('session') ?? '';
  }

  private isBackendRequest(requestUrl: string): boolean {
    try {
      const backendUrl = this.environmentService.getBackendUrl();
      if (!backendUrl?.trim()) {
        return false;
      }
      const backend = new URL(backendUrl, window.location.href);
      const request = new URL(requestUrl, window.location.href);
      let backendPath: string = backend.pathname;
      while (backendPath.endsWith('/')) {
        backendPath = backendPath.slice(0, -1);
      }
      return (backend.protocol === 'http:' || backend.protocol === 'https:') && request.origin === backend.origin
        && (request.pathname === backendPath || request.pathname.startsWith(`${backendPath}/`));
    } catch {
      return false;
    }
  }
}
