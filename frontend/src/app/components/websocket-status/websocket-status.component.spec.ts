import {fakeAsync, tick} from '@angular/core/testing';
import {Router} from '@angular/router';
import {BehaviorSubject, Subject} from 'rxjs';
import {LoggedInService} from '../../interceptors/logged-in.service';
import {LoginService} from '../../services/login.service';
import {MessageService} from '../../services/message.service';
import {RxStompService, WebSocketConnectionStatus} from '../../websockets/rx-stomp.service';
import {WebSocketStatusComponent} from './websocket-status.component';

describe('WebSocketStatusComponent', () => {
  let component: WebSocketStatusComponent;
  let connectionStatus: BehaviorSubject<WebSocketConnectionStatus>;
  let sessionExpired: Subject<void>;
  let loggedIn: BehaviorSubject<boolean>;
  let loginServiceSpy: jasmine.SpyObj<LoginService>;
  let messageServiceSpy: jasmine.SpyObj<MessageService>;
  let routerSpy: jasmine.SpyObj<Router>;

  beforeEach(() => {
    connectionStatus = new BehaviorSubject<WebSocketConnectionStatus>('disconnected');
    sessionExpired = new Subject<void>();
    loggedIn = new BehaviorSubject<boolean>(true);
    loginServiceSpy = jasmine.createSpyObj('LoginService', ['logout']);
    messageServiceSpy = jasmine.createSpyObj('MessageService', ['warningMessage']);
    routerSpy = jasmine.createSpyObj('Router', ['navigate']);
    routerSpy.navigate.and.returnValue(Promise.resolve(true));

    const rxStompService = {
      connectionStatus$: connectionStatus.asObservable(),
      sessionExpired$: sessionExpired.asObservable()
    } as unknown as RxStompService;

    component = new WebSocketStatusComponent(rxStompService, {isUserLoggedIn: loggedIn} as unknown as LoggedInService,
      loginServiceSpy, messageServiceSpy, routerSpy);
  });

  afterEach(() => component.ngOnDestroy());

  it('shows the reconnecting warning only after the grace period', fakeAsync(() => {
    component.ngOnInit();

    expect(component.indicator).toBe('hidden');

    tick(WebSocketStatusComponent.RECONNECTING_DELAY_MS - 1);
    expect(component.indicator).toBe('hidden');

    tick(1);
    expect(component.indicator).toBe('reconnecting');
  }));

  it('confirms synchronisation after reconnecting and then hides', fakeAsync(() => {
    component.ngOnInit();
    tick(WebSocketStatusComponent.RECONNECTING_DELAY_MS);

    connectionStatus.next('connected');
    expect(component.indicator).toBe('restored');

    tick(WebSocketStatusComponent.RESTORED_DURATION_MS);
    expect(component.indicator).toBe('hidden');
  }));

  it('does not show the warning on the initial connection', fakeAsync(() => {
    component.ngOnInit();

    connectionStatus.next('connecting');
    connectionStatus.next('connected');
    tick(WebSocketStatusComponent.RECONNECTING_DELAY_MS);

    expect(component.indicator).toBe('hidden');
  }));

  it('hides the indicator when the user logs out', fakeAsync(() => {
    component.ngOnInit();
    tick(WebSocketStatusComponent.RECONNECTING_DELAY_MS);
    expect(component.indicator).toBe('reconnecting');

    loggedIn.next(false);

    expect(component.indicator).toBe('hidden');
  }));

  it('logs out and redirects once when the session expires while reconnecting', () => {
    component.ngOnInit();

    sessionExpired.next();
    sessionExpired.next();

    expect(loginServiceSpy.logout).toHaveBeenCalledTimes(1);
    expect(messageServiceSpy.warningMessage).toHaveBeenCalledWith('userLoggedOutMessage');
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/login'], {queryParams: {returnUrl: '/tournaments'}});
  });
});
