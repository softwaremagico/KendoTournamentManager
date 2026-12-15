import { HttpClient } from '@angular/common/http';
import { of } from 'rxjs';
import { EnvironmentService } from '../environment.service';
import { RegistrationReviewService } from './registration-review.service';

describe('RegistrationReviewService', () => {
    it('requests filtered reviews and submits decisions', () => {
        const http = {
            get: vi.fn().mockName("HttpClient.get"),
            post: vi.fn().mockName("HttpClient.post")
        };
        const environment = {
            getBackendUrl: vi.fn().mockName("EnvironmentService.getBackendUrl")
        };
        environment.getBackendUrl.mockReturnValue('/backend');
        http.get.mockReturnValue(of([]));
        http.post.mockReturnValue(of(undefined));
        const service = new RegistrationReviewService(http as unknown as HttpClient, environment as unknown as EnvironmentService);

        service.list('PENDING').subscribe();
        expect(http.get).toHaveBeenCalledWith('/backend/registration-reviews', { params: { status: 'PENDING' } });
        service.list().subscribe();
        expect(http.get).toHaveBeenCalledWith('/backend/registration-reviews', { params: {} });
        service.decide(4, 'approve').subscribe();
        expect(http.post).toHaveBeenCalledWith('/backend/registration-reviews/4/approve', null);
        service.decide(5, 'reject').subscribe();
        expect(http.post).toHaveBeenCalledWith('/backend/registration-reviews/5/reject', null);
    });
});
