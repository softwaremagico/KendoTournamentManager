import {ReconnectionTimeMode, RxStompConfig} from '@stomp/rx-stomp';
import {Environment} from '../../environments/environment';

declare const __config: { websocketsUrl?: string };

export const frontendRxStompConfig: RxStompConfig = {
  brokerURL: __config.websocketsUrl ?? Environment.websocketsUrl,

  // Negotiate heartbeats with the broker when it supports them, so dead
  // connections (device suspension, WiFi handovers) are detected instead of
  // waiting forever for a frame that will never arrive.
  heartbeatIncoming: 20000,
  heartbeatOutgoing: 20000,

  // Retry quickly at first, then back off exponentially up to 15 seconds so a
  // long outage neither hammers the backend nor stops recovering automatically.
  reconnectDelay: 500,
  maxReconnectDelay: 15000,
  reconnectTimeMode: ReconnectionTimeMode.EXPONENTIAL,
  connectionTimeout: 10000,

  // Will log diagnostics on console
  // It can be quite verbose, not recommended in production
  // Skip this key to stop logging to console
  debug: (msg: string): void => {
   // console.log(new Date(), msg);
  }
};
