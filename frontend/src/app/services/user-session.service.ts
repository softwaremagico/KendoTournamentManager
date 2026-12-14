import {Injectable} from '@angular/core';
import {CookieService} from "ngx-cookie-service";
import {Constants} from "../constants";
import {AuthenticatedUser} from "../models/authenticated-user";

@Injectable({
  providedIn: 'root'
})
export class UserSessionService {
  private loggedIn: boolean = false;
  private user: AuthenticatedUser | undefined;
  private store: boolean;
  private readonly context: string = '';

  constructor(private readonly cookies: CookieService) {
    // The access token now lives in an HttpOnly cookie. Any JWT persisted by a
    // previous version is removed so it can never be read by JavaScript again.
    this.forgetLegacyToken();

    const expires: number | null = this.getLocalAuthExpiration() ?? this.getSessionAuthExpiration();
    const localUserData: string | null = this.getLocalUser();
    let user: AuthenticatedUser | undefined = localUserData !== null ? AuthenticatedUser.clone(
      JSON.parse(localUserData)) : undefined;
    if (!user) {
      const sessionUserData: string | null = this.getSessionUser();
      try {
        user = sessionUserData !== null ? AuthenticatedUser.clone(JSON.parse(sessionUserData)) : undefined;
      } catch {
        user = undefined;
      }
    }
    if (!user || !expires || Number.isNaN(Number(expires)) || expires < Date.now()) {
      this.clearToken();
      return;
    }
    this.user = user;
    this.loggedIn = true;
  }

  setLanguage(language: string | undefined): void {
    if (language) {
      this.cookies.set("selectedLanguage", language);
    } else {
      this.cookies.delete("selectedLanguage");
    }
  }

  getLanguage(): string {
    return this.cookies.get("selectedLanguage");
  }

  setSelectedTournament(tournamentId: string | undefined): void {
    if (tournamentId) {
      sessionStorage.setItem("lastSelectedTournament", tournamentId);
      localStorage.setItem('tournamentId', tournamentId + "");
    } else {
      sessionStorage.removeItem("lastSelectedTournament");
      localStorage.removeItem('tournamentId');
    }
  }

  setSelectedParticipant(participantId: string | undefined): void {
    if (participantId) {
      sessionStorage.setItem("lastSelectedParticipant", participantId);
    } else {
      sessionStorage.removeItem("lastSelectedParticipant");
    }
  }

  getSelectedParticipant(): string | null {
    return sessionStorage.getItem("lastSelectedParticipant");
  }

  setItemsPerPage(pageSize: number | undefined): void {
    if (pageSize) {
      sessionStorage.setItem("itemsPerPage", pageSize.toString());
    } else {
      sessionStorage.removeItem("itemsPerPage");
    }
  }

  getItemsPerPage(): number {
    return Number(sessionStorage.getItem("itemsPerPage"));
  }

  enableSwappedColors(): void {
    sessionStorage.setItem("swappedColors", "true");
  }

  disableSwappedColors(): void {
    sessionStorage.removeItem("swappedColors");
  }

  getSwappedColors(): boolean {
    return Boolean(sessionStorage.getItem("swappedColors"));
  }

  enableSwappedTeams(): void {
    sessionStorage.setItem("swappedTeams", "true");
  }

  disableSwappedTeams(): void {
    sessionStorage.removeItem("swappedTeams");
  }

  getSwappedTeams(): boolean {
    return Boolean(sessionStorage.getItem("swappedTeams"));
  }

  enableNightMode(): void {
    localStorage.setItem("nightMode", "true");
  }

  disableNightMode(): void {
    localStorage.removeItem("nightMode");
  }

  getNightMode(): boolean {
    return Boolean(localStorage.getItem("nightMode"));
  }

  getLocalAuthExpiration(): number | null {
    const data: string | null = localStorage.getItem(`${this.context}.${Constants.SESSION_STORAGE.AUTH_EXPIRATION}`);
    if (data) {
      return +data;
    }
    return null;
  }

  getSessionAuthExpiration(): number | null {
    const data: string | null = sessionStorage.getItem(`${this.context}.${Constants.SESSION_STORAGE.AUTH_EXPIRATION}`);
    if (data) {
      return +data;
    }
    return null;
  }

  setLocalUser(user: AuthenticatedUser | undefined) {
    localStorage.setItem(`${this.context}.${Constants.SESSION_STORAGE.USER}`, JSON.stringify(user));
  }

  getLocalUser(): string | null {
    return localStorage.getItem(`${this.context}.${Constants.SESSION_STORAGE.USER}`);
  }

  setSessionUser(user: AuthenticatedUser | undefined) {
    sessionStorage.setItem(`${this.context}.${Constants.SESSION_STORAGE.USER}`, JSON.stringify(user));
  }

  getSessionUser(): string | null {
    return sessionStorage.getItem(`${this.context}.${Constants.SESSION_STORAGE.USER}`)
  }

  get isLoggedIn(): boolean {
    return this.loggedIn;
  }

  isTokenExpired(): boolean {
    const expires: number = this.getLocalAuthExpiration() ?? this.getSessionAuthExpiration() ?? 0;
    const expired: boolean = !expires || Date.now() > expires || !this.user;
    if (!expired) {
      this.loggedIn = true;
    }
    return expired;
  }

  getExpirationDate(): Date | null {
    const expires: number | null = this.getLocalAuthExpiration() ?? this.getSessionAuthExpiration();
    return expires ? new Date(expires) : null;
  }

  setExpirationDate(expires: number) {
    localStorage.setItem(`${this.context}.${Constants.SESSION_STORAGE.AUTH_EXPIRATION}`, expires.toString());
    if (expires > Date.now()) {
      this.loggedIn = true;
    }
  }

  clearToken(): void {
    this.forgetLegacyToken();
    sessionStorage.removeItem(`${this.context}.${Constants.SESSION_STORAGE.AUTH_EXPIRATION}`);
    sessionStorage.removeItem(`${this.context}.${Constants.SESSION_STORAGE.USER}`);
    this.store = false;
    localStorage.removeItem(`${this.context}.${Constants.SESSION_STORAGE.AUTH_EXPIRATION}`);
    localStorage.removeItem(`${this.context}.${Constants.SESSION_STORAGE.USER}`);
    this.loggedIn = false;
    this.user = undefined;
  }

  /** Removes JWTs persisted by versions that kept the access token in web storage. */
  forgetLegacyToken(): void {
    localStorage.removeItem(`${this.context}.${Constants.SESSION_STORAGE.AUTH_TOKEN}`);
    sessionStorage.removeItem(`${this.context}.${Constants.SESSION_STORAGE.AUTH_TOKEN}`);
  }

  setUser(user: AuthenticatedUser, enableStore: boolean | undefined = undefined): void {
    sessionStorage.setItem(`${this.context}.${Constants.SESSION_STORAGE.USER}`, JSON.stringify(user));
    if (enableStore !== undefined) {
      if (!enableStore) {
        localStorage.removeItem(`${this.context}.${Constants.SESSION_STORAGE.USER}`);
      }
    }
    if (this.store) {
      localStorage.setItem(`${this.context}.${Constants.SESSION_STORAGE.USER}`, JSON.stringify(user));
    }
    this.user = user;
  }

  getUser(): AuthenticatedUser | undefined {
    return this.user;
  }
}
