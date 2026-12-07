import {DrawResolution} from "./draw-resolution";
import {SwissTieBreakRule} from "./swiss-tie-break-rule";

export enum TournamentExtraPropertyKey {
  MAXIMIZE_FIGHTS = 'MAXIMIZE_FIGHTS',
  AVOID_DUPLICATES = 'AVOID_DUPLICATES',
  KING_DRAW_RESOLUTION = 'KING_DRAW_RESOLUTION',
  DIPLOMA_NAME_HEIGHT = 'DIPLOMA_NAME_HEIGHT',
  NUMBER_OF_WINNERS = 'NUMBER_OF_WINNERS',
  LEAGUE_FIGHTS_ORDER_GENERATION = 'LEAGUE_FIGHTS_ORDER_GENERATION',
  ODD_FIGHTS_RESOLVED_ASAP = 'ODD_FIGHTS_RESOLVED_ASAP',
  SENBATSU_CHALLENGE_DISTANCE = 'SENBATSU_CHALLENGE_DISTANCE',
  SWISS_ROUNDS = 'SWISS_ROUNDS',
  SWISS_TIE_BREAK_RULE = 'SWISS_TIE_BREAK_RULE',
  SWISS_AVOID_REPEATED_PAIRINGS = 'SWISS_AVOID_REPEATED_PAIRINGS',
  ALLOW_PARTICIPANT_TEAM_SELECTION = 'ALLOW_PARTICIPANT_TEAM_SELECTION'
}

export namespace TournamentExtraPropertyKey {

  export function getDefaultMaximizedFights(): boolean {
    return false;
  }

  export function getDefaultKingDrawResolutions(): DrawResolution {
    return DrawResolution.BOTH_ELIMINATED;
  }

  export function getDefaultLeagueFightsOrderGeneration(): boolean {
    return true;
  }

  export function avoidDuplicateFightsGeneration(): boolean {
    return true;
  }

  export function oddFightsResolvedAsap(): boolean {
    return true;
  }

  export function senbatsuChallengeDistance(): number {
    return 3;
  }

  export function swissDefaultRounds(): number | null {
    // null = calculado automáticamente por el backend según nº participantes
    return null;
  }

  export function swissDefaultTieBreakRule(): SwissTieBreakRule {
    return SwissTieBreakRule.BUCHHOLZ;
  }

  export function swissDefaultAvoidRepeatedPairings(): boolean {
    return true;
  }

  export function allowParticipantTeamSelection(): boolean {
    return true;
  }

  export function getByKey(key: string) {
    for (const valueKey in TournamentExtraPropertyKey) {
      if ((TournamentExtraPropertyKey as any)[valueKey] === key) {
        return valueKey;
      }
    }
    return undefined;
  }

  export function getKeys(): string[] {
    return Object.keys(TournamentExtraPropertyKey).filter(enumValue => (typeof (TournamentExtraPropertyKey[enumValue as TournamentExtraPropertyKey]) !== 'function'))
  }

  export function toArray(): TournamentExtraPropertyKey[] {
    return TournamentExtraPropertyKey.getKeys().map(key => {
      return <TournamentExtraPropertyKey>(<any>TournamentExtraPropertyKey)[key];
    });
  }

  export function getEnumKeyByEnumValue<T extends {
    [index: string]: string
  }>(myEnum: T, enumValue: string): keyof T | null {
    let keys = Object.keys(myEnum).filter(x => myEnum[x] == enumValue);
    return keys.length > 0 ? keys[0] : null;
  }
}

