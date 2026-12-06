import {DatePipe} from "@angular/common";
import {TranslocoService} from "@jsverse/transloco";
import {combineLatest, Observable} from "rxjs";
import {Constants} from "../constants";

export interface DatePipeTransform {
  transform: (value: number | string | Date | null | undefined) => string | null;
}

/**
 * Builds the pipe used by datatable columns to render dates with the application format.
 */
export function datePipeTransform(datePipe: DatePipe): DatePipeTransform {
  return {
    transform: (value: number | string | Date | null | undefined = 0) =>
      datePipe.transform(value, Constants.FORMAT.DATE)
  };
}

/**
 * Combines the translations of the given keys into a single observable of labels, preserving the order.
 */
export function translatedLabels(transloco: TranslocoService, keys: string[]): Observable<string[]> {
  return combineLatest(keys.map(key => transloco.selectTranslate(key)));
}
