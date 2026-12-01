import {HttpClient} from '@angular/common/http';
import {of} from 'rxjs';
import {EnvironmentService} from '../environment.service';
import {RegistrationReviewService} from './registration-review.service';

describe('RegistrationReviewService', () => {
  it('requests filtered reviews and submits decisions', () => {
    const http = jasmine.createSpyObj<HttpClient>('HttpClient', ['get', 'post']);
    const environment = jasmine.createSpyObj<EnvironmentService>('EnvironmentService', ['getBackendUrl']);
    environment.getBackendUrl.and.returnValue('/backend');
    http.get.and.returnValue(of([]));
    http.post.and.returnValue(of(undefined));
    const service = new RegistrationReviewService(http, environment);

    service.list('PENDING').subscribe();
    expect(http.get).toHaveBeenCalledWith('/backend/registration-reviews', {params: {status: 'PENDING'}});
    service.list().subscribe();
    expect(http.get).toHaveBeenCalledWith('/backend/registration-reviews', {params: {}});
    service.decide(4, 'approve').subscribe();
    expect(http.post).toHaveBeenCalledWith('/backend/registration-reviews/4/approve', null);
    service.decide(5, 'reject').subscribe();
    expect(http.post).toHaveBeenCalledWith('/backend/registration-reviews/5/reject', null);
  });
});
