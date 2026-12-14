import type { MockedObject } from "vitest";
import { Subject } from 'rxjs';
import { BarChartComponent } from './bar-chart.component';
import { BarChartData } from './bar-chart-data';
import { Colors } from '../colors';
import { DarkModeService } from '../../../services/notifications/dark-mode.service';
import { UserSessionService } from '../../../services/user-session.service';

describe('BarChartComponent', () => {
    let component: BarChartComponent;
    let darkModeServiceMock: DarkModeService;
    let userSessionServiceSpy: MockedObject<UserSessionService>;
    let darkModeSubject: Subject<boolean>;

    beforeEach(() => {
        darkModeSubject = new Subject<boolean>();
        darkModeServiceMock = {
            darkModeSwitched: darkModeSubject
        } as DarkModeService;
        userSessionServiceSpy = {
            getNightMode: vi.fn().mockName("UserSessionService.getNightMode")
        } as unknown as MockedObject<UserSessionService>;
        userSessionServiceSpy.getNightMode.mockReturnValue(false);

        component = new BarChartComponent(darkModeServiceMock, userSessionServiceSpy);
        component.data = BarChartData.fromArray([
            ['A', 10],
            ['B', 20]
        ]);
    });

    it('should create the component', () => {
        expect(component).toBeTruthy();
    });

    it('should keep default palette in constructor when night mode is disabled', () => {
        expect(component.colors).toEqual(Colors.defaultPalette);
    });

    it('should set night palette in constructor when night mode is enabled', () => {
        userSessionServiceSpy.getNightMode.mockReturnValue(true);

        const nightComponent = new BarChartComponent(darkModeServiceMock, userSessionServiceSpy);

        expect(nightComponent.colors).toEqual(Colors.defaultPaletteNightMode);
    });

    it('should build chart options on ngOnInit', () => {
        component.ngOnInit();

        expect(component.chartOptions).toBeTruthy();
        expect(component.chartOptions.series).toEqual(component.data.getData());
        expect(component.chartOptions.xaxis?.categories).toEqual(component.data.getLabels());
        expect(component.chartOptions.theme?.mode).toBe('light');
    });

    it('should update theme mode when dark mode changes', () => {
        component.ngOnInit();

        darkModeSubject.next(true);

        expect(component.chartOptions.theme?.mode).toBe('dark');
    });

    it('should return plot options using configured orientation and thickness', () => {
        component.horizontal = true;
        component.barThicknessPercentage = 60;
        component.borderRadius = 5;

        const options = (component as any).getPlotOptions();

        expect(options.bar?.distributed).toBe(true);
        expect(options.bar?.horizontal).toBe(true);
        expect(options.bar?.barHeight).toBe('60%');
        expect(options.bar?.columnWidth).toBe('60%');
        expect(options.bar?.borderRadius).toBe(5);
    });

    it('should set x axis on top when xAxisOnTop is true', () => {
        component.xAxisOnTop = true;

        (component as any).setProperties();

        expect(component.chartOptions.xaxis?.position).toBe('top');
    });

    it('should call chart.updateSeries on update', () => {
        const chartSpy = {
            updateSeries: vi.fn().mockName("ChartComponent.updateSeries")
        };
        component.chart = chartSpy as any;
        const newData = BarChartData.fromArray([
            ['X', 1],
            ['Y', 2]
        ]);

        component.update(newData);

        expect(chartSpy.updateSeries).toHaveBeenCalledTimes(1);

        expect(chartSpy.updateSeries).toHaveBeenCalledWith(newData.getData());
    });
});
