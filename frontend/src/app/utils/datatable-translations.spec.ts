import { DatePipe } from "@angular/common";
import { TranslocoService } from "@jsverse/transloco";
import { of } from "rxjs";
import { datePipeTransform, translatedLabels } from "./datatable-translations";
import { Constants } from "../constants";

describe('datatable-translations', () => {
    describe('datePipeTransform', () => {
        it('should transform the given value using the application date format', () => {
            const datePipe = {
                transform: vi.fn().mockName("DatePipe.transform")
            };
            datePipe.transform.mockReturnValue('01/01/2024');

            const pipe = datePipeTransform(datePipe as unknown as DatePipe);

            expect(pipe.transform(123456789)).toBe('01/01/2024');
            expect(datePipe.transform).toHaveBeenCalledWith(123456789, Constants.FORMAT.DATE);
        });

        it('should use zero when no value is provided', () => {
            const datePipe = {
                transform: vi.fn().mockName("DatePipe.transform")
            };
            datePipe.transform.mockReturnValue('01/01/1970');

            const pipe = datePipeTransform(datePipe as unknown as DatePipe);

            expect(pipe.transform(undefined)).toBe('01/01/1970');
            expect(datePipe.transform).toHaveBeenCalledWith(0, Constants.FORMAT.DATE);
        });
    });

    describe('translatedLabels', () => {
        it('should combine the translations preserving the order of the keys', () => {
            const transloco = {
                selectTranslate: vi.fn().mockName("TranslocoService.selectTranslate")
            };
            transloco.selectTranslate.mockReturnValueOnce(of('translated-id')).mockReturnValueOnce(of('translated-name'));

            let labels: string[] = [];
            translatedLabels(transloco as unknown as TranslocoService, ['id', 'name']).subscribe(value => labels = value);

            expect(transloco.selectTranslate).toHaveBeenCalledWith('id');
            expect(transloco.selectTranslate).toHaveBeenCalledWith('name');
            expect(labels).toEqual(['translated-id', 'translated-name']);
        });
    });
});
